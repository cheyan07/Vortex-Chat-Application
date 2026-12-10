import React, {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { useSelector, useDispatch } from "react-redux";
import io from "socket.io-client";
import axios from "axios";
import toast from "react-hot-toast";
import { API_URL, isRequestCanceled, setCsrfToken } from "../utils/api";
import {
  acknowledgeDeliveryIds,
  resetPendingReceipts,
} from "../utils/receipts";
import {
  setOnlineUsers,
  addGroup,
  updateGroupInState,
  removeGroupFromState,
  setUnreadCount,
  setGroupUnreadCount,
  clearUnreadCount,
  clearGroupUnreadCount,
  moveUserToTop,
  moveGroupToTop,
  setUserTyping,
  setUserStoppedTyping,
  clearTypingUsers,
  incrementSyncVersion,
  resetUserState,
} from "../redux/userSlice";
import {
  setMessages,
  addMessage,
  updateMessageDelivery,
  updateMessageRead,
  updateReactions,
} from "../redux/messageSlice";

const SocketContext = createContext(null);

export const useSocket = () => useContext(SocketContext);

const toId = (val) => (val?._id || val)?.toString() || "";

export const SocketProvider = ({ children }) => {
  const [socket, setSocket] = useState(null);
  const { authUser, selectedUser } = useSelector((store) => store.user);
  const dispatch = useDispatch();

  const authUserId = authUser?._id;
  const selectedUserRef = useRef(selectedUser);
  selectedUserRef.current = selectedUser;

  useEffect(() => {
    if (authUserId) {
      let pendingSyncController = null;
      let pendingYieldTimer = null;

      // Socket.IO authenticates strictly via the authenticated HTTP-only cookie
      const newSocket = io(API_URL, {
        withCredentials: true,
        transports: ["websocket", "polling"],
        reconnection: true,
        reconnectionAttempts: Infinity,
        reconnectionDelay: 1000,
        reconnectionDelayMax: 5000,
      });

      const applyRecoveredPayloads = (messages = []) => {
        const currentSelected = selectedUserRef.current;
        const selectedIdStr = currentSelected?._id?.toString();
        const isSelectedGroup = currentSelected?.type === "GROUP";
        const authStr = authUserId.toString();

        for (const msg of messages) {
          if (!msg?._id) continue;
          const convIdStr = toId(msg.conversationId);
          const senderStr = toId(msg.senderId);
          const receiverStr = toId(msg.receiverId);
          const isGroup = !receiverStr || msg.conversationType === "GROUP";

          if (isGroup && convIdStr) {
            dispatch(
              moveGroupToTop({
                groupId: convIdStr,
                lastMessageTime: msg.createdAt,
                lastMessage: msg,
                messageId: msg._id,
                incrementUnread: false,
              }),
            );
          } else {
            const partnerId = senderStr === authStr ? receiverStr : senderStr;
            if (partnerId) {
              dispatch(
                moveUserToTop({
                  userId: partnerId,
                  lastMessageTime: msg.createdAt,
                  lastMessage: msg.message,
                  messageId: msg._id,
                  incrementUnread: false,
                  senderUser:
                    senderStr !== authStr &&
                    msg.senderId &&
                    typeof msg.senderId === "object"
                      ? msg.senderId
                      : undefined,
                }),
              );
            }
          }

          if (selectedIdStr) {
            const matchesSelected = isGroup
              ? isSelectedGroup && convIdStr === selectedIdStr
              : !isSelectedGroup &&
                (senderStr === selectedIdStr || receiverStr === selectedIdStr);
            if (matchesSelected) {
              dispatch(addMessage({ chatId: selectedIdStr, message: msg }));
            }
          }
        }
      };

      const syncPendingDeliveries = async () => {
        pendingSyncController?.abort();
        if (pendingYieldTimer) {
          clearTimeout(pendingYieldTimer);
          pendingYieldTimer = null;
        }
        const controller = new AbortController();
        pendingSyncController = controller;

        let cursor = null;
        let hasMore = true;
        let safetyPages = 0;

        try {
          while (
            hasMore &&
            safetyPages < 200 &&
            !controller.signal.aborted &&
            newSocket.connected
          ) {
            safetyPages += 1;
            const query = cursor
              ? `?cursor=${encodeURIComponent(cursor)}&limit=100`
              : "?limit=100";
            const res = await axios.get(
              `${API_URL}/api/v1/message/pending/deliveries${query}`,
              { withCredentials: true, signal: controller.signal },
            );

            if (controller.signal.aborted || !newSocket.connected) break;

            const payload = res.data || {};
            const msgs = Array.isArray(payload.messages)
              ? payload.messages
              : [];

            if (msgs.length > 0) {
              // Surface payloads before confirming delivery so server status reflects actual receipt
              applyRecoveredPayloads(msgs);
              const receivedIds = msgs.map((m) => m._id).filter(Boolean);
              await acknowledgeDeliveryIds({
                socket: newSocket,
                messageIds: receivedIds,
              });
            }

            hasMore = Boolean(payload.hasMore && payload.nextCursor);
            cursor = payload.nextCursor || null;

            if (hasMore && !controller.signal.aborted) {
              await new Promise((resolve) => {
                pendingYieldTimer = setTimeout(resolve, 40);
              });
            }
          }
        } catch (err) {
          if (!isRequestCanceled(err, controller.signal)) {
            // Transient failures recover on next socket connect
          }
        }
      };

      const handleConnect = () => {
        dispatch(clearTypingUsers());
        newSocket.emit("getOnlineUsers");
        dispatch(incrementSyncVersion());
        syncPendingDeliveries();
      };

      const handleDisconnect = () => {
        pendingSyncController?.abort();
        if (pendingYieldTimer) {
          clearTimeout(pendingYieldTimer);
          pendingYieldTimer = null;
        }
        dispatch(clearTypingUsers());
      };

      // Socket.IO v4 fires "connect" on both initial connect and automatic reconnect
      newSocket.on("connect", handleConnect);
      newSocket.on("disconnect", handleDisconnect);

      newSocket.on("connect_error", (err) => {
        console.warn("Socket connection error:", err.message);
      });

      newSocket.on("auth_expired", (payload) => {
        resetPendingReceipts();
        setCsrfToken(null);
        dispatch(resetUserState());
        dispatch(setMessages(null));
        toast.error(payload?.message || "Session expired, please login again.");
        newSocket.close();
      });

      newSocket.on("app_error", (payload) => {
        if (
          (payload?.code === "RATE_LIMITED" ||
            payload?.code === "SERVICE_UNAVAILABLE") &&
          payload?.message
        ) {
          toast.error(payload.message);
        }
      });

      newSocket.on("getOnlineUsers", (onlineUsers) => {
        const normalized = Array.isArray(onlineUsers)
          ? onlineUsers.map((id) => (id ? id.toString() : "")).filter(Boolean)
          : [];
        dispatch(setOnlineUsers(normalized));
      });

      newSocket.on("messagesDelivered", (payload) => {
        dispatch(updateMessageDelivery(payload));
      });

      newSocket.on("messagesRead", (payload) => {
        dispatch(updateMessageRead(payload));
      });

      newSocket.on(
        "conversationRead",
        ({
          conversationId,
          targetId,
          conversationType,
          readBy,
          readAt,
          messageIds,
          statuses,
          readMetadataByMessage,
          deliveryMetadataByMessage,
          unreadCount,
          unreadCounts,
        }) => {
          if (readBy && readBy.toString() === authUserId.toString()) {
            if (Array.isArray(messageIds) && messageIds.length > 0) {
              dispatch(
                updateMessageRead({
                  messageIds,
                  readBy,
                  readAt,
                  statuses,
                  readMetadataByMessage,
                  deliveryMetadataByMessage,
                }),
              );
            }

            const convIdStr = conversationId?.toString();
            const authoritativeCount =
              convIdStr && unreadCounts?.[convIdStr] !== undefined
                ? unreadCounts[convIdStr]
                : unreadCount;

            if (conversationType === "GROUP" && conversationId) {
              if (
                authoritativeCount !== undefined &&
                authoritativeCount !== null
              ) {
                dispatch(
                  setGroupUnreadCount({
                    groupId: conversationId,
                    count: authoritativeCount,
                  }),
                );
              } else {
                dispatch(clearGroupUnreadCount({ groupId: conversationId }));
              }
            } else if (targetId) {
              if (
                authoritativeCount !== undefined &&
                authoritativeCount !== null
              ) {
                dispatch(
                  setUnreadCount({
                    userId: targetId,
                    count: authoritativeCount,
                  }),
                );
              } else {
                dispatch(clearUnreadCount({ userId: targetId }));
              }
            } else if (conversationId) {
              if (
                authoritativeCount !== undefined &&
                authoritativeCount !== null
              ) {
                dispatch(
                  setGroupUnreadCount({
                    groupId: conversationId,
                    count: authoritativeCount,
                  }),
                );
              } else {
                dispatch(clearGroupUnreadCount({ groupId: conversationId }));
              }
            }
          }
        },
      );

      newSocket.on(
        "reactionUpdated",
        ({ messageId, reactions, reactionVersion }) => {
          dispatch(updateReactions({ messageId, reactions, reactionVersion }));
        },
      );

      newSocket.on("userTyping", ({ conversationId, userId }) => {
        dispatch(setUserTyping({ conversationId, userId }));
      });

      newSocket.on("userStoppedTyping", ({ conversationId, userId }) => {
        dispatch(setUserStoppedTyping({ conversationId, userId }));
      });

      newSocket.on("groupCreated", (group) => {
        dispatch(addGroup(group));
      });

      newSocket.on("groupUpdated", (group) => {
        dispatch(updateGroupInState(group));
      });

      newSocket.on("groupMemberAdded", ({ group }) => {
        dispatch(updateGroupInState(group));
      });

      newSocket.on("groupMemberRemoved", ({ group, removedUserId }) => {
        if (
          removedUserId &&
          removedUserId.toString() === authUserId.toString()
        ) {
          dispatch(removeGroupFromState(group?._id));
        } else {
          dispatch(updateGroupInState(group));
        }
      });

      newSocket.on("groupRoleUpdated", ({ group }) => {
        dispatch(updateGroupInState(group));
      });

      newSocket.on("removedFromGroup", ({ groupId }) => {
        dispatch(removeGroupFromState(groupId));
      });

      setSocket(newSocket);

      return () => {
        pendingSyncController?.abort();
        if (pendingYieldTimer) {
          clearTimeout(pendingYieldTimer);
          pendingYieldTimer = null;
        }
        newSocket.removeAllListeners();
        newSocket.close();
        setSocket(null);
      };
    } else {
      resetPendingReceipts();
      setSocket((prevSocket) => {
        if (prevSocket) {
          prevSocket.close();
        }
        return null;
      });
      dispatch(setOnlineUsers([]));
      dispatch(clearTypingUsers());
    }
  }, [authUserId, dispatch]);

  return (
    <SocketContext.Provider value={socket}>{children}</SocketContext.Provider>
  );
};

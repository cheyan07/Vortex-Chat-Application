import React, { createContext, useContext, useEffect, useState } from "react";
import { useSelector, useDispatch } from "react-redux";
import io from "socket.io-client";
import axios from "axios";
import toast from "react-hot-toast";
import { API_URL, isRequestCanceled, setCsrfToken } from "../utils/api";
import {
  setOnlineUsers,
  addGroup,
  updateGroupInState,
  removeGroupFromState,
  clearUnreadCount,
  clearGroupUnreadCount,
  setUserTyping,
  setUserStoppedTyping,
  clearTypingUsers,
  incrementSyncVersion,
  resetUserState,
} from "../redux/userSlice";
import {
  setMessages,
  updateMessageDelivery,
  updateMessageRead,
  updateReactions,
} from "../redux/messageSlice";

const SocketContext = createContext(null);

export const useSocket = () => useContext(SocketContext);

export const SocketProvider = ({ children }) => {
  const [socket, setSocket] = useState(null);
  const { authUser } = useSelector((store) => store.user);
  const dispatch = useDispatch();

  const authUserId = authUser?._id;

  useEffect(() => {
    if (authUserId) {
      let pendingSyncController = null;

      // Socket.IO authenticates strictly via the authenticated HTTP-only cookie
      const newSocket = io(API_URL, {
        withCredentials: true,
        transports: ["websocket", "polling"],
        reconnection: true,
        reconnectionAttempts: Infinity,
        reconnectionDelay: 1000,
        reconnectionDelayMax: 5000,
      });

      const syncPendingDeliveries = async () => {
        pendingSyncController?.abort();
        const controller = new AbortController();
        pendingSyncController = controller;
        try {
          const res = await axios.get(
            `${API_URL}/api/v1/message/pending/deliveries`,
            { withCredentials: true, signal: controller.signal },
          );
          if (controller.signal.aborted) return;
          const ids = (res.data?.messages || [])
            .map((m) => m._id)
            .filter(Boolean);
          for (let i = 0; i < ids.length; i += 100) {
            if (!newSocket.connected || controller.signal.aborted) break;
            newSocket.emit("markDelivered", {
              messageIds: ids.slice(i, i + 100),
            });
          }
        } catch (err) {
          if (!isRequestCanceled(err, controller.signal)) {
            // Silently ignore transient offline fetch failures; next connect triggers resync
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
        dispatch(clearTypingUsers());
      };

      // Socket.IO v4 fires "connect" on both initial connect and automatic reconnect
      newSocket.on("connect", handleConnect);
      newSocket.on("disconnect", handleDisconnect);

      newSocket.on("connect_error", (err) => {
        console.warn("Socket connection error:", err.message);
      });

      newSocket.on("auth_expired", (payload) => {
        setCsrfToken(null);
        dispatch(resetUserState());
        dispatch(setMessages(null));
        toast.error(payload?.message || "Session expired, please login again.");
        newSocket.close();
      });

      newSocket.on("app_error", (payload) => {
        if (payload?.code === "RATE_LIMITED" && payload?.message) {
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
        ({ conversationId, targetId, conversationType, readBy }) => {
          if (readBy && readBy.toString() === authUserId.toString()) {
            if (conversationType === "GROUP" && conversationId) {
              dispatch(clearGroupUnreadCount({ groupId: conversationId }));
            } else if (targetId) {
              dispatch(clearUnreadCount({ userId: targetId }));
            } else if (conversationId) {
              dispatch(clearGroupUnreadCount({ groupId: conversationId }));
            }
          }
        },
      );

      newSocket.on("reactionUpdated", ({ messageId, reactions }) => {
        dispatch(updateReactions({ messageId, reactions }));
      });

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
        newSocket.removeAllListeners();
        newSocket.close();
        setSocket(null);
      };
    } else {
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

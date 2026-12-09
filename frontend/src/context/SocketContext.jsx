import React, { createContext, useContext, useEffect, useState } from "react";
import { useSelector, useDispatch } from "react-redux";
import io from "socket.io-client";
import { API_URL } from "../utils/api";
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
} from "../redux/userSlice";
import {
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
      // Socket.IO authenticates strictly via the authenticated HTTP-only cookie
      const newSocket = io(API_URL, {
        withCredentials: true,
        transports: ["websocket", "polling"],
        reconnection: true,
        reconnectionAttempts: Infinity,
        reconnectionDelay: 1000,
        reconnectionDelayMax: 5000,
      });

      const handleConnect = () => {
        dispatch(clearTypingUsers());
        newSocket.emit("getOnlineUsers");
        dispatch(incrementSyncVersion());
      };

      const handleDisconnect = () => {
        dispatch(clearTypingUsers());
      };

      // Socket.IO v4 fires "connect" on both initial connect and automatic reconnect
      newSocket.on("connect", handleConnect);
      newSocket.on("disconnect", handleDisconnect);

      newSocket.on("connect_error", (err) => {
        console.warn("Socket connection error:", err.message);
      });

      newSocket.on("getOnlineUsers", (onlineUsers) => {
        const normalized = Array.isArray(onlineUsers)
          ? onlineUsers.map((id) => (id ? id.toString() : "")).filter(Boolean)
          : [];
        dispatch(setOnlineUsers(normalized));
      });

      newSocket.on("messagesDelivered", ({ messageIds }) => {
        dispatch(updateMessageDelivery({ messageIds }));
      });

      newSocket.on("messagesRead", ({ messageIds }) => {
        dispatch(updateMessageRead({ messageIds }));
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

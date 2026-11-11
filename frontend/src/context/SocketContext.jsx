import React, { createContext, useContext, useEffect, useState } from "react";
import { useSelector, useDispatch } from "react-redux";
import io from "socket.io-client";
import {
  setOnlineUsers,
  addGroup,
  updateGroupInState,
  removeGroupFromState,
  setUserTyping,
  setUserStoppedTyping,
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
  const authToken = authUser?.token;

  useEffect(() => {
    if (authUserId) {
      const apiUrl = process.env.REACT_APP_API_URL || "http://localhost:8080";
      const newSocket = io(apiUrl, {
        withCredentials: true,
        auth: {
          token: authToken,
        },
        transports: ["websocket", "polling"],
      });

      newSocket.on("connect", () => {
        // Connected securely
      });

      newSocket.on("getOnlineUsers", (onlineUsers) => {
        dispatch(setOnlineUsers(onlineUsers));
      });

      newSocket.on("messagesDelivered", ({ messageIds }) => {
        dispatch(updateMessageDelivery({ messageIds }));
      });

      newSocket.on("messagesRead", ({ messageIds }) => {
        dispatch(updateMessageRead({ messageIds }));
      });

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

      newSocket.on("groupMemberRemoved", ({ group }) => {
        dispatch(updateGroupInState(group));
      });

      newSocket.on("groupRoleUpdated", ({ group }) => {
        dispatch(updateGroupInState(group));
      });

      newSocket.on("removedFromGroup", ({ groupId }) => {
        dispatch(removeGroupFromState(groupId));
      });

      setSocket(newSocket);

      return () => {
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
    }
  }, [authUserId, authToken, dispatch]);

  return (
    <SocketContext.Provider value={socket}>
      {children}
    </SocketContext.Provider>
  );
};

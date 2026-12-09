import { useEffect, useRef } from "react";
import axios from "axios";
import { useDispatch, useSelector } from "react-redux";
import { setMessages, mergeSyncedMessages } from "../redux/messageSlice";
import { clearUnreadCount, clearGroupUnreadCount } from "../redux/userSlice";
import { useSocket } from "../context/SocketContext";
import { API_URL, isRequestCanceled } from "../utils/api";

const useGetMessages = () => {
  const { selectedUser, syncVersion } = useSelector((store) => store.user);
  const socket = useSocket();
  const dispatch = useDispatch();
  const prevChatIdRef = useRef(null);

  useEffect(() => {
    if (!selectedUser?._id) {
      prevChatIdRef.current = null;
      dispatch(setMessages(null));
      return;
    }

    const currentChatId = selectedUser._id.toString();
    const isGroup = selectedUser.type === "GROUP";
    const isChatSwitch = prevChatIdRef.current !== currentChatId;
    prevChatIdRef.current = currentChatId;

    const controller = new AbortController();

    // Only clear displayed messages when switching conversations, NOT on socket reconnect
    if (isChatSwitch) {
      dispatch(setMessages(null));
    }

    // Join conversation room if group
    if (isGroup && socket) {
      socket.emit("joinConversation", currentChatId);
    }

    const fetchMessages = async () => {
      try {
        const res = await axios.get(
          `${API_URL}/api/v1/message/${currentChatId}`,
          {
            signal: controller.signal,
            withCredentials: true,
          },
        );

        if (controller.signal.aborted) return;

        if (isChatSwitch) {
          dispatch(setMessages(res.data));
        } else {
          dispatch(mergeSyncedMessages(res.data));
        }

        if (isGroup) {
          dispatch(clearGroupUnreadCount({ groupId: currentChatId }));
        } else {
          dispatch(clearUnreadCount({ userId: currentChatId }));
        }
      } catch (error) {
        if (isRequestCanceled(error, controller.signal)) return;
        console.error("fetchMessages error:", error);
      }
    };

    fetchMessages();

    return () => {
      // Abort in-flight request to prevent out-of-order race conditions
      controller.abort();
      if (isGroup && socket) {
        socket.emit("leaveConversation", currentChatId);
      }
    };
  }, [selectedUser?._id, selectedUser?.type, syncVersion, socket, dispatch]);
};

export default useGetMessages;

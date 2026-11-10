import { useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { addMessage } from "../redux/messageSlice";
import { useSocket } from "../context/SocketContext";

const useGetRealTimeMessage = () => {
  const socket = useSocket();
  const dispatch = useDispatch();
  const { selectedUser, authUser } = useSelector((store) => store.user);

  useEffect(() => {
    if (!socket) return;

    const handleNewMessage = (newMessage) => {
      // Check if message belongs to currently open conversation
      const isCurrentConversation =
        (selectedUser?._id && newMessage.senderId?._id === selectedUser._id) ||
        (selectedUser?._id && newMessage.conversationId === selectedUser._id) ||
        (newMessage.senderId?._id === authUser?._id);

      if (isCurrentConversation) {
        dispatch(addMessage(newMessage));

        // If message is from someone else and chat is active, automatically mark as read
        if (newMessage.senderId?._id !== authUser?._id) {
          socket.emit("markRead", {
            conversationId: newMessage.conversationId,
            messageIds: [newMessage._id],
          });
        }
      } else {
        // If message is for another conversation, acknowledge delivery
        socket.emit("markDelivered", {
          messageIds: [newMessage._id],
        });
      }
    };

    socket.on("newMessage", handleNewMessage);
    return () => socket.off("newMessage", handleNewMessage);
  }, [socket, selectedUser, authUser, dispatch]);
};

export default useGetRealTimeMessage;

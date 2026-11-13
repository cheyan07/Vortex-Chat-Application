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
      if (!newMessage) return;

      const senderStr = (newMessage.senderId?._id || newMessage.senderId)?.toString();
      const receiverStr = (newMessage.receiverId?._id || newMessage.receiverId)?.toString();
      const conversationIdStr = (newMessage.conversationId?._id || newMessage.conversationId)?.toString();
      const selectedStr = selectedUser?._id?.toString();
      const authStr = authUser?._id?.toString();

      const isSelectedGroup = selectedUser?.type === "GROUP";

      // Strictly scope incoming messages to the active conversation so messages
      // from other tabs, other recipients, or groups never bleed into the wrong view.
      let isCurrentConversation = false;
      if (selectedStr) {
        if (isSelectedGroup) {
          isCurrentConversation = conversationIdStr === selectedStr;
        } else {
          isCurrentConversation =
            senderStr === selectedStr ||
            (senderStr === authStr && receiverStr === selectedStr);
        }
      }

      if (isCurrentConversation) {
        dispatch(addMessage(newMessage));

        // If message is from someone else and chat is active, automatically mark as read
        if (senderStr && senderStr !== authStr) {
          socket.emit("markRead", {
            conversationId: conversationIdStr,
            messageIds: [newMessage._id],
          });
        }
      } else if (senderStr && senderStr !== authStr) {
        // Acknowledge delivery for incoming messages belonging to inactive conversations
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

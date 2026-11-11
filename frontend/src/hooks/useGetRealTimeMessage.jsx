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
      const senderId = newMessage.senderId?._id || newMessage.senderId;
      const receiverId = newMessage.receiverId?._id || newMessage.receiverId;
      const isSelectedGroup = selectedUser?.type === "GROUP";

      // Strictly scope incoming messages to the active conversation so messages
      // from other tabs, other recipients, or groups never bleed into the wrong view.
      let isCurrentConversation = false;
      if (selectedUser?._id) {
        if (isSelectedGroup) {
          isCurrentConversation = newMessage.conversationId === selectedUser._id;
        } else {
          isCurrentConversation =
            (senderId === selectedUser._id && receiverId === authUser?._id) ||
            (senderId === authUser?._id && receiverId === selectedUser._id);
        }
      }

      if (isCurrentConversation) {
        dispatch(addMessage(newMessage));

        // If message is from someone else and chat is active, automatically mark as read
        if (senderId && senderId !== authUser?._id) {
          socket.emit("markRead", {
            conversationId: newMessage.conversationId,
            messageIds: [newMessage._id],
          });
        }
      } else if (senderId && senderId !== authUser?._id) {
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

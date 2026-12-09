import { useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { addMessage } from "../redux/messageSlice";
import { moveUserToTop, moveGroupToTop } from "../redux/userSlice";
import { useSocket } from "../context/SocketContext";

const useGetRealTimeMessage = () => {
  const socket = useSocket();
  const dispatch = useDispatch();
  const { selectedUser, authUser } = useSelector((store) => store.user);

  useEffect(() => {
    if (!socket) return;

    const handleNewMessage = (newMessage) => {
      if (!newMessage) return;

      const senderStr = (
        newMessage.senderId?._id || newMessage.senderId
      )?.toString();
      const receiverStr = (
        newMessage.receiverId?._id || newMessage.receiverId
      )?.toString();
      const conversationIdStr = (
        newMessage.conversationId?._id || newMessage.conversationId
      )?.toString();
      const selectedStr = selectedUser?._id?.toString();
      const authStr = authUser?._id?.toString();

      const isGroup = !receiverStr || newMessage.conversationType === "GROUP";
      const isSelectedGroup = selectedUser?.type === "GROUP";

      // Strictly scope incoming messages to matching conversation type AND conversation/partner ID
      let isCurrentConversation = false;
      if (selectedStr) {
        if (isGroup && isSelectedGroup) {
          isCurrentConversation = conversationIdStr === selectedStr;
        } else if (!isGroup && !isSelectedGroup) {
          isCurrentConversation =
            senderStr === selectedStr ||
            (senderStr === authStr && receiverStr === selectedStr);
        }
      }

      const shouldIncrementUnread =
        !isCurrentConversation && senderStr !== authStr;

      // Move latest active contact or group to top of sidebar immediately and update unread count
      if (isGroup) {
        if (conversationIdStr) {
          dispatch(
            moveGroupToTop({
              groupId: conversationIdStr,
              lastMessageTime: newMessage.createdAt,
              lastMessage: newMessage,
              messageId: newMessage._id,
              incrementUnread: shouldIncrementUnread,
            }),
          );
        }
      } else {
        const partnerId = senderStr === authStr ? receiverStr : senderStr;
        if (partnerId) {
          dispatch(
            moveUserToTop({
              userId: partnerId,
              lastMessageTime: newMessage.createdAt,
              lastMessage: newMessage.message,
              messageId: newMessage._id,
              incrementUnread: shouldIncrementUnread,
              senderUser:
                senderStr !== authStr &&
                newMessage.senderId &&
                typeof newMessage.senderId === "object"
                  ? newMessage.senderId
                  : undefined,
            }),
          );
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

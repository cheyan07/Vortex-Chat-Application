import { useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { addMessage } from "../redux/messageSlice";
import { moveUserToTop, moveGroupToTop } from "../redux/userSlice";
import { useSocket } from "../context/SocketContext";
import { acknowledgeDeliveryIds, acknowledgeReadIds } from "../utils/receipts";

const useGetRealTimeMessage = () => {
  const socket = useSocket();
  const dispatch = useDispatch();
  const { selectedUser, authUser } = useSelector((store) => store.user);

  useEffect(() => {
    if (!socket) return;

    const handleNewMessage = (newMessage) => {
      if (!newMessage?._id) return;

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

      const isTabVisible =
        typeof document === "undefined" ||
        document.visibilityState === "visible";

      const shouldIncrementUnread =
        senderStr !== authStr && (!isCurrentConversation || !isTabVisible);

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

      // Client explicitly acknowledges delivery once payload arrives
      if (senderStr && senderStr !== authStr) {
        acknowledgeDeliveryIds({
          socket,
          messageIds: [newMessage._id],
        });
      }

      if (isCurrentConversation && selectedStr) {
        dispatch(addMessage({ chatId: selectedStr, message: newMessage }));

        if (senderStr && senderStr !== authStr && isTabVisible) {
          acknowledgeReadIds({
            socket,
            dispatch,
            authUserId: authStr,
            selectedUserId: selectedStr,
            isGroup: isSelectedGroup,
            conversationId: conversationIdStr,
            messageIds: [newMessage._id],
          });
        }
      }
    };

    socket.on("newMessage", handleNewMessage);
    return () => socket.off("newMessage", handleNewMessage);
  }, [socket, selectedUser, authUser, dispatch]);
};

export default useGetRealTimeMessage;

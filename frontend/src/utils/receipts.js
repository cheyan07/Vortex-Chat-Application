import axios from "axios";
import { API_URL } from "./api";
import { updateMessageRead } from "../redux/messageSlice";
import { setUnreadCount, setGroupUnreadCount } from "../redux/userSlice";

const MAX_BATCH_SIZE = 100;
const ACK_TIMEOUT_MS = 10000;

// In-flight deduplication sets (cleared immediately on failure or completion)
const pendingDeliveryIds = new Set();
const pendingReadIds = new Set();

export const resetPendingReceipts = () => {
  pendingDeliveryIds.clear();
  pendingReadIds.clear();
};

const emitWithAck = (socket, event, payload) =>
  new Promise((resolve) => {
    if (!socket || !socket.connected) {
      resolve({ ok: false, fallbackHttp: true });
      return;
    }
    socket.timeout(ACK_TIMEOUT_MS).emit(event, payload, (err, ack) => {
      if (err) {
        resolve({ ok: false, error: err });
      } else {
        resolve(ack || { ok: true });
      }
    });
  });

export const acknowledgeDeliveryIds = async ({ socket, messageIds }) => {
  const uniqueFreshIds = [
    ...new Set((messageIds || []).map((id) => id?.toString()).filter(Boolean)),
  ].filter((id) => !pendingDeliveryIds.has(id));

  if (uniqueFreshIds.length === 0) return;

  for (let i = 0; i < uniqueFreshIds.length; i += MAX_BATCH_SIZE) {
    const chunk = uniqueFreshIds.slice(i, i + MAX_BATCH_SIZE);
    for (const id of chunk) pendingDeliveryIds.add(id);

    try {
      let succeeded = false;
      if (socket && socket.connected) {
        const ack = await emitWithAck(socket, "markDelivered", {
          messageIds: chunk,
        });
        succeeded = Boolean(ack?.ok);
      } else {
        const res = await axios.post(
          `${API_URL}/api/v1/message/delivered`,
          { messageIds: chunk },
          { withCredentials: true },
        );
        succeeded = Boolean(res?.data?.success);
      }
      if (!succeeded) {
        for (const id of chunk) pendingDeliveryIds.delete(id);
      }
    } catch {
      // Clear pending tracking on failure so subsequent sync/retry recovers cleanly
      for (const id of chunk) pendingDeliveryIds.delete(id);
    } finally {
      // Remove completed IDs once confirmed; Redux deliveryMetadata or server filter guards duplicates
      for (const id of chunk) pendingDeliveryIds.delete(id);
    }
  }
};

const applyConfirmedReadResult = ({
  dispatch,
  authUserId,
  selectedUserId,
  isGroup,
  result,
}) => {
  if (!result || !dispatch) return;
  const confirmedIds = result.messageIds;
  if (Array.isArray(confirmedIds) && confirmedIds.length > 0 && authUserId) {
    dispatch(
      updateMessageRead({
        messageIds: confirmedIds,
        readBy: authUserId,
        readAt: result.readAt,
        statuses: result.statuses,
        readMetadataByMessage: result.readMetadataByMessage,
        deliveryMetadataByMessage: result.deliveryMetadataByMessage,
      }),
    );
  }

  const targetConvId = result.conversationId?.toString();
  const authoritativeUnread =
    targetConvId && result.unreadCounts?.[targetConvId] !== undefined
      ? result.unreadCounts[targetConvId]
      : result.unreadCount;

  if (
    authoritativeUnread !== undefined &&
    authoritativeUnread !== null &&
    selectedUserId
  ) {
    if (isGroup) {
      dispatch(
        setGroupUnreadCount({
          groupId: selectedUserId,
          count: authoritativeUnread,
        }),
      );
    } else {
      dispatch(
        setUnreadCount({ userId: selectedUserId, count: authoritativeUnread }),
      );
    }
  }
};

export const acknowledgeReadIds = async ({
  socket,
  dispatch,
  authUserId,
  selectedUserId,
  isGroup = false,
  conversationId = null,
  messageIds = [],
}) => {
  if (
    !authUserId ||
    !Array.isArray(messageIds) ||
    messageIds.length === 0 ||
    (typeof document !== "undefined" && document.visibilityState !== "visible")
  ) {
    return false;
  }

  const uniqueFreshIds = [
    ...new Set(messageIds.map((id) => id?.toString()).filter(Boolean)),
  ].filter((id) => !pendingReadIds.has(id));

  if (uniqueFreshIds.length === 0) return false;

  let allSucceeded = true;

  for (let i = 0; i < uniqueFreshIds.length; i += MAX_BATCH_SIZE) {
    const chunk = uniqueFreshIds.slice(i, i + MAX_BATCH_SIZE);
    for (const id of chunk) pendingReadIds.add(id);

    const payload = {
      ...(conversationId ? { conversationId: conversationId.toString() } : {}),
      messageIds: chunk,
    };

    try {
      if (socket && socket.connected) {
        const ack = await emitWithAck(socket, "markRead", payload);
        if (ack?.ok) {
          applyConfirmedReadResult({
            dispatch,
            authUserId,
            selectedUserId,
            isGroup,
            result: ack,
          });
        } else {
          allSucceeded = false;
        }
      } else {
        const res = await axios.post(
          `${API_URL}/api/v1/message/read`,
          payload,
          {
            withCredentials: true,
          },
        );
        if (res?.data?.success) {
          applyConfirmedReadResult({
            dispatch,
            authUserId,
            selectedUserId,
            isGroup,
            result: res.data,
          });
        } else {
          allSucceeded = false;
        }
      }
    } catch {
      allSucceeded = false;
    } finally {
      for (const id of chunk) pendingReadIds.delete(id);
    }
  }

  return allSucceeded;
};

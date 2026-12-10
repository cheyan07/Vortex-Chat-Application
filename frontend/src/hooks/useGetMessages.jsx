import { useCallback, useEffect, useRef } from "react";
import axios from "axios";
import { useDispatch, useSelector } from "react-redux";
import {
  startChatSession,
  setOlderLoading,
  receiveInitialMessages,
  prependOlderMessages,
  mergeSyncedMessages,
} from "../redux/messageSlice";
import { clearUnreadCount, clearGroupUnreadCount } from "../redux/userSlice";
import { useSocket } from "../context/SocketContext";
import { API_URL, formatApiError, isRequestCanceled } from "../utils/api";
import toast from "react-hot-toast";

const toId = (val) => (val?._id || val)?.toString() || "";

const emitReceiptInChunks = (socket, event, extraPayload, ids) => {
  if (!socket || !socket.connected || !ids || ids.length === 0) return;
  for (let i = 0; i < ids.length; i += 100) {
    socket.emit(event, {
      ...extraPayload,
      messageIds: ids.slice(i, i + 100),
    });
  }
};

const getUndeliveredIdsForUser = (messages, authUserId) => {
  if (!authUserId || !Array.isArray(messages)) return [];
  const authStr = authUserId.toString();
  return messages
    .filter((m) => {
      const senderStr = toId(m?.senderId);
      if (!senderStr || senderStr === authStr) return false;
      return !m.deliveryMetadata?.some((d) => toId(d?.userId) === authStr);
    })
    .map((m) => m._id)
    .filter(Boolean);
};

const getUnreadIdsForUser = (messages, authUserId) => {
  if (!authUserId || !Array.isArray(messages)) return [];
  const authStr = authUserId.toString();
  return messages
    .filter((m) => {
      const senderStr = toId(m?.senderId);
      if (!senderStr || senderStr === authStr) return false;
      return !m.readMetadata?.some((r) => toId(r?.userId) === authStr);
    })
    .map((m) => m._id)
    .filter(Boolean);
};

const useGetMessages = () => {
  const { authUser, selectedUser, syncVersion } = useSelector(
    (store) => store.user,
  );
  const {
    nextCursor,
    hasMore,
    latestCursor,
    isLoadingOlder,
    isLoadingInitial,
  } = useSelector((store) => store.message);
  const socket = useSocket();
  const dispatch = useDispatch();

  const authUserId = authUser?._id?.toString() || null;
  const activeChatIdRef = useRef(null);
  const prevChatIdRef = useRef(null);
  const latestCursorRef = useRef(null);
  const olderAbortRef = useRef(null);
  const loadingOlderLockRef = useRef(false);

  latestCursorRef.current = latestCursor;

  const emitVisibleReadAcknowledgements = useCallback(
    (chatId, isGroup, candidateIds) => {
      if (
        !chatId ||
        !authUserId ||
        !Array.isArray(candidateIds) ||
        candidateIds.length === 0 ||
        (typeof document !== "undefined" &&
          document.visibilityState !== "visible")
      ) {
        return;
      }

      const idsToRead = candidateIds.map((id) => id.toString());

      if (socket && socket.connected) {
        emitReceiptInChunks(
          socket,
          "markRead",
          { conversationId: chatId },
          idsToRead,
        );
      } else {
        for (let i = 0; i < idsToRead.length; i += 100) {
          axios
            .post(
              `${API_URL}/api/v1/message/read`,
              { messageIds: idsToRead.slice(i, i + 100) },
              { withCredentials: true },
            )
            .catch(() => {});
        }
      }

      if (isGroup) {
        dispatch(clearGroupUnreadCount({ groupId: chatId }));
      } else {
        dispatch(clearUnreadCount({ userId: chatId }));
      }
    },
    [authUserId, dispatch, socket],
  );

  useEffect(() => {
    if (!selectedUser?._id) {
      olderAbortRef.current?.abort();
      loadingOlderLockRef.current = false;
      activeChatIdRef.current = null;
      prevChatIdRef.current = null;
      dispatch(startChatSession(null));
      return;
    }

    const currentChatId = selectedUser._id.toString();
    const isGroup = selectedUser.type === "GROUP";
    const isChatSwitch = prevChatIdRef.current !== currentChatId;

    activeChatIdRef.current = currentChatId;
    prevChatIdRef.current = currentChatId;

    const controller = new AbortController();

    if (isChatSwitch) {
      olderAbortRef.current?.abort();
      loadingOlderLockRef.current = false;
      dispatch(startChatSession(currentChatId));
    }

    // Always re-verify group room membership on switch and on socket reconnect
    if (isGroup && socket && socket.connected) {
      socket.emit("joinConversation", currentChatId);
    }

    const acknowledgeFetchedBatch = (msgs) => {
      const undelivered = getUndeliveredIdsForUser(msgs, authUserId);
      if (undelivered.length > 0) {
        if (socket && socket.connected) {
          emitReceiptInChunks(socket, "markDelivered", {}, undelivered);
        } else {
          for (let i = 0; i < undelivered.length; i += 100) {
            axios
              .post(
                `${API_URL}/api/v1/message/delivered`,
                { messageIds: undelivered.slice(i, i + 100) },
                { withCredentials: true },
              )
              .catch(() => {});
          }
        }
      }

      const unreadIds = getUnreadIdsForUser(msgs, authUserId);
      if (unreadIds.length > 0) {
        emitVisibleReadAcknowledgements(currentChatId, isGroup, unreadIds);
      }
    };

    const fetchInitialMessages = async () => {
      try {
        const res = await axios.get(
          `${API_URL}/api/v1/message/${currentChatId}?limit=50`,
          { signal: controller.signal, withCredentials: true },
        );

        if (
          controller.signal.aborted ||
          activeChatIdRef.current !== currentChatId
        ) {
          return;
        }

        const payload = res.data || {};
        const msgs = Array.isArray(payload) ? payload : payload.messages || [];
        dispatch(
          receiveInitialMessages({
            chatId: currentChatId,
            messages: msgs,
            hasMore: Boolean(payload.hasMore),
            nextCursor: payload.nextCursor || null,
          }),
        );
        acknowledgeFetchedBatch(msgs);
      } catch (error) {
        if (isRequestCanceled(error, controller.signal)) return;
        console.error("fetchInitialMessages error:", error);
      }
    };

    const syncIncrementalMessages = async () => {
      let cursor = latestCursorRef.current;
      if (!cursor) {
        await fetchInitialMessages();
        return;
      }

      try {
        const MAX_SYNC_BATCHES = 40;
        let moreAvailable = true;
        let batchCount = 0;

        while (moreAvailable && batchCount < MAX_SYNC_BATCHES) {
          batchCount += 1;
          const res = await axios.get(
            `${API_URL}/api/v1/message/${currentChatId}?afterCursor=${encodeURIComponent(cursor)}&limit=50`,
            { signal: controller.signal, withCredentials: true },
          );

          if (
            controller.signal.aborted ||
            activeChatIdRef.current !== currentChatId
          ) {
            return;
          }

          const payload = res.data || {};
          if (payload.resetRequired) {
            await fetchInitialMessages();
            return;
          }

          const batchMsgs = payload.messages || [];
          if (batchMsgs.length > 0) {
            dispatch(
              mergeSyncedMessages({
                chatId: currentChatId,
                messages: batchMsgs,
              }),
            );
            acknowledgeFetchedBatch(batchMsgs);
            cursor = payload.nextCursor || batchMsgs[batchMsgs.length - 1]._id;
          }

          moreAvailable = Boolean(payload.hasMore && batchMsgs.length > 0);
        }
      } catch (error) {
        if (isRequestCanceled(error, controller.signal)) return;
        console.error("syncIncrementalMessages error:", error);
      }
    };

    if (isChatSwitch || !latestCursorRef.current) {
      fetchInitialMessages();
    } else {
      syncIncrementalMessages();
    }

    return () => {
      controller.abort();
      if (isGroup && socket) {
        socket.emit("leaveConversation", currentChatId);
      }
    };
  }, [
    selectedUser?._id,
    selectedUser?.type,
    syncVersion,
    socket,
    authUserId,
    dispatch,
    emitVisibleReadAcknowledgements,
  ]);

  const loadOlderMessages = useCallback(async () => {
    const currentChatId = activeChatIdRef.current;
    if (
      !currentChatId ||
      !hasMore ||
      !nextCursor ||
      isLoadingInitial ||
      isLoadingOlder ||
      loadingOlderLockRef.current
    ) {
      return false;
    }

    loadingOlderLockRef.current = true;
    olderAbortRef.current?.abort();
    const controller = new AbortController();
    olderAbortRef.current = controller;
    dispatch(setOlderLoading(true));

    try {
      const res = await axios.get(
        `${API_URL}/api/v1/message/${currentChatId}?cursor=${encodeURIComponent(nextCursor)}&limit=50`,
        { signal: controller.signal, withCredentials: true },
      );

      if (
        controller.signal.aborted ||
        activeChatIdRef.current !== currentChatId
      ) {
        return false;
      }

      const payload = res.data || {};
      const msgs = payload.messages || [];

      // Note: Loading older history acknowledges delivery if needed,
      // but deliberately does NOT auto-mark historical messages as READ.
      const undelivered = getUndeliveredIdsForUser(msgs, authUserId);
      if (undelivered.length > 0 && socket && socket.connected) {
        emitReceiptInChunks(socket, "markDelivered", {}, undelivered);
      }

      dispatch(
        prependOlderMessages({
          chatId: currentChatId,
          messages: msgs,
          hasMore: Boolean(payload.hasMore),
          nextCursor: payload.nextCursor || null,
        }),
      );
      return msgs.length > 0;
    } catch (error) {
      if (!isRequestCanceled(error, controller.signal)) {
        toast.error(formatApiError(error, "Failed to load older messages"));
        dispatch(setOlderLoading(false));
      }
      return false;
    } finally {
      if (olderAbortRef.current === controller) {
        loadingOlderLockRef.current = false;
      }
    }
  }, [
    authUserId,
    dispatch,
    hasMore,
    isLoadingInitial,
    isLoadingOlder,
    nextCursor,
    socket,
  ]);

  return {
    loadOlderMessages,
    hasMore,
    isLoadingInitial,
    isLoadingOlder,
  };
};

export default useGetMessages;

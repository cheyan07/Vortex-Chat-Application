import { useCallback, useEffect, useRef } from "react";
import axios from "axios";
import { useDispatch, useSelector } from "react-redux";
import {
  startChatSession,
  setInitialLoading,
  setOlderLoading,
  receiveInitialMessages,
  prependOlderMessages,
  mergeSyncedMessages,
} from "../redux/messageSlice";
import { useSocket } from "../context/SocketContext";
import { API_URL, formatApiError, isRequestCanceled } from "../utils/api";
import { acknowledgeDeliveryIds, acknowledgeReadIds } from "../utils/receipts";
import toast from "react-hot-toast";

const toId = (val) => (val?._id || val)?.toString() || "";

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
    activeConversationId,
    nextCursor,
    hasMore,
    syncCursor,
    syncCursorCreatedAt,
    isLoadingOlder,
    isLoadingInitial,
  } = useSelector((store) => store.message);
  const socket = useSocket();
  const dispatch = useDispatch();

  const authUserId = authUser?._id?.toString() || null;
  const activeChatIdRef = useRef(null);
  const activeConversationIdRef = useRef(null);
  const prevChatIdRef = useRef(null);
  const syncCursorRef = useRef(null);
  const syncCursorCreatedAtRef = useRef(null);
  const olderAbortRef = useRef(null);
  const loadingOlderLockRef = useRef(false);

  activeConversationIdRef.current = activeConversationId;
  syncCursorRef.current = syncCursor;
  syncCursorCreatedAtRef.current = syncCursorCreatedAt;

  const emitVisibleReadAcknowledgements = useCallback(
    (selectedChatId, isGroup, actualConvId, candidateIds) => {
      if (
        !selectedChatId ||
        !authUserId ||
        !Array.isArray(candidateIds) ||
        candidateIds.length === 0
      ) {
        return;
      }

      acknowledgeReadIds({
        socket,
        dispatch,
        authUserId,
        selectedUserId: selectedChatId,
        isGroup,
        // Never send a direct partner User ID as Conversation._id
        conversationId: actualConvId || (isGroup ? selectedChatId : null),
        messageIds: candidateIds,
      });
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
    let continuationTimer = null;

    if (isChatSwitch) {
      olderAbortRef.current?.abort();
      loadingOlderLockRef.current = false;
      dispatch(startChatSession(currentChatId));
    }

    // Always re-verify group room membership on switch and on socket reconnect
    if (isGroup && socket && socket.connected) {
      socket.emit("joinConversation", currentChatId);
    }

    const acknowledgeFetchedBatch = (msgs, resolvedConvId = null) => {
      const undelivered = getUndeliveredIdsForUser(msgs, authUserId);
      if (undelivered.length > 0) {
        acknowledgeDeliveryIds({ socket, messageIds: undelivered });
      }

      const unreadIds = getUnreadIdsForUser(msgs, authUserId);
      if (unreadIds.length > 0) {
        const realConvId =
          resolvedConvId ||
          activeConversationIdRef.current ||
          msgs[0]?.conversationId ||
          (isGroup ? currentChatId : null);
        emitVisibleReadAcknowledgements(
          currentChatId,
          isGroup,
          realConvId,
          unreadIds,
        );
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
        const resolvedConvId =
          payload.conversationId ||
          msgs[0]?.conversationId ||
          (isGroup ? currentChatId : null);

        dispatch(
          receiveInitialMessages({
            chatId: currentChatId,
            conversationId: resolvedConvId,
            messages: msgs,
            hasMore: Boolean(payload.hasMore),
            nextCursor: payload.nextCursor || null,
          }),
        );
        acknowledgeFetchedBatch(msgs, resolvedConvId);
      } catch (error) {
        if (isRequestCanceled(error, controller.signal)) return;
        if (activeChatIdRef.current === currentChatId) {
          dispatch(setInitialLoading(false));
          toast.error(formatApiError(error, "Failed to load messages"));
        }
      }
    };

    const syncIncrementalMessages = async (retryAttempt = 0) => {
      let cursor = syncCursorRef.current;
      if (!cursor) {
        await fetchInitialMessages();
        return;
      }

      try {
        const MAX_SYNC_BATCHES = 40;
        let moreAvailable = true;
        let batchCount = 0;

        while (
          moreAvailable &&
          batchCount < MAX_SYNC_BATCHES &&
          !controller.signal.aborted
        ) {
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
          const resolvedConvId =
            payload.conversationId ||
            batchMsgs[0]?.conversationId ||
            (isGroup ? currentChatId : null);

          if (batchMsgs.length > 0) {
            const batchTail = batchMsgs[batchMsgs.length - 1];
            const nextAnchor = payload.nextCursor || batchTail._id;

            dispatch(
              mergeSyncedMessages({
                chatId: currentChatId,
                conversationId: resolvedConvId,
                messages: batchMsgs,
                syncedCursor: nextAnchor,
                syncedCursorCreatedAt: batchTail.createdAt || null,
              }),
            );
            acknowledgeFetchedBatch(batchMsgs, resolvedConvId);
            cursor = nextAnchor;
            syncCursorRef.current = nextAnchor;
          }

          moreAvailable = Boolean(payload.hasMore && batchMsgs.length > 0);
        }

        // Schedule bounded continuation cleanly if >2,000 messages arrived while offline
        if (
          moreAvailable &&
          !controller.signal.aborted &&
          activeChatIdRef.current === currentChatId
        ) {
          continuationTimer = setTimeout(() => {
            syncIncrementalMessages(0);
          }, 50);
        }
      } catch (error) {
        if (isRequestCanceled(error, controller.signal)) return;
        if (retryAttempt < 3 && activeChatIdRef.current === currentChatId) {
          const delayMs = 1000 * 2 ** retryAttempt;
          continuationTimer = setTimeout(() => {
            syncIncrementalMessages(retryAttempt + 1);
          }, delayMs);
        } else {
          console.error("syncIncrementalMessages error:", error);
        }
      }
    };

    if (isChatSwitch || !syncCursorRef.current) {
      fetchInitialMessages();
    } else {
      syncIncrementalMessages(0);
    }

    return () => {
      controller.abort();
      if (continuationTimer) {
        clearTimeout(continuationTimer);
      }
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
      if (undelivered.length > 0) {
        acknowledgeDeliveryIds({ socket, messageIds: undelivered });
      }

      dispatch(
        prependOlderMessages({
          chatId: currentChatId,
          conversationId: payload.conversationId || null,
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

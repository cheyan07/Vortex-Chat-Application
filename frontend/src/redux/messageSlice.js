import { createSlice } from "@reduxjs/toolkit";

const STATUS_RANK = {
  SENT: 1,
  DELIVERED: 2,
  READ: 3,
};

const toId = (val) => (val?._id || val)?.toString() || "";

const mergeUniqueUserMetadata = (existing = [], incoming = []) => {
  const byUser = new Map();
  for (const item of existing) {
    const uid = toId(item?.userId);
    if (uid) byUser.set(uid, item);
  }
  for (const item of incoming) {
    const uid = toId(item?.userId);
    if (uid && !byUser.has(uid)) {
      byUser.set(uid, item);
    }
  }
  return Array.from(byUser.values());
};

const pickLatestReactions = (existingMsg, incomingMsg) => {
  const existingVer = existingMsg.reactionVersion ?? 0;
  const incomingVer = incomingMsg.reactionVersion ?? 0;
  if (incomingVer > existingVer) {
    return {
      reactions: Array.isArray(incomingMsg.reactions)
        ? incomingMsg.reactions
        : existingMsg.reactions || [],
      reactionVersion: incomingVer,
    };
  }
  if (incomingVer < existingVer) {
    return {
      reactions: existingMsg.reactions || [],
      reactionVersion: existingVer,
    };
  }
  return {
    reactions: Array.isArray(incomingMsg.reactions)
      ? incomingMsg.reactions
      : existingMsg.reactions || [],
    reactionVersion: existingVer,
  };
};

const mergeSingleMessageMonotonic = (existingMsg, incomingMsg) => {
  if (!existingMsg) return incomingMsg;
  if (!incomingMsg) return existingMsg;

  const existingRank = STATUS_RANK[existingMsg.status] || 0;
  const incomingRank = STATUS_RANK[incomingMsg.status] || 0;
  const bestStatus =
    incomingRank >= existingRank ? incomingMsg.status : existingMsg.status;
  const { reactions, reactionVersion } = pickLatestReactions(
    existingMsg,
    incomingMsg,
  );

  return {
    ...existingMsg,
    ...incomingMsg,
    status: bestStatus || "SENT",
    deliveryMetadata: mergeUniqueUserMetadata(
      existingMsg.deliveryMetadata,
      incomingMsg.deliveryMetadata,
    ),
    readMetadata: mergeUniqueUserMetadata(
      existingMsg.readMetadata,
      incomingMsg.readMetadata,
    ),
    reactions,
    reactionVersion,
  };
};

const mergeAndSortMessages = (existingList = [], incomingList = []) => {
  const byId = new Map();
  for (const msg of existingList || []) {
    if (msg?._id) {
      byId.set(msg._id.toString(), msg);
    }
  }
  for (const msg of incomingList || []) {
    if (msg?._id) {
      const idStr = msg._id.toString();
      byId.set(idStr, mergeSingleMessageMonotonic(byId.get(idStr), msg));
    }
  }
  return Array.from(byId.values()).sort((a, b) => {
    const diff =
      new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    if (diff !== 0) return diff;
    return String(a._id).localeCompare(String(b._id));
  });
};

const isCursorNewer = (currentCreatedAt, currentId, nextCreatedAt, nextId) => {
  if (!nextId) return false;
  if (!currentId) return true;
  if (currentCreatedAt && nextCreatedAt) {
    const currMs = new Date(currentCreatedAt).getTime();
    const nextMs = new Date(nextCreatedAt).getTime();
    if (nextMs > currMs) return true;
    if (nextMs < currMs) return false;
  }
  return String(nextId).localeCompare(String(currentId)) >= 0;
};

const initialState = {
  activeChatId: null,
  activeConversationId: null,
  messages: null,
  hasMore: false,
  nextCursor: null,
  syncCursor: null,
  syncCursorCreatedAt: null,
  isLoadingInitial: false,
  isLoadingOlder: false,
};

const messageSlice = createSlice({
  name: "message",
  initialState,
  reducers: {
    setMessages: (state, action) => {
      if (action.payload === null) {
        return { ...initialState };
      }
      const normalized = Array.isArray(action.payload)
        ? mergeAndSortMessages([], action.payload)
        : null;
      state.messages = normalized;
      const tail =
        Array.isArray(normalized) && normalized.length > 0
          ? normalized[normalized.length - 1]
          : null;
      state.syncCursor = tail?._id?.toString() || null;
      state.syncCursorCreatedAt = tail?.createdAt || null;
    },
    startChatSession: (state, action) => {
      const chatId = action.payload ? action.payload.toString() : null;
      state.activeChatId = chatId;
      state.activeConversationId = null;
      state.messages = null;
      state.hasMore = false;
      state.nextCursor = null;
      state.syncCursor = null;
      state.syncCursorCreatedAt = null;
      state.isLoadingInitial = Boolean(chatId);
      state.isLoadingOlder = false;
    },
    setInitialLoading: (state, action) => {
      state.isLoadingInitial = Boolean(action.payload);
    },
    setOlderLoading: (state, action) => {
      state.isLoadingOlder = Boolean(action.payload);
    },
    receiveInitialMessages: (state, action) => {
      const { chatId, conversationId, messages, hasMore, nextCursor } =
        action.payload || {};
      if (
        chatId &&
        state.activeChatId &&
        chatId.toString() !== state.activeChatId
      ) {
        return;
      }
      const httpSorted = mergeAndSortMessages([], messages || []);
      // Advance syncCursor strictly from the HTTP initial snapshot, NOT any live socket message beyond it
      const httpTail =
        httpSorted.length > 0 ? httpSorted[httpSorted.length - 1] : null;
      if (httpTail?._id) {
        state.syncCursor = httpTail._id.toString();
        state.syncCursorCreatedAt = httpTail.createdAt || null;
      }

      const resolvedConvId =
        conversationId || httpSorted[0]?.conversationId || null;
      if (resolvedConvId) {
        state.activeConversationId = resolvedConvId.toString();
      }

      state.messages = mergeAndSortMessages(state.messages || [], httpSorted);
      state.hasMore = Boolean(hasMore);
      state.nextCursor = nextCursor ? nextCursor.toString() : null;
      state.isLoadingInitial = false;
    },
    prependOlderMessages: (state, action) => {
      const { chatId, conversationId, messages, hasMore, nextCursor } =
        action.payload || {};
      if (
        chatId &&
        state.activeChatId &&
        chatId.toString() !== state.activeChatId
      ) {
        return;
      }
      if (conversationId && !state.activeConversationId) {
        state.activeConversationId = conversationId.toString();
      }
      state.messages = mergeAndSortMessages(
        state.messages || [],
        messages || [],
      );
      state.hasMore = Boolean(hasMore);
      state.nextCursor = nextCursor ? nextCursor.toString() : null;
      state.isLoadingOlder = false;
    },
    mergeSyncedMessages: (state, action) => {
      const payload = action.payload;
      const incoming = Array.isArray(payload)
        ? payload
        : Array.isArray(payload?.messages)
          ? payload.messages
          : [];
      const chatId = Array.isArray(payload) ? null : payload?.chatId;
      const conversationId = Array.isArray(payload)
        ? null
        : payload?.conversationId;
      const syncedCursor = Array.isArray(payload)
        ? null
        : payload?.syncedCursor;
      const syncedCursorCreatedAt = Array.isArray(payload)
        ? null
        : payload?.syncedCursorCreatedAt;

      if (
        chatId &&
        state.activeChatId &&
        chatId.toString() !== state.activeChatId
      ) {
        return;
      }

      if (conversationId) {
        state.activeConversationId = conversationId.toString();
      } else if (!state.activeConversationId && incoming[0]?.conversationId) {
        state.activeConversationId = incoming[0].conversationId.toString();
      }

      const incomingSorted = mergeAndSortMessages([], incoming);
      state.messages = mergeAndSortMessages(
        state.messages || [],
        incomingSorted,
      );

      // Advance syncCursor ONLY when an ordered recovery batch advances it
      const batchTail =
        incomingSorted.length > 0
          ? incomingSorted[incomingSorted.length - 1]
          : null;
      const candidateId =
        syncedCursor?.toString() || batchTail?._id?.toString();
      const candidateTime = syncedCursorCreatedAt || batchTail?.createdAt;
      if (
        candidateId &&
        isCursorNewer(
          state.syncCursorCreatedAt,
          state.syncCursor,
          candidateTime,
          candidateId,
        )
      ) {
        state.syncCursor = candidateId;
        state.syncCursorCreatedAt = candidateTime || state.syncCursorCreatedAt;
      }
    },
    addMessage: (state, action) => {
      const payload = action.payload;
      const msg = payload?.message || payload;
      const targetChatId = payload?.chatId?.toString();
      if (!msg?._id) return;
      if (
        targetChatId &&
        state.activeChatId &&
        targetChatId !== state.activeChatId
      ) {
        return;
      }
      if (!state.activeConversationId && msg.conversationId) {
        state.activeConversationId = (
          msg.conversationId?._id || msg.conversationId
        ).toString();
      }
      // Deliberately do NOT advance syncCursor here so disconnect gaps cannot be skipped by a live push
      state.messages = mergeAndSortMessages(state.messages || [], [msg]);
    },
    updateMessageDelivery: (state, action) => {
      const {
        messageIds,
        deliveredTo,
        deliveredAt,
        statuses,
        deliveryMetadataByMessage,
      } = action.payload || {};
      if (!state.messages || !messageIds || !Array.isArray(messageIds)) return;
      const idStrings = new Set(messageIds.map((id) => id.toString()));
      const ts = deliveredAt || new Date().toISOString();

      state.messages.forEach((msg) => {
        const msgIdStr = msg._id?.toString();
        if (!msgIdStr || !idStrings.has(msgIdStr)) return;

        if (Array.isArray(deliveryMetadataByMessage?.[msgIdStr])) {
          msg.deliveryMetadata = mergeUniqueUserMetadata(
            msg.deliveryMetadata,
            deliveryMetadataByMessage[msgIdStr],
          );
        } else if (deliveredTo) {
          msg.deliveryMetadata = mergeUniqueUserMetadata(msg.deliveryMetadata, [
            { userId: deliveredTo, deliveredAt: ts },
          ]);
        }

        const nextStatus = statuses ? statuses[msgIdStr] : "DELIVERED";
        if (
          nextStatus &&
          (STATUS_RANK[nextStatus] || 0) > (STATUS_RANK[msg.status] || 0)
        ) {
          msg.status = nextStatus;
        }
      });
    },
    updateMessageRead: (state, action) => {
      const {
        messageIds,
        readBy,
        readAt,
        statuses,
        readMetadataByMessage,
        deliveryMetadataByMessage,
      } = action.payload || {};
      if (!state.messages || !messageIds || !Array.isArray(messageIds)) return;
      const idStrings = new Set(messageIds.map((id) => id.toString()));
      const ts = readAt || new Date().toISOString();

      state.messages.forEach((msg) => {
        const msgIdStr = msg._id?.toString();
        if (!msgIdStr || !idStrings.has(msgIdStr)) return;

        if (Array.isArray(deliveryMetadataByMessage?.[msgIdStr])) {
          msg.deliveryMetadata = mergeUniqueUserMetadata(
            msg.deliveryMetadata,
            deliveryMetadataByMessage[msgIdStr],
          );
        } else if (readBy) {
          msg.deliveryMetadata = mergeUniqueUserMetadata(msg.deliveryMetadata, [
            { userId: readBy, deliveredAt: ts },
          ]);
        }

        if (Array.isArray(readMetadataByMessage?.[msgIdStr])) {
          msg.readMetadata = mergeUniqueUserMetadata(
            msg.readMetadata,
            readMetadataByMessage[msgIdStr],
          );
        } else if (readBy) {
          msg.readMetadata = mergeUniqueUserMetadata(msg.readMetadata, [
            { userId: readBy, readAt: ts },
          ]);
        }

        const nextStatus = statuses ? statuses[msgIdStr] : "READ";
        if (
          nextStatus &&
          (STATUS_RANK[nextStatus] || 0) > (STATUS_RANK[msg.status] || 0)
        ) {
          msg.status = nextStatus;
        }
      });
    },
    updateReactions: (state, action) => {
      const { messageId, reactions, reactionVersion } = action.payload || {};
      if (!state.messages || !messageId) return;
      const targetId = messageId.toString();
      const msg = state.messages.find((m) => m._id?.toString() === targetId);
      if (msg) {
        const currentVer = msg.reactionVersion ?? 0;
        const incomingVer = reactionVersion ?? currentVer;
        if (incomingVer >= currentVer) {
          msg.reactions = reactions;
          msg.reactionVersion = incomingVer;
        }
      }
    },
  },
});

export const {
  setMessages,
  startChatSession,
  setInitialLoading,
  setOlderLoading,
  receiveInitialMessages,
  prependOlderMessages,
  mergeSyncedMessages,
  addMessage,
  updateMessageDelivery,
  updateMessageRead,
  updateReactions,
} = messageSlice.actions;

export default messageSlice.reducer;

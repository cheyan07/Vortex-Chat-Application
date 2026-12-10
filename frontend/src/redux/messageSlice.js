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

const mergeSingleMessageMonotonic = (existingMsg, incomingMsg) => {
  if (!existingMsg) return incomingMsg;
  if (!incomingMsg) return existingMsg;

  const existingRank = STATUS_RANK[existingMsg.status] || 0;
  const incomingRank = STATUS_RANK[incomingMsg.status] || 0;
  const bestStatus =
    incomingRank >= existingRank ? incomingMsg.status : existingMsg.status;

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
    reactions: Array.isArray(incomingMsg.reactions)
      ? incomingMsg.reactions
      : existingMsg.reactions || [],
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

const extractLatestCursor = (messages) =>
  Array.isArray(messages) && messages.length > 0
    ? messages[messages.length - 1]._id?.toString() || null
    : null;

const initialState = {
  activeChatId: null,
  messages: null,
  hasMore: false,
  nextCursor: null,
  latestCursor: null,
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
      state.latestCursor = extractLatestCursor(normalized);
    },
    startChatSession: (state, action) => {
      const chatId = action.payload ? action.payload.toString() : null;
      state.activeChatId = chatId;
      state.messages = null;
      state.hasMore = false;
      state.nextCursor = null;
      state.latestCursor = null;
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
      const { chatId, messages, hasMore, nextCursor } = action.payload || {};
      if (
        chatId &&
        state.activeChatId &&
        chatId.toString() !== state.activeChatId
      ) {
        return;
      }
      // Preserve any real-time messages pushed for activeChatId while initial HTTP was in flight
      const merged = mergeAndSortMessages(state.messages || [], messages || []);
      state.messages = merged;
      state.hasMore = Boolean(hasMore);
      state.nextCursor = nextCursor ? nextCursor.toString() : null;
      state.latestCursor = extractLatestCursor(merged);
      state.isLoadingInitial = false;
    },
    prependOlderMessages: (state, action) => {
      const { chatId, messages, hasMore, nextCursor } = action.payload || {};
      if (
        chatId &&
        state.activeChatId &&
        chatId.toString() !== state.activeChatId
      ) {
        return;
      }
      const merged = mergeAndSortMessages(state.messages || [], messages || []);
      state.messages = merged;
      state.hasMore = Boolean(hasMore);
      state.nextCursor = nextCursor ? nextCursor.toString() : null;
      state.latestCursor = extractLatestCursor(merged);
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
      if (
        chatId &&
        state.activeChatId &&
        chatId.toString() !== state.activeChatId
      ) {
        return;
      }
      if (!state.messages || state.messages.length === 0) {
        const sorted = mergeAndSortMessages([], incoming);
        state.messages = sorted;
        state.latestCursor = extractLatestCursor(sorted);
        return;
      }
      const merged = mergeAndSortMessages(state.messages, incoming);
      state.messages = merged;
      state.latestCursor = extractLatestCursor(merged);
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
      const merged = mergeAndSortMessages(state.messages || [], [msg]);
      state.messages = merged;
      state.latestCursor = extractLatestCursor(merged);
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
      const { messageId, reactions } = action.payload || {};
      if (!state.messages || !messageId) return;
      const targetId = messageId.toString();
      const msg = state.messages.find((m) => m._id?.toString() === targetId);
      if (msg) {
        msg.reactions = reactions;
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

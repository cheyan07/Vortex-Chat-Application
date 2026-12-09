import { createSlice } from "@reduxjs/toolkit";

const messageSlice = createSlice({
  name: "message",
  initialState: {
    messages: null,
  },
  reducers: {
    setMessages: (state, action) => {
      state.messages = action.payload;
    },
    mergeSyncedMessages: (state, action) => {
      const incoming = Array.isArray(action.payload) ? action.payload : [];
      if (!state.messages || state.messages.length === 0) {
        state.messages = incoming;
        return;
      }
      const byId = new Map();
      for (const msg of state.messages) {
        if (msg?._id) byId.set(msg._id.toString(), msg);
      }
      for (const msg of incoming) {
        if (msg?._id) byId.set(msg._id.toString(), msg);
      }
      state.messages = Array.from(byId.values()).sort((a, b) => {
        const diff =
          new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
        if (diff !== 0) return diff;
        return String(a._id).localeCompare(String(b._id));
      });
    },
    addMessage: (state, action) => {
      if (!action.payload?._id) return;
      if (!state.messages) {
        state.messages = [action.payload];
        return;
      }
      const newId = action.payload._id.toString();
      const existing = state.messages.find((m) => m._id?.toString() === newId);
      if (!existing) {
        state.messages.push(action.payload);
      }
    },
    updateMessageDelivery: (state, action) => {
      const { messageIds } = action.payload || {};
      if (!state.messages || !messageIds || !Array.isArray(messageIds)) return;
      const idStrings = new Set(messageIds.map((id) => id.toString()));
      state.messages.forEach((msg) => {
        if (
          msg._id &&
          idStrings.has(msg._id.toString()) &&
          msg.status === "SENT"
        ) {
          msg.status = "DELIVERED";
        }
      });
    },
    updateMessageRead: (state, action) => {
      const { messageIds } = action.payload || {};
      if (!state.messages || !messageIds || !Array.isArray(messageIds)) return;
      const idStrings = new Set(messageIds.map((id) => id.toString()));
      state.messages.forEach((msg) => {
        if (msg._id && idStrings.has(msg._id.toString())) {
          msg.status = "READ";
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
  mergeSyncedMessages,
  addMessage,
  updateMessageDelivery,
  updateMessageRead,
  updateReactions,
} = messageSlice.actions;

export default messageSlice.reducer;

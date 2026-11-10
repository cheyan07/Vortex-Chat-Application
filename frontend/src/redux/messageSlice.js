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
    addMessage: (state, action) => {
      if (!state.messages) {
        state.messages = [action.payload];
        return;
      }
      const existing = state.messages.find((m) => m._id === action.payload._id);
      if (!existing) {
        state.messages.push(action.payload);
      }
    },
    updateMessageDelivery: (state, action) => {
      const { messageIds } = action.payload;
      if (!state.messages || !messageIds) return;
      state.messages.forEach((msg) => {
        if (messageIds.includes(msg._id) && msg.status === "SENT") {
          msg.status = "DELIVERED";
        }
      });
    },
    updateMessageRead: (state, action) => {
      const { messageIds } = action.payload;
      if (!state.messages || !messageIds) return;
      state.messages.forEach((msg) => {
        if (messageIds.includes(msg._id)) {
          msg.status = "READ";
        }
      });
    },
    updateReactions: (state, action) => {
      const { messageId, reactions } = action.payload;
      if (!state.messages) return;
      const msg = state.messages.find((m) => m._id === messageId);
      if (msg) {
        msg.reactions = reactions;
      }
    },
  },
});

export const {
  setMessages,
  addMessage,
  updateMessageDelivery,
  updateMessageRead,
  updateReactions,
} = messageSlice.actions;

export default messageSlice.reducer;

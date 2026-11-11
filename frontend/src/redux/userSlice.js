import { createSlice } from "@reduxjs/toolkit";

const userSlice = createSlice({
  name: "user",
  initialState: {
    authUser: null,
    otherUsers: null,
    selectedUser: null, // Can be user object (DIRECT) or group conversation object (GROUP)
    onlineUsers: [],
    groups: [],
    typingUsers: {}, // { [conversationOrUserId]: [userIds or names] }
  },
  reducers: {
    setAuthUser: (state, action) => {
      if (action.payload === null) {
        state.authUser = null;
      } else {
        state.authUser = {
          ...(state.authUser || {}),
          ...action.payload,
        };
      }
    },
    updateAuthUserProfile: (state, action) => {
      if (state.authUser) {
        state.authUser = { ...state.authUser, ...action.payload };
      }
    },
    setOtherUsers: (state, action) => {
      state.otherUsers = action.payload;
    },
    setSelectedUser: (state, action) => {
      state.selectedUser = action.payload;
    },
    setOnlineUsers: (state, action) => {
      state.onlineUsers = action.payload;
    },
    setGroups: (state, action) => {
      state.groups = action.payload || [];
    },
    addGroup: (state, action) => {
      if (!state.groups) state.groups = [];
      const existing = state.groups.find((g) => g._id === action.payload._id);
      if (!existing) {
        state.groups.unshift(action.payload);
      }
    },
    updateGroupInState: (state, action) => {
      if (!state.groups) state.groups = [];
      const index = state.groups.findIndex((g) => g._id === action.payload._id);
      if (index !== -1) {
        state.groups[index] = action.payload;
      }
      if (state.selectedUser?._id === action.payload._id) {
        state.selectedUser = action.payload;
      }
    },
    removeGroupFromState: (state, action) => {
      if (!state.groups) state.groups = [];
      state.groups = state.groups.filter((g) => g._id !== action.payload);
      if (state.selectedUser?._id === action.payload) {
        state.selectedUser = null;
      }
    },
    setUserTyping: (state, action) => {
      const { conversationId, userId } = action.payload;
      const key = conversationId || userId;
      if (!key) return;
      if (!state.typingUsers) {
        state.typingUsers = {};
      }
      if (!state.typingUsers[key]) {
        state.typingUsers[key] = [];
      }
      if (!state.typingUsers[key].includes(userId)) {
        state.typingUsers[key].push(userId);
      }
    },
    setUserStoppedTyping: (state, action) => {
      const { conversationId, userId } = action.payload;
      const key = conversationId || userId;
      if (!key || !state.typingUsers || !state.typingUsers[key]) return;
      state.typingUsers[key] = state.typingUsers[key].filter((id) => id !== userId);
      if (state.typingUsers[key].length === 0) {
        delete state.typingUsers[key];
      }
    },
  },
});

export const {
  setAuthUser,
  updateAuthUserProfile,
  setOtherUsers,
  setSelectedUser,
  setOnlineUsers,
  setGroups,
  addGroup,
  updateGroupInState,
  removeGroupFromState,
  setUserTyping,
  setUserStoppedTyping,
} = userSlice.actions;

export default userSlice.reducer;

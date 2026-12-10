import { createSlice } from "@reduxjs/toolkit";

const initialState = {
  authUser: null,
  otherUsers: null,
  selectedUser: null, // Can be user object (DIRECT) or group conversation object (GROUP)
  onlineUsers: [],
  groups: [],
  typingUsers: {}, // { [conversationOrUserId]: [userIds or names] }
  syncVersion: 0,
};

const setListUnreadCount = (list, targetId, updater) => {
  if (!list || !targetId) return;
  const targetStr = targetId.toString();
  const item = list.find((entry) => entry._id?.toString() === targetStr);
  if (item) {
    item.unreadCount = updater(item.unreadCount || 0);
  }
};

const getTypingTarget = (payload) => {
  const { conversationId, userId } = payload || {};
  return {
    key: (conversationId || userId)?.toString(),
    userStr: userId?.toString(),
  };
};

// Monotonic preview guard so older synced messages never overwrite a newer sidebar preview
const isNewerPreviewEvent = (
  currentTimeIso,
  currentMsgId,
  incomingTimeIso,
  incomingMsgId,
) => {
  if (!currentTimeIso) return true;
  if (!incomingTimeIso) return false;
  const currentMs = new Date(currentTimeIso).getTime();
  const incomingMs = new Date(incomingTimeIso).getTime();
  if (Number.isNaN(currentMs)) return true;
  if (Number.isNaN(incomingMs)) return false;
  if (incomingMs > currentMs) return true;
  if (incomingMs < currentMs) return false;
  if (incomingMsgId && currentMsgId) {
    return String(incomingMsgId) >= String(currentMsgId);
  }
  return true;
};

const userSlice = createSlice({
  name: "user",
  initialState,
  reducers: {
    setAuthUser: (state, action) => {
      if (action.payload === null) {
        state.authUser = null;
      } else {
        const cleanPayload = { ...action.payload };
        delete cleanPayload.token; // Never store JWT in client state
        const sameUser =
          state.authUser?._id &&
          cleanPayload._id &&
          state.authUser._id.toString() === cleanPayload._id.toString();
        state.authUser = sameUser
          ? { ...state.authUser, ...cleanPayload }
          : cleanPayload;
      }
    },
    resetUserState: () => ({
      ...initialState,
      otherUsers: [],
    }),
    updateAuthUserProfile: (state, action) => {
      if (state.authUser) {
        const cleanPayload = { ...action.payload };
        delete cleanPayload.token;
        state.authUser = { ...state.authUser, ...cleanPayload };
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
      const nextGroups = action.payload || [];
      state.groups = nextGroups;
      if (state.selectedUser?.type === "GROUP" && state.selectedUser?._id) {
        const selectedIdStr = state.selectedUser._id.toString();
        const freshGroup = nextGroups.find(
          (g) => g._id?.toString() === selectedIdStr,
        );
        state.selectedUser = freshGroup || null;
      }
    },
    addGroup: (state, action) => {
      if (!action.payload?._id) return;
      if (!state.groups) state.groups = [];
      const targetId = action.payload._id.toString();
      const existing = state.groups.find((g) => g._id?.toString() === targetId);
      if (!existing) {
        state.groups.unshift(action.payload);
      }
    },
    updateGroupInState: (state, action) => {
      if (!action.payload?._id) return;
      if (!state.groups) state.groups = [];
      const targetId = action.payload._id.toString();
      const index = state.groups.findIndex(
        (g) => g._id?.toString() === targetId,
      );
      if (index !== -1) {
        state.groups[index] = {
          ...state.groups[index],
          ...action.payload,
        };
      }
      if (state.selectedUser?._id?.toString() === targetId) {
        state.selectedUser = {
          ...state.selectedUser,
          ...action.payload,
        };
      }
    },
    removeGroupFromState: (state, action) => {
      if (!action.payload) return;
      const targetId = action.payload.toString();
      if (!state.groups) state.groups = [];
      state.groups = state.groups.filter((g) => g._id?.toString() !== targetId);
      if (state.selectedUser?._id?.toString() === targetId) {
        state.selectedUser = null;
      }
    },
    moveUserToTop: (state, action) => {
      const {
        userId,
        lastMessageTime,
        lastMessage,
        messageId,
        incrementUnread,
        senderUser,
      } = action.payload || {};
      if (!userId) return;
      if (!state.otherUsers) state.otherUsers = [];
      const targetId = userId.toString();
      const index = state.otherUsers.findIndex(
        (u) => u._id?.toString() === targetId,
      );
      if (index !== -1) {
        const current = state.otherUsers[index];
        const msgIdStr = messageId?.toString();
        const isDuplicateEvent = Boolean(
          msgIdStr &&
          current.lastMessageId &&
          current.lastMessageId === msgIdStr,
        );
        const newUnreadCount =
          incrementUnread && !isDuplicateEvent
            ? (current.unreadCount || 0) + 1
            : current.unreadCount || 0;
        const incomingTime = lastMessageTime || new Date().toISOString();
        const shouldUpdatePreview = isNewerPreviewEvent(
          current.lastMessageTime,
          current.lastMessageId,
          incomingTime,
          msgIdStr,
        );

        const user = {
          ...current,
          unreadCount: newUnreadCount,
          ...(shouldUpdatePreview
            ? {
                lastMessageTime: incomingTime,
                ...(msgIdStr ? { lastMessageId: msgIdStr } : {}),
                ...(lastMessage !== undefined ? { lastMessage } : {}),
              }
            : {}),
        };
        if (shouldUpdatePreview) {
          state.otherUsers.splice(index, 1);
          state.otherUsers.unshift(user);
        } else {
          state.otherUsers[index] = user;
        }
      } else if (senderUser && senderUser._id) {
        const msgIdStr = messageId?.toString();
        state.otherUsers.unshift({
          ...senderUser,
          lastMessageTime: lastMessageTime || new Date().toISOString(),
          unreadCount: incrementUnread ? 1 : 0,
          ...(msgIdStr ? { lastMessageId: msgIdStr } : {}),
          ...(lastMessage !== undefined ? { lastMessage } : {}),
        });
      }
    },
    moveGroupToTop: (state, action) => {
      const {
        groupId,
        lastMessageTime,
        lastMessage,
        messageId,
        incrementUnread,
      } = action.payload || {};
      if (!state.groups || !groupId) return;
      const targetId = groupId.toString();
      const index = state.groups.findIndex(
        (g) => g._id?.toString() === targetId,
      );
      if (index !== -1) {
        const current = state.groups[index];
        const msgIdStr = (messageId || lastMessage?._id)?.toString();
        const currentMsgId =
          current.lastMessageId || current.lastMessage?._id?.toString();
        const isDuplicateEvent = Boolean(
          msgIdStr && currentMsgId && currentMsgId === msgIdStr,
        );
        const newUnreadCount =
          incrementUnread && !isDuplicateEvent
            ? (current.unreadCount || 0) + 1
            : current.unreadCount || 0;
        const currentPreviewTime =
          current.lastMessage?.createdAt || current.updatedAt;
        const incomingTime = lastMessageTime || new Date().toISOString();
        const shouldUpdatePreview = isNewerPreviewEvent(
          currentPreviewTime,
          currentMsgId,
          incomingTime,
          msgIdStr,
        );

        const group = {
          ...current,
          unreadCount: newUnreadCount,
          ...(shouldUpdatePreview
            ? {
                updatedAt: incomingTime,
                ...(msgIdStr ? { lastMessageId: msgIdStr } : {}),
                ...(lastMessage ? { lastMessage } : {}),
              }
            : {}),
        };
        if (shouldUpdatePreview) {
          state.groups.splice(index, 1);
          state.groups.unshift(group);
        } else {
          state.groups[index] = group;
        }
      }
    },
    incrementUnreadCount: (state, action) => {
      setListUnreadCount(
        state.otherUsers,
        action.payload?.userId,
        (count) => count + 1,
      );
    },
    clearUnreadCount: (state, action) => {
      setListUnreadCount(state.otherUsers, action.payload?.userId, () => 0);
    },
    setUnreadCount: (state, action) => {
      const count = Math.max(0, Number(action.payload?.count) || 0);
      setListUnreadCount(state.otherUsers, action.payload?.userId, () => count);
    },
    incrementGroupUnreadCount: (state, action) => {
      setListUnreadCount(
        state.groups,
        action.payload?.groupId,
        (count) => count + 1,
      );
    },
    clearGroupUnreadCount: (state, action) => {
      setListUnreadCount(state.groups, action.payload?.groupId, () => 0);
    },
    setGroupUnreadCount: (state, action) => {
      const count = Math.max(0, Number(action.payload?.count) || 0);
      setListUnreadCount(state.groups, action.payload?.groupId, () => count);
    },
    setUserTyping: (state, action) => {
      const { key, userStr } = getTypingTarget(action.payload);
      if (!key || !userStr) return;
      if (!state.typingUsers) {
        state.typingUsers = {};
      }
      if (!state.typingUsers[key]) {
        state.typingUsers[key] = [];
      }
      if (!state.typingUsers[key].includes(userStr)) {
        state.typingUsers[key].push(userStr);
      }
    },
    setUserStoppedTyping: (state, action) => {
      const { key, userStr } = getTypingTarget(action.payload);
      if (!key || !userStr || !state.typingUsers || !state.typingUsers[key])
        return;
      state.typingUsers[key] = state.typingUsers[key].filter(
        (id) => id !== userStr,
      );
      if (state.typingUsers[key].length === 0) {
        delete state.typingUsers[key];
      }
    },
    clearTypingUsers: (state) => {
      state.typingUsers = {};
    },
    incrementSyncVersion: (state) => {
      state.syncVersion = (state.syncVersion || 0) + 1;
    },
  },
});

export const {
  setAuthUser,
  resetUserState,
  updateAuthUserProfile,
  setOtherUsers,
  setSelectedUser,
  setOnlineUsers,
  setGroups,
  addGroup,
  updateGroupInState,
  removeGroupFromState,
  moveUserToTop,
  moveGroupToTop,
  incrementUnreadCount,
  clearUnreadCount,
  setUnreadCount,
  incrementGroupUnreadCount,
  clearGroupUnreadCount,
  setGroupUnreadCount,
  setUserTyping,
  setUserStoppedTyping,
  clearTypingUsers,
  incrementSyncVersion,
} = userSlice.actions;

export default userSlice.reducer;

import { combineReducers, configureStore } from "@reduxjs/toolkit";
import userReducer from "./userSlice.js";
import messageReducer from "./messageSlice.js";

import {
  persistReducer,
  FLUSH,
  REHYDRATE,
  PAUSE,
  PERSIST,
  PURGE,
  REGISTER,
} from "redux-persist";
import storage from "redux-persist/lib/storage";

// Carefully scoped persistence: ONLY persist non-sensitive user identity
// Never persist transient messages, online status, or typing indicators
const userPersistConfig = {
  key: "user",
  version: 3,
  storage,
  whitelist: ["authUser"],
  migrate: (state) => {
    if (state?.authUser?.token) {
      delete state.authUser.token;
    }
    return Promise.resolve(state);
  },
};

const rootReducer = combineReducers({
  user: persistReducer(userPersistConfig, userReducer),
  message: messageReducer, // Pure in-memory state: Never persisted to disk
});

const store = configureStore({
  reducer: rootReducer,
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      serializableCheck: {
        ignoredActions: [FLUSH, REHYDRATE, PAUSE, PERSIST, PURGE, REGISTER],
      },
    }),
});

export default store;

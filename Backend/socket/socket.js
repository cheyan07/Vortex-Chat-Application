import { Server } from "socket.io";
import http from "http";
import express from "express";
import * as cookie from "cookie";
import { parseCookie } from "cookie";
import { corsOriginHandler, isAllowedOrigin } from "../config/env.js";
import {
  extractAuthToken,
  verifyActiveSessionToken,
} from "../services/sessionService.js";
import {
  consumeSocketConnectionQuota,
  getClientIp,
} from "../services/rateLimitService.js";

const app = express();
const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: corsOriginHandler,
    methods: ["GET", "POST", "PUT", "DELETE", "PATCH"],
    credentials: true,
  },
});

const MAX_TIMEOUT_MS = 2_147_483_647;
const userSocketMap = new Map();
const socketExpiryTimers = new Map();

export const isUserOnline = (userId) => {
  if (!userId) return false;
  const sockets = userSocketMap.get(userId.toString());
  return !!(sockets && sockets.size > 0);
};

export const getOnlineUsers = () => Array.from(userSocketMap.keys());

export const getUserSocketIds = (userId) => {
  if (!userId) return [];
  const sockets = userSocketMap.get(userId.toString());
  return sockets ? Array.from(sockets) : [];
};

export const emitToUser = (userId, event, data) => {
  if (!userId) return;
  io.to(`user:${userId.toString()}`).emit(event, data);
};

export const emitToConversation = (conversationId, event, data) => {
  if (!conversationId) return;
  io.to(`conversation:${conversationId.toString()}`).emit(event, data);
};

export const disconnectSessionSockets = (userId, sessionId) => {
  if (!userId || !sessionId) return;
  const socketIds = getUserSocketIds(userId);
  for (const sId of socketIds) {
    const s = io.sockets.sockets.get(sId);
    if (s && s.sessionId === sessionId) {
      s.emit("auth_expired", {
        code: "SESSION_REVOKED",
        message: "Logged out from this session.",
      });
      s.disconnect(true);
    }
  }
};

export const cleanupAllSocketResources = () => {
  for (const timer of socketExpiryTimers.values()) {
    clearTimeout(timer);
  }
  socketExpiryTimers.clear();
  for (const s of io.sockets.sockets.values()) {
    s.disconnect(true);
  }
  userSocketMap.clear();
};

const clearExpiryTimer = (socketId) => {
  const timer = socketExpiryTimers.get(socketId);
  if (timer) {
    clearTimeout(timer);
    socketExpiryTimers.delete(socketId);
  }
};

const scheduleSocketExpiry = (socket, expSeconds) => {
  clearExpiryTimer(socket.id);
  if (!expSeconds) return;

  const checkExpiry = () => {
    const remainingMs = expSeconds * 1000 - Date.now();
    if (remainingMs <= 0) {
      clearExpiryTimer(socket.id);
      socket.emit("auth_expired", {
        code: "TOKEN_EXPIRED",
        message: "Session expired, please login again.",
      });
      socket.disconnect(true);
      return;
    }
    const timer = setTimeout(
      checkExpiry,
      Math.min(remainingMs, MAX_TIMEOUT_MS),
    );
    timer.unref?.();
    socketExpiryTimers.set(socket.id, timer);
  };

  checkExpiry();
};

io.use(async (socket, next) => {
  try {
    const origin = socket.handshake.headers?.origin;
    if (origin && !isAllowedOrigin(origin)) {
      return next(
        new Error(`Authentication error: Origin '${origin}' not allowed`),
      );
    }

    const rawCookies = socket.handshake.headers?.cookie;
    let cookieToken = null;
    if (rawCookies) {
      const parsedCookies =
        typeof parseCookie === "function"
          ? parseCookie(rawCookies)
          : typeof cookie.parse === "function"
            ? cookie.parse(rawCookies)
            : {};
      cookieToken = parsedCookies.token || null;
    }

    const { token, malformedHeader } = extractAuthToken({
      cookieToken,
      authHeader: socket.handshake.headers?.authorization,
      handshakeAuthToken: socket.handshake.auth?.token,
    });

    if (malformedHeader) {
      return next(
        new Error("Authentication error: Malformed Authorization header"),
      );
    }

    const { user, decoded, sid } = await verifyActiveSessionToken(token);
    const clientIp = getClientIp(socket);
    const connQuota = consumeSocketConnectionQuota(
      clientIp,
      user._id.toString(),
    );
    if (!connQuota.allowed) {
      return next(
        new Error(
          `Rate limit error: Too many socket connections. Try again in ${connQuota.retryAfterSeconds}s`,
        ),
      );
    }

    socket.userId = user._id.toString();
    socket.sessionId = sid;
    socket.tokenExp = decoded.exp || null;
    socket.user = user;
    next();
  } catch (err) {
    return next(
      new Error("Authentication error: " + (err?.message || "Unauthorized")),
    );
  }
});

import { registerSocketHandlers } from "./handlers.js";

io.on("connection", (socket) => {
  const userId = socket.userId;

  // Reject immediately if already expired during async handshake
  if (socket.tokenExp && socket.tokenExp * 1000 <= Date.now()) {
    socket.emit("auth_expired", {
      code: "TOKEN_EXPIRED",
      message: "Session expired, please login again.",
    });
    socket.disconnect(true);
    return;
  }

  scheduleSocketExpiry(socket, socket.tokenExp);

  // Private user room ensures io.to(`user:${userId}`) reaches all open tabs
  socket.join(`user:${userId}`);

  if (!userSocketMap.has(userId)) {
    userSocketMap.set(userId, new Set());
  }
  userSocketMap.get(userId).add(socket.id);

  io.emit("getOnlineUsers", getOnlineUsers());

  // Offline/pending messages are NOT marked DELIVERED automatically on connect;
  // recipients explicitly emit `markDelivered` after fetching/receiving them.
  registerSocketHandlers(io, socket, userSocketMap);

  socket.on("disconnect", () => {
    clearExpiryTimer(socket.id);
    const userSockets = userSocketMap.get(userId);
    if (userSockets) {
      userSockets.delete(socket.id);
      if (userSockets.size === 0) {
        userSocketMap.delete(userId);
      }
    }
    io.emit("getOnlineUsers", getOnlineUsers());
  });
});

export { app, io, server, userSocketMap };

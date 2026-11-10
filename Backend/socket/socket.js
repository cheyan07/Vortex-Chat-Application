import { Server } from "socket.io";
import http from "http";
import express from "express";
import jwt from "jsonwebtoken";
import * as cookie from "cookie";
import { env } from "../config/env.js";

const app = express();
const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: (origin, callback) => {
      // Allow requests with no origin (like mobile apps, curl, server-to-server)
      if (!origin) return callback(null, true);
      // Allow configured CLIENT_URL or localhost variants in development
      if (
        origin === env.CLIENT_URL ||
        origin === "http://localhost:3000" ||
        origin === "http://localhost:5173" ||
        origin === "http://127.0.0.1:3000"
      ) {
        return callback(null, true);
      }
      return callback(null, true); // Permissive in dev, credentials verified by cookie/JWT
    },
    methods: ["GET", "POST", "PUT", "DELETE", "PATCH"],
    credentials: true,
  },
});

// Map of userId -> Set of socket IDs (to support multiple tabs/devices per user)
const userSocketMap = new Map();

// Helper to check if a user has active socket connections
export const isUserOnline = (userId) => {
  if (!userId) return false;
  const sockets = userSocketMap.get(userId.toString());
  return !!(sockets && sockets.size > 0);
};

// Helper to get all currently online user IDs
export const getOnlineUsers = () => {
  return Array.from(userSocketMap.keys());
};

// Helper to get all socket IDs for a given user
export const getUserSocketIds = (userId) => {
  if (!userId) return [];
  const sockets = userSocketMap.get(userId.toString());
  return sockets ? Array.from(sockets) : [];
};

// Backward-compatible helper (returns first socket ID or null)
export const getReceiverSocketId = (receiverId) => {
  const sockets = getUserSocketIds(receiverId);
  return sockets.length > 0 ? sockets[0] : null;
};

// Emit event to all sockets of a user
export const emitToUser = (userId, event, data) => {
  if (!userId) return;
  io.to(`user:${userId.toString()}`).emit(event, data);
};

// Emit event to a conversation room
export const emitToConversation = (conversationId, event, data) => {
  if (!conversationId) return;
  io.to(`conversation:${conversationId.toString()}`).emit(event, data);
};

// -------------------------------------------------------------
// Socket.IO Handshake Authentication Middleware
// -------------------------------------------------------------
io.use((socket, next) => {
  try {
    let token = null;

    // 1. Check cookies in handshake headers
    const rawCookies = socket.handshake.headers?.cookie;
    if (rawCookies) {
      const parsedCookies = cookie.parse(rawCookies);
      token = parsedCookies.token;
    }

    // 2. Check auth object in handshake (fallback for clients passing token in auth)
    if (!token && socket.handshake.auth?.token) {
      token = socket.handshake.auth.token;
    }

    // 3. Check authorization header
    if (!token && socket.handshake.headers?.authorization?.startsWith("Bearer ")) {
      token = socket.handshake.headers.authorization.split(" ")[1];
    }

    if (!token) {
      return next(new Error("Authentication error: No authentication token provided"));
    }

    const decoded = jwt.verify(token, env.JWT_SECRET_KEY);
    if (!decoded || !decoded.userId) {
      return next(new Error("Authentication error: Invalid token payload"));
    }

    // Store verified authenticated userId on the socket instance
    socket.userId = decoded.userId.toString();
    next();
  } catch (err) {
    return next(new Error("Authentication error: " + (err.message || "Unauthorized")));
  }
});

// Import socket handlers after io is defined
import { registerSocketHandlers } from "./handlers.js";

io.on("connection", (socket) => {
  const userId = socket.userId;
  // Join the authenticated user's private room so io.to(`user:${userId}`) reaches all their tabs
  socket.join(`user:${userId}`);

  // Add socket ID to user's set
  if (!userSocketMap.has(userId)) {
    userSocketMap.set(userId, new Set());
  }
  userSocketMap.get(userId).add(socket.id);

  // Broadcast updated online users list
  io.emit("getOnlineUsers", getOnlineUsers());

  // Register modular handlers for chat events
  registerSocketHandlers(io, socket, userSocketMap);

  socket.on("disconnect", () => {
    const userSockets = userSocketMap.get(userId);
    if (userSockets) {
      userSockets.delete(socket.id);
      if (userSockets.size === 0) {
        userSocketMap.delete(userId);
      }
    }
    // Broadcast updated online users list
    io.emit("getOnlineUsers", getOnlineUsers());
  });
});

export { app, io, server, userSocketMap };

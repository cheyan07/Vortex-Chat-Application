import { Server } from "socket.io";
import http from "http";
import express from "express";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import * as cookie from "cookie";
import { parseCookie } from "cookie";
import { env, corsOriginHandler, isAllowedOrigin } from "../config/env.js";
import Message from "../models/messageModel.js";

const app = express();
const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: corsOriginHandler,
    methods: ["GET", "POST", "PUT", "DELETE", "PATCH"],
    credentials: true,
  },
});

const userSocketMap = new Map();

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

export const getReceiverSocketId = (receiverId) => {
  const sockets = getUserSocketIds(receiverId);
  return sockets.length > 0 ? sockets[0] : null;
};

export const emitToUser = (userId, event, data) => {
  if (!userId) return;
  io.to(`user:${userId.toString()}`).emit(event, data);
};

export const emitToConversation = (conversationId, event, data) => {
  if (!conversationId) return;
  io.to(`conversation:${conversationId.toString()}`).emit(event, data);
};

io.use((socket, next) => {
  try {
    // Reject cross-origin WebSocket upgrades from untrusted origins
    const origin = socket.handshake.headers?.origin;
    if (origin && !isAllowedOrigin(origin)) {
      return next(
        new Error(`Authentication error: Origin '${origin}' not allowed`),
      );
    }

    let token = null;

    // 1. Primary: Check HTTP-only cookie in handshake headers
    const rawCookies = socket.handshake.headers?.cookie;
    if (rawCookies) {
      const parsedCookies =
        typeof parseCookie === "function"
          ? parseCookie(rawCookies)
          : typeof cookie.parse === "function"
            ? cookie.parse(rawCookies)
            : {};
      token = parsedCookies.token;
    }

    // 2. Fallback: Check Authorization header Bearer token (non-browser API clients)
    if (
      !token &&
      socket.handshake.headers?.authorization?.startsWith("Bearer ")
    ) {
      token = socket.handshake.headers.authorization.split(" ")[1];
    }

    // 3. Legacy fallback: Check handshake auth object (non-browser scripts)
    if (!token && socket.handshake.auth?.token) {
      token = socket.handshake.auth.token;
    }

    if (!token) {
      return next(
        new Error("Authentication error: No authentication token provided"),
      );
    }

    const decoded = jwt.verify(token, env.JWT_SECRET_KEY);
    if (!decoded || !decoded.userId) {
      return next(new Error("Authentication error: Invalid token payload"));
    }

    socket.userId = decoded.userId.toString();
    next();
  } catch (err) {
    return next(
      new Error("Authentication error: " + (err.message || "Unauthorized")),
    );
  }
});

import { registerSocketHandlers } from "./handlers.js";

io.on("connection", async (socket) => {
  const userId = socket.userId;
  // Private user room ensures io.to(`user:${userId}`) reaches all open tabs
  socket.join(`user:${userId}`);

  if (!userSocketMap.has(userId)) {
    userSocketMap.set(userId, new Set());
  }
  userSocketMap.get(userId).add(socket.id);

  io.emit("getOnlineUsers", getOnlineUsers());

  socket.on("getOnlineUsers", () => {
    socket.emit("getOnlineUsers", getOnlineUsers());
  });

  registerSocketHandlers(io, socket, userSocketMap);

  // Synchronize pending direct delivery receipts when user comes online / reconnects
  if (
    mongoose.connection.readyState === 1 &&
    mongoose.Types.ObjectId.isValid(userId)
  ) {
    try {
      const pendingMessages = await Message.find({
        receiverId: userId,
        status: "SENT",
      }).select("_id senderId");

      if (pendingMessages.length > 0) {
        const now = new Date();
        const pendingIds = pendingMessages.map((m) => m._id);
        await Promise.all([
          Message.updateMany(
            { _id: { $in: pendingIds }, status: "SENT" },
            { $set: { status: "DELIVERED" } },
          ),
          Message.updateMany(
            {
              _id: { $in: pendingIds },
              "deliveryMetadata.userId": { $ne: userId },
            },
            { $push: { deliveryMetadata: { userId, deliveredAt: now } } },
          ),
        ]);

        const bySender = new Map();
        for (const msg of pendingMessages) {
          const sId = msg.senderId?.toString();
          if (!sId) continue;
          if (!bySender.has(sId)) bySender.set(sId, []);
          bySender.get(sId).push(msg._id);
        }

        for (const [sId, msgIds] of bySender.entries()) {
          io.to(`user:${sId}`).emit("messagesDelivered", {
            messageIds: msgIds,
            deliveredTo: userId,
            deliveredAt: now,
          });
        }
      }
    } catch (syncErr) {
      console.error(
        "Failed to synchronize pending deliveries on socket connect:",
        syncErr,
      );
    }
  }

  socket.on("disconnect", () => {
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

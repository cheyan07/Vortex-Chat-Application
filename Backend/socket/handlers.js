import Conversation from "../models/conversationModel.js";
import { isDatabaseConnected } from "../config/database.js";
import {
  objectIdSchema,
  socketTypingSchema,
  receiptMarkDeliveredSchema,
  receiptMarkReadSchema,
  socketAddReactionSchema,
  socketRemoveReactionSchema,
} from "../middleware/validator.js";
import { consumeSocketQuota } from "../services/rateLimitService.js";
import { isSessionRevoked } from "../services/sessionService.js";
import {
  acknowledgeDelivery,
  acknowledgeRead,
} from "../services/receiptService.js";
import { setReaction, clearReaction } from "../services/reactionService.js";
import { getOnlineUsers } from "./socket.js";

export const registerSocketHandlers = (io, socket) => {
  const currentUserId = socket.userId;
  // Track active typing targets per socket so disconnects clear stale indicators cleanly
  const activeTypingTargets = new Map();

  const emitSocketError = ({
    code = "SOCKET_ERROR",
    message = "Request rejected",
    retryAfter,
  }) => {
    const payload = {
      code,
      message,
      ...(retryAfter !== undefined ? { retryAfter } : {}),
    };
    socket.emit("app_error", payload);
    socket.emit("error", payload);
  };

  const ensureSocketAuthorizedAndReady = async (rateLimitKey = null) => {
    if (socket.tokenExp && socket.tokenExp * 1000 <= Date.now()) {
      socket.emit("auth_expired", {
        code: "TOKEN_EXPIRED",
        message: "Session expired, please login again.",
      });
      socket.disconnect(true);
      return false;
    }

    if (socket.sessionId && (await isSessionRevoked(socket.sessionId))) {
      socket.emit("auth_expired", {
        code: "SESSION_REVOKED",
        message: "Session has been logged out.",
      });
      socket.disconnect(true);
      return false;
    }

    if (!isDatabaseConnected()) {
      emitSocketError({
        code: "SERVICE_UNAVAILABLE",
        message: "Database is temporarily unavailable.",
      });
      return false;
    }

    if (rateLimitKey) {
      const quota = consumeSocketQuota(rateLimitKey, currentUserId);
      if (!quota.allowed) {
        emitSocketError({
          code: "RATE_LIMITED",
          message: `Too many requests. Please wait ${quota.retryAfterSeconds}s.`,
          retryAfter: quota.retryAfterSeconds,
        });
        return false;
      }
    }

    return true;
  };

  const handleTypingEvent = async (rawData, isTyping) => {
    try {
      if (!(await ensureSocketAuthorizedAndReady("typing"))) return;

      const parsed = socketTypingSchema.safeParse(rawData ?? {});
      if (!parsed.success) {
        return;
      }
      const { conversationId, receiverId } = parsed.data;
      const payload = { userId: currentUserId, conversationId };
      const eventName = isTyping ? "userTyping" : "userStoppedTyping";

      if (conversationId) {
        const isMember = await Conversation.exists({
          _id: conversationId,
          participants: currentUserId,
        });
        if (!isMember) return;

        if (isTyping) {
          activeTypingTargets.set(`conv:${conversationId}`, { conversationId });
        } else {
          activeTypingTargets.delete(`conv:${conversationId}`);
        }
        socket.to(`conversation:${conversationId}`).emit(eventName, payload);
      } else if (receiverId && receiverId !== currentUserId) {
        if (isTyping) {
          activeTypingTargets.set(`user:${receiverId}`, { receiverId });
        } else {
          activeTypingTargets.delete(`user:${receiverId}`);
        }
        socket.to(`user:${receiverId}`).emit(eventName, payload);
      }
    } catch (err) {
      console.error(
        `Error broadcasting ${isTyping ? "typing" : "stopTyping"} event:`,
        err,
      );
    }
  };

  socket.on("getOnlineUsers", async () => {
    try {
      const quota = consumeSocketQuota("getOnlineUsers", currentUserId);
      if (!quota.allowed) {
        emitSocketError({
          code: "RATE_LIMITED",
          message: `Too many presence requests. Wait ${quota.retryAfterSeconds}s.`,
          retryAfter: quota.retryAfterSeconds,
        });
        return;
      }
      socket.emit("getOnlineUsers", getOnlineUsers());
    } catch (err) {
      console.error("Error handling getOnlineUsers:", err);
    }
  });

  socket.on("joinConversation", async (conversationId) => {
    try {
      if (!(await ensureSocketAuthorizedAndReady("room"))) return;

      const parsed = objectIdSchema.safeParse(conversationId);
      if (!parsed.success) {
        emitSocketError({
          code: "VALIDATION_ERROR",
          message: "Invalid conversation ID",
        });
        return;
      }
      const cleanId = parsed.data;
      const room = `conversation:${cleanId}`;

      const isMemberBefore = await Conversation.exists({
        _id: cleanId,
        participants: currentUserId,
      });

      if (!isMemberBefore) {
        socket.leave(room);
        emitSocketError({
          code: "FORBIDDEN",
          message: "Unauthorized to join this conversation",
        });
        return;
      }

      socket.join(room);

      // Re-verify post-join so a concurrent member removal cannot be undone by an in-flight join
      const isStillMember = await Conversation.exists({
        _id: cleanId,
        participants: currentUserId,
      });
      if (!isStillMember || !socket.connected) {
        socket.leave(room);
        emitSocketError({
          code: "FORBIDDEN",
          message: "Membership revoked before room join completed",
        });
      }
    } catch (err) {
      console.error("Error joining conversation room:", err);
      emitSocketError({
        code: "INTERNAL_ERROR",
        message: "Failed to join conversation",
      });
    }
  });

  socket.on("leaveConversation", (conversationId) => {
    try {
      const quota = consumeSocketQuota("room", currentUserId);
      if (!quota.allowed) {
        emitSocketError({
          code: "RATE_LIMITED",
          message: `Too many room operations. Wait ${quota.retryAfterSeconds}s.`,
          retryAfter: quota.retryAfterSeconds,
        });
        return;
      }
      const parsed = objectIdSchema.safeParse(conversationId);
      if (!parsed.success) return;
      // Leave only the targeted conversation room; private user room and other chats remain joined
      socket.leave(`conversation:${parsed.data}`);
    } catch (err) {
      console.error("Error leaving conversation room:", err);
    }
  });

  socket.on("typing", (data) => handleTypingEvent(data, true));
  socket.on("stopTyping", (data) => handleTypingEvent(data, false));

  socket.on("disconnect", () => {
    for (const target of activeTypingTargets.values()) {
      const payload = {
        userId: currentUserId,
        conversationId: target.conversationId,
      };
      if (target.conversationId) {
        socket
          .to(`conversation:${target.conversationId}`)
          .emit("userStoppedTyping", payload);
      } else if (target.receiverId) {
        socket
          .to(`user:${target.receiverId}`)
          .emit("userStoppedTyping", payload);
      }
    }
    activeTypingTargets.clear();
  });

  socket.on("markDelivered", async (rawData = {}, callback) => {
    const ack = typeof callback === "function" ? callback : () => {};
    try {
      const parsed = receiptMarkDeliveredSchema.safeParse(rawData ?? {});
      if (!parsed.success) {
        const errPayload = {
          code: "VALIDATION_ERROR",
          message: "Invalid markDelivered payload",
        };
        emitSocketError(errPayload);
        return ack({ ok: false, ...errPayload });
      }

      const authCheck = await ensureSocketAuthorizedAndReady("markDelivered");
      if (!authCheck) {
        return ack({ ok: false, code: "REJECTED" });
      }

      const result = await acknowledgeDelivery({
        io,
        userId: currentUserId,
        messageIds: parsed.data.messageIds,
      });
      return ack({ ok: true, ...result });
    } catch (err) {
      console.error("Error marking messages as delivered:", err);
      const errPayload = {
        code: "INTERNAL_ERROR",
        message: "Failed to record delivery acknowledgement",
      };
      emitSocketError(errPayload);
      return ack({ ok: false, ...errPayload });
    }
  });

  socket.on("markRead", async (rawData = {}, callback) => {
    const ack = typeof callback === "function" ? callback : () => {};
    try {
      const parsed = receiptMarkReadSchema.safeParse(rawData ?? {});
      if (!parsed.success) {
        const errPayload = {
          code: "VALIDATION_ERROR",
          message: "Invalid markRead payload",
        };
        emitSocketError(errPayload);
        return ack({ ok: false, ...errPayload });
      }

      const authCheck = await ensureSocketAuthorizedAndReady("markRead");
      if (!authCheck) {
        return ack({ ok: false, code: "REJECTED" });
      }

      const result = await acknowledgeRead({
        io,
        userId: currentUserId,
        conversationId: parsed.data.conversationId || null,
        messageIds: parsed.data.messageIds,
      });
      return ack({ ok: true, ...result });
    } catch (err) {
      console.error("Error marking messages as read:", err);
      const errPayload = {
        code: "INTERNAL_ERROR",
        message: "Failed to record read acknowledgement",
      };
      emitSocketError(errPayload);
      return ack({ ok: false, ...errPayload });
    }
  });

  socket.on("addReaction", async (rawData = {}) => {
    try {
      if (!(await ensureSocketAuthorizedAndReady("reaction"))) return;

      const parsed = socketAddReactionSchema.safeParse(rawData ?? {});
      if (!parsed.success) {
        emitSocketError({
          code: "VALIDATION_ERROR",
          message: "Invalid addReaction payload",
        });
        return;
      }

      await setReaction({
        io,
        messageId: parsed.data.messageId,
        userId: currentUserId,
        emoji: parsed.data.emoji,
      });
    } catch (err) {
      if (err?.statusCode) {
        emitSocketError({
          code: err.statusCode === 403 ? "FORBIDDEN" : "VALIDATION_ERROR",
          message: err.message,
        });
        return;
      }
      console.error("Error handling addReaction event:", err);
      emitSocketError({
        code: "INTERNAL_ERROR",
        message: "Failed to update reaction",
      });
    }
  });

  socket.on("removeReaction", async (rawData = {}) => {
    try {
      if (!(await ensureSocketAuthorizedAndReady("reaction"))) return;

      const parsed = socketRemoveReactionSchema.safeParse(rawData ?? {});
      if (!parsed.success) {
        emitSocketError({
          code: "VALIDATION_ERROR",
          message: "Invalid removeReaction payload",
        });
        return;
      }

      await clearReaction({
        io,
        messageId: parsed.data.messageId,
        userId: currentUserId,
      });
    } catch (err) {
      if (err?.statusCode) {
        emitSocketError({
          code: err.statusCode === 403 ? "FORBIDDEN" : "VALIDATION_ERROR",
          message: err.message,
        });
        return;
      }
      console.error("Error removing reaction:", err);
      emitSocketError({
        code: "INTERNAL_ERROR",
        message: "Failed to remove reaction",
      });
    }
  });
};

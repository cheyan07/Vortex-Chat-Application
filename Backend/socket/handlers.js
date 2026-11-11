import mongoose from "mongoose";
import Conversation from "../models/conversationModel.js";
import Message from "../models/messageModel.js";

const isValidObjectId = (id) => mongoose.Types.ObjectId.isValid(id);

export const registerSocketHandlers = (io, socket) => {
  const currentUserId = socket.userId;
  // Track active typing targets to clean up automatically on disconnect
  const activeTypingTargets = new Map();

  // -------------------------------------------------------------
  // 1. Join Conversation Room
  // -------------------------------------------------------------
  socket.on("joinConversation", async (conversationId) => {
    try {
      if (!conversationId || !isValidObjectId(conversationId)) return;

      const conversation = await Conversation.findOne({
        _id: conversationId,
        participants: currentUserId,
      });

      if (!conversation) {
        socket.emit("error", { message: "Unauthorized to join this conversation" });
        return;
      }

      socket.join(`conversation:${conversationId}`);
    } catch (err) {
      console.error("Error joining conversation room:", err);
    }
  });

  // -------------------------------------------------------------
  // 2. Leave Conversation Room
  // -------------------------------------------------------------
  socket.on("leaveConversation", (conversationId) => {
    if (conversationId) {
      socket.leave(`conversation:${conversationId}`);
    }
  });

  // -------------------------------------------------------------
  // 3. Typing Indicators (Conversation Scoped + Disconnect Cleanup)
  // -------------------------------------------------------------
  socket.on("typing", async (data = {}) => {
    try {
      const { conversationId, receiverId } = data || {};
      if (!conversationId && !receiverId) return;

      const payload = {
        userId: currentUserId,
        conversationId,
      };

      if (conversationId && isValidObjectId(conversationId)) {
        const isMember = await Conversation.exists({
          _id: conversationId,
          participants: currentUserId,
        });
        if (!isMember) return;

        activeTypingTargets.set(`conv:${conversationId}`, { conversationId });
        socket.to(`conversation:${conversationId}`).emit("userTyping", payload);
      } else if (
        receiverId &&
        isValidObjectId(receiverId) &&
        receiverId.toString() !== currentUserId
      ) {
        activeTypingTargets.set(`user:${receiverId}`, { receiverId });
        socket.to(`user:${receiverId}`).emit("userTyping", payload);
      }
    } catch (err) {
      console.error("Error broadcasting typing event:", err);
    }
  });

  socket.on("stopTyping", async (data = {}) => {
    try {
      const { conversationId, receiverId } = data || {};
      if (!conversationId && !receiverId) return;

      const payload = {
        userId: currentUserId,
        conversationId,
      };

      if (conversationId) {
        activeTypingTargets.delete(`conv:${conversationId}`);
        socket.to(`conversation:${conversationId}`).emit("userStoppedTyping", payload);
      } else if (receiverId) {
        activeTypingTargets.delete(`user:${receiverId}`);
        socket.to(`user:${receiverId}`).emit("userStoppedTyping", payload);
      }
    } catch (err) {
      console.error("Error broadcasting stopTyping event:", err);
    }
  });

  // Clear any stuck typing states when socket disconnects
  socket.on("disconnect", () => {
    for (const target of activeTypingTargets.values()) {
      const payload = {
        userId: currentUserId,
        conversationId: target.conversationId,
      };
      if (target.conversationId) {
        socket.to(`conversation:${target.conversationId}`).emit("userStoppedTyping", payload);
      } else if (target.receiverId) {
        socket.to(`user:${target.receiverId}`).emit("userStoppedTyping", payload);
      }
    }
    activeTypingTargets.clear();
  });

  // -------------------------------------------------------------
  // 4. Message Delivery Receipts
  // -------------------------------------------------------------
  socket.on("markDelivered", async (data = {}) => {
    try {
      const { messageIds } = data || {};
      if (!messageIds || !Array.isArray(messageIds) || messageIds.length === 0) return;

      const validIds = messageIds.filter(isValidObjectId);
      if (validIds.length === 0) return;

      const now = new Date();
      const messagesToUpdate = await Message.find({
        _id: { $in: validIds },
        senderId: { $ne: currentUserId },
        status: "SENT",
      });

      if (messagesToUpdate.length === 0) return;

      // Verify user belongs to the conversations of these messages
      const convIds = [...new Set(messagesToUpdate.map((m) => m.conversationId.toString()))];
      const authorizedConvs = await Conversation.find({
        _id: { $in: convIds },
        participants: currentUserId,
      }).select("_id");
      const authorizedConvSet = new Set(authorizedConvs.map((c) => c._id.toString()));

      const authorizedMessages = messagesToUpdate.filter((msg) =>
        authorizedConvSet.has(msg.conversationId.toString())
      );
      if (authorizedMessages.length === 0) return;

      const updatedIds = authorizedMessages.map((m) => m._id);
      const sendersToNotify = new Set(
        authorizedMessages.map((m) => m.senderId.toString())
      );

      await Promise.all([
        Message.updateMany(
          { _id: { $in: updatedIds }, status: "SENT" },
          { $set: { status: "DELIVERED" } }
        ),
        Message.updateMany(
          { _id: { $in: updatedIds }, "deliveryMetadata.userId": { $ne: currentUserId } },
          { $push: { deliveryMetadata: { userId: currentUserId, deliveredAt: now } } }
        ),
      ]);

      for (const senderId of sendersToNotify) {
        io.to(`user:${senderId}`).emit("messagesDelivered", {
          messageIds: updatedIds,
          deliveredTo: currentUserId,
          deliveredAt: now,
        });
      }
    } catch (err) {
      console.error("Error marking messages as delivered:", err);
    }
  });

  // -------------------------------------------------------------
  // 5. Message Read Receipts
  // -------------------------------------------------------------
  socket.on("markRead", async (data = {}) => {
    try {
      const { conversationId, messageIds } = data || {};
      const now = new Date();
      const query = {
        senderId: { $ne: currentUserId },
        status: { $ne: "READ" },
      };

      if (conversationId && isValidObjectId(conversationId)) {
        const isMember = await Conversation.exists({
          _id: conversationId,
          participants: currentUserId,
        });
        if (!isMember) return;
        query.conversationId = conversationId;
      } else if (messageIds && Array.isArray(messageIds) && messageIds.length > 0) {
        const validIds = messageIds.filter(isValidObjectId);
        if (validIds.length === 0) return;
        query._id = { $in: validIds };
      } else {
        return;
      }

      const unreadMessages = await Message.find(query);
      if (unreadMessages.length === 0) return;

      const convIds = [...new Set(unreadMessages.map((m) => m.conversationId.toString()))];
      const authorizedConvs = await Conversation.find({
        _id: { $in: convIds },
        participants: currentUserId,
      }).select("_id");
      const authorizedConvSet = new Set(authorizedConvs.map((c) => c._id.toString()));

      const authorizedMessages = unreadMessages.filter((msg) =>
        authorizedConvSet.has(msg.conversationId.toString())
      );
      if (authorizedMessages.length === 0) return;

      const updatedIds = authorizedMessages.map((m) => m._id);
      const sendersToNotify = new Set(
        authorizedMessages.map((m) => m.senderId.toString())
      );

      await Promise.all([
        Message.updateMany(
          { _id: { $in: updatedIds }, status: { $ne: "READ" } },
          { $set: { status: "READ" } }
        ),
        Message.updateMany(
          { _id: { $in: updatedIds }, "readMetadata.userId": { $ne: currentUserId } },
          { $push: { readMetadata: { userId: currentUserId, readAt: now } } }
        ),
        Message.updateMany(
          { _id: { $in: updatedIds }, "deliveryMetadata.userId": { $ne: currentUserId } },
          { $push: { deliveryMetadata: { userId: currentUserId, deliveredAt: now } } }
        ),
      ]);

      for (const senderId of sendersToNotify) {
        io.to(`user:${senderId}`).emit("messagesRead", {
          messageIds: updatedIds,
          conversationId,
          readBy: currentUserId,
          readAt: now,
        });
      }

      if (conversationId) {
        socket.to(`conversation:${conversationId}`).emit("conversationRead", {
          conversationId,
          readBy: currentUserId,
          readAt: now,
          messageIds: updatedIds,
        });
      }
    } catch (err) {
      console.error("Error marking messages as read:", err);
    }
  });

  // -------------------------------------------------------------
  // 6. Message Reactions
  // -------------------------------------------------------------
  socket.on("addReaction", async (data = {}) => {
    try {
      const { messageId, emoji } = data || {};
      if (!messageId || !isValidObjectId(messageId) || !emoji || typeof emoji !== "string") return;

      const message = await Message.findById(messageId);
      if (!message) return;

      const conversation = await Conversation.findOne({
        _id: message.conversationId,
        participants: currentUserId,
      });

      if (!conversation) {
        socket.emit("error", { message: "Unauthorized to react to this message" });
        return;
      }

      const existingReactionIndex = message.reactions.findIndex(
        (r) => r.userId?.toString() === currentUserId
      );

      if (existingReactionIndex > -1) {
        if (message.reactions[existingReactionIndex].emoji === emoji) {
          message.reactions.splice(existingReactionIndex, 1);
        } else {
          message.reactions[existingReactionIndex].emoji = emoji;
          message.reactions[existingReactionIndex].createdAt = new Date();
        }
      } else {
        message.reactions.push({
          userId: currentUserId,
          emoji,
          createdAt: new Date(),
        });
      }

      await message.save();

      const payload = {
        messageId: message._id,
        conversationId: message.conversationId,
        reactions: message.reactions,
      };

      io.to(`conversation:${message.conversationId}`).emit("reactionUpdated", payload);
      conversation.participants.forEach((participantId) => {
        io.to(`user:${participantId.toString()}`).emit("reactionUpdated", payload);
      });
    } catch (err) {
      console.error("Error handling addReaction event:", err);
    }
  });

  socket.on("removeReaction", async (data = {}) => {
    try {
      const { messageId } = data || {};
      if (!messageId || !isValidObjectId(messageId)) return;

      const message = await Message.findById(messageId);
      if (!message) return;

      const conversation = await Conversation.findOne({
        _id: message.conversationId,
        participants: currentUserId,
      });
      if (!conversation) {
        socket.emit("error", { message: "Unauthorized to modify reactions on this message" });
        return;
      }

      message.reactions = message.reactions.filter(
        (r) => r.userId?.toString() !== currentUserId
      );
      await message.save();

      const payload = {
        messageId: message._id,
        conversationId: message.conversationId,
        reactions: message.reactions,
      };

      io.to(`conversation:${message.conversationId}`).emit("reactionUpdated", payload);
      conversation.participants.forEach((participantId) => {
        io.to(`user:${participantId.toString()}`).emit("reactionUpdated", payload);
      });
    } catch (err) {
      console.error("Error removing reaction:", err);
    }
  });
};

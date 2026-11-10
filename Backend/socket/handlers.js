import Conversation from "../models/conversationModel.js";
import Message from "../models/messageModel.js";

export const registerSocketHandlers = (io, socket, userSocketMap) => {
  const currentUserId = socket.userId;

  // -------------------------------------------------------------
  // 1. Join Conversation Room
  // -------------------------------------------------------------
  socket.on("joinConversation", async (conversationId) => {
    try {
      if (!conversationId) return;

      // Validate that the user is actually a participant of this conversation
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
  // 3. Typing Indicators (Conversation Scoped)
  // -------------------------------------------------------------
  socket.on("typing", async ({ conversationId, receiverId }) => {
    try {
      if (!conversationId && !receiverId) return;

      const payload = {
        userId: currentUserId,
        conversationId,
      };

      if (conversationId) {
        // Broadcast to conversation room except current sender
        socket.to(`conversation:${conversationId}`).emit("userTyping", payload);
      } else if (receiverId) {
        // Broadcast to receiver's user room
        socket.to(`user:${receiverId}`).emit("userTyping", payload);
      }
    } catch (err) {
      console.error("Error broadcasting typing event:", err);
    }
  });

  socket.on("stopTyping", async ({ conversationId, receiverId }) => {
    try {
      const payload = {
        userId: currentUserId,
        conversationId,
      };

      if (conversationId) {
        socket.to(`conversation:${conversationId}`).emit("userStoppedTyping", payload);
      } else if (receiverId) {
        socket.to(`user:${receiverId}`).emit("userStoppedTyping", payload);
      }
    } catch (err) {
      console.error("Error broadcasting stopTyping event:", err);
    }
  });

  // -------------------------------------------------------------
  // 4. Message Delivery Receipts
  // -------------------------------------------------------------
  socket.on("markDelivered", async ({ messageIds }) => {
    try {
      if (!messageIds || !Array.isArray(messageIds) || messageIds.length === 0) return;

      const now = new Date();
      // Update messages where this user is receiver and not yet marked delivered
      const messagesToUpdate = await Message.find({
        _id: { $in: messageIds },
        senderId: { $ne: currentUserId },
        status: "SENT",
      });

      if (messagesToUpdate.length === 0) return;

      const updatedIds = [];
      const sendersToNotify = new Set();

      for (const msg of messagesToUpdate) {
        msg.status = "DELIVERED";
        if (!msg.deliveryMetadata.some((d) => d.userId?.toString() === currentUserId)) {
          msg.deliveryMetadata.push({ userId: currentUserId, deliveredAt: now });
        }
        await msg.save();
        updatedIds.push(msg._id);
        sendersToNotify.add(msg.senderId.toString());
      }

      // Notify senders in real time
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
  socket.on("markRead", async ({ conversationId, messageIds }) => {
    try {
      const now = new Date();
      let query = {
        senderId: { $ne: currentUserId },
        status: { $ne: "READ" },
      };

      if (conversationId) {
        query.conversationId = conversationId;
      } else if (messageIds && Array.isArray(messageIds) && messageIds.length > 0) {
        query._id = { $in: messageIds };
      } else {
        return;
      }

      const unreadMessages = await Message.find(query);
      if (unreadMessages.length === 0) return;

      const updatedIds = [];
      const sendersToNotify = new Set();

      for (const msg of unreadMessages) {
        msg.status = "READ";
        if (!msg.readMetadata.some((r) => r.userId?.toString() === currentUserId)) {
          msg.readMetadata.push({ userId: currentUserId, readAt: now });
        }
        // Also ensure delivered status is present
        if (!msg.deliveryMetadata.some((d) => d.userId?.toString() === currentUserId)) {
          msg.deliveryMetadata.push({ userId: currentUserId, deliveredAt: now });
        }
        await msg.save();
        updatedIds.push(msg._id);
        sendersToNotify.add(msg.senderId.toString());
      }

      // Notify senders
      for (const senderId of sendersToNotify) {
        io.to(`user:${senderId}`).emit("messagesRead", {
          messageIds: updatedIds,
          conversationId,
          readBy: currentUserId,
          readAt: now,
        });
      }

      // Also update conversation room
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
  socket.on("addReaction", async ({ messageId, emoji }) => {
    try {
      if (!messageId || !emoji) return;

      const message = await Message.findById(messageId);
      if (!message) return;

      // Verify user belongs to conversation
      const conversation = await Conversation.findOne({
        _id: message.conversationId,
        participants: currentUserId,
      });

      if (!conversation) {
        socket.emit("error", { message: "Unauthorized to react to this message" });
        return;
      }

      // Check if user already reacted with this emoji
      const existingReactionIndex = message.reactions.findIndex(
        (r) => r.userId.toString() === currentUserId
      );

      if (existingReactionIndex > -1) {
        if (message.reactions[existingReactionIndex].emoji === emoji) {
          // Toggle off if same emoji clicked again
          message.reactions.splice(existingReactionIndex, 1);
        } else {
          // Update to new emoji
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

      // Broadcast to conversation room and participants
      io.to(`conversation:${message.conversationId}`).emit("reactionUpdated", payload);
      conversation.participants.forEach((participantId) => {
        io.to(`user:${participantId.toString()}`).emit("reactionUpdated", payload);
      });
    } catch (err) {
      console.error("Error handling addReaction event:", err);
    }
  });

  socket.on("removeReaction", async ({ messageId }) => {
    try {
      if (!messageId) return;

      const message = await Message.findById(messageId);
      if (!message) return;

      message.reactions = message.reactions.filter(
        (r) => r.userId.toString() !== currentUserId
      );
      await message.save();

      const payload = {
        messageId: message._id,
        conversationId: message.conversationId,
        reactions: message.reactions,
      };

      io.to(`conversation:${message.conversationId}`).emit("reactionUpdated", payload);
      const conversation = await Conversation.findById(message.conversationId);
      if (conversation) {
        conversation.participants.forEach((participantId) => {
          io.to(`user:${participantId.toString()}`).emit("reactionUpdated", payload);
        });
      }
    } catch (err) {
      console.error("Error removing reaction:", err);
    }
  });
};


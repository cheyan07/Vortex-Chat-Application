import mongoose from "mongoose";
import Conversation from "../models/conversationModel.js";
import Message from "../models/messageModel.js";

const isValidObjectId = (id) => mongoose.Types.ObjectId.isValid(id);

export const registerSocketHandlers = (io, socket) => {
  const currentUserId = socket.userId;
  // Track active typing targets to clean up automatically on disconnect
  const activeTypingTargets = new Map();

  const emitSocketError = (message) => {
    socket.emit("app_error", { message });
    socket.emit("error", { message });
  };

  const handleTypingEvent = async (data = {}, isTyping) => {
    try {
      const { conversationId, receiverId } = data || {};
      if (!conversationId && !receiverId) return;

      const payload = { userId: currentUserId, conversationId };
      const eventName = isTyping ? "userTyping" : "userStoppedTyping";

      if (conversationId && isValidObjectId(conversationId)) {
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
      } else if (
        receiverId &&
        isValidObjectId(receiverId) &&
        receiverId.toString() !== currentUserId
      ) {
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

  const authorizeReactionTarget = async (messageId, unauthorizedMessage) => {
    const message = await Message.findById(messageId);
    if (!message) return null;

    const conversation = await Conversation.findOne({
      _id: message.conversationId,
      participants: currentUserId,
    });
    if (!conversation) {
      emitSocketError(unauthorizedMessage);
      return null;
    }
    return { message, conversation };
  };

  const broadcastReactionUpdated = (conversation, message) => {
    const payload = {
      messageId: message._id,
      conversationId: message.conversationId,
      reactions: message.reactions,
    };
    let emitter = io.to(`conversation:${message.conversationId}`);
    for (const participantId of conversation.participants) {
      emitter = emitter.to(`user:${participantId.toString()}`);
    }
    emitter.emit("reactionUpdated", payload);
  };

  socket.on("joinConversation", async (conversationId) => {
    try {
      if (!conversationId || !isValidObjectId(conversationId)) return;

      const conversation = await Conversation.findOne({
        _id: conversationId,
        participants: currentUserId,
      });

      if (!conversation) {
        emitSocketError("Unauthorized to join this conversation");
        return;
      }

      socket.join(`conversation:${conversationId}`);
    } catch (err) {
      console.error("Error joining conversation room:", err);
    }
  });

  socket.on("leaveConversation", (conversationId) => {
    if (conversationId) {
      socket.leave(`conversation:${conversationId}`);
    }
  });

  socket.on("typing", (data) => handleTypingEvent(data, true));
  socket.on("stopTyping", (data) => handleTypingEvent(data, false));

  // Clear any stuck typing states when socket disconnects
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

  socket.on("markDelivered", async (data = {}) => {
    try {
      const { messageIds } = data || {};
      if (!messageIds || !Array.isArray(messageIds) || messageIds.length === 0)
        return;

      const boundedIds = messageIds.slice(0, 100);
      const validIds = boundedIds.filter(isValidObjectId);
      if (validIds.length === 0) return;

      const now = new Date();
      const messagesToUpdate = await Message.find({
        _id: { $in: validIds },
        senderId: { $ne: currentUserId },
        status: "SENT",
      });

      if (messagesToUpdate.length === 0) return;

      // Verify user belongs to the conversations of these messages
      const convIds = [
        ...new Set(messagesToUpdate.map((m) => m.conversationId.toString())),
      ];
      const authorizedConvs = await Conversation.find({
        _id: { $in: convIds },
        participants: currentUserId,
      }).select("_id");
      const authorizedConvSet = new Set(
        authorizedConvs.map((c) => c._id.toString()),
      );

      const authorizedMessages = messagesToUpdate.filter((msg) => {
        if (!authorizedConvSet.has(msg.conversationId.toString())) return false;
        // For direct messages, only the actual receiver can mark delivered
        if (msg.receiverId && msg.receiverId.toString() !== currentUserId)
          return false;
        return true;
      });
      if (authorizedMessages.length === 0) return;

      const updatedIds = authorizedMessages.map((m) => m._id);
      const sendersToNotify = new Set(
        authorizedMessages.map((m) => m.senderId.toString()),
      );

      await Promise.all([
        Message.updateMany(
          { _id: { $in: updatedIds }, status: "SENT" },
          { $set: { status: "DELIVERED" } },
        ),
        Message.updateMany(
          {
            _id: { $in: updatedIds },
            "deliveryMetadata.userId": { $ne: currentUserId },
          },
          {
            $push: {
              deliveryMetadata: { userId: currentUserId, deliveredAt: now },
            },
          },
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

  socket.on("markRead", async (data = {}) => {
    try {
      const { conversationId, messageIds } = data || {};
      const now = new Date();
      const query = {
        senderId: { $ne: currentUserId },
        $or: [
          { status: { $ne: "READ" } },
          { "readMetadata.userId": { $ne: currentUserId } },
        ],
      };

      if (conversationId && isValidObjectId(conversationId)) {
        const isMember = await Conversation.exists({
          _id: conversationId,
          participants: currentUserId,
        });
        if (!isMember) return;
        query.conversationId = conversationId;
      } else if (
        messageIds &&
        Array.isArray(messageIds) &&
        messageIds.length > 0
      ) {
        const boundedIds = messageIds.slice(0, 100);
        const validIds = boundedIds.filter(isValidObjectId);
        if (validIds.length === 0) return;
        query._id = { $in: validIds };
      } else {
        return;
      }

      const unreadMessages = await Message.find(query);
      if (unreadMessages.length === 0) return;

      const convIds = [
        ...new Set(unreadMessages.map((m) => m.conversationId.toString())),
      ];
      const authorizedConvs = await Conversation.find({
        _id: { $in: convIds },
        participants: currentUserId,
      }).select("_id type");
      const authorizedConvMap = new Map(
        authorizedConvs.map((c) => [c._id.toString(), c.type]),
      );

      const authorizedMessages = unreadMessages.filter((msg) => {
        const convType = authorizedConvMap.get(msg.conversationId.toString());
        if (!convType) return false;
        if (msg.receiverId && msg.receiverId.toString() !== currentUserId)
          return false;
        const alreadyReadByUser = msg.readMetadata?.some(
          (r) => r.userId?.toString() === currentUserId,
        );
        if (convType === "GROUP") {
          return !alreadyReadByUser;
        }
        return msg.status !== "READ" || !alreadyReadByUser;
      });
      if (authorizedMessages.length === 0) return;

      const updatedIds = authorizedMessages.map((m) => m._id);
      const targetConvId =
        conversationId || authorizedMessages[0].conversationId.toString();
      const sendersToNotify = new Set(
        authorizedMessages.map((m) => m.senderId.toString()),
      );

      await Promise.all([
        Message.updateMany(
          { _id: { $in: updatedIds }, status: { $ne: "READ" } },
          { $set: { status: "READ" } },
        ),
        Message.updateMany(
          {
            _id: { $in: updatedIds },
            "readMetadata.userId": { $ne: currentUserId },
          },
          { $push: { readMetadata: { userId: currentUserId, readAt: now } } },
        ),
        Message.updateMany(
          {
            _id: { $in: updatedIds },
            "deliveryMetadata.userId": { $ne: currentUserId },
          },
          {
            $push: {
              deliveryMetadata: { userId: currentUserId, deliveredAt: now },
            },
          },
        ),
      ]);

      for (const senderId of sendersToNotify) {
        io.to(`user:${senderId}`).emit("messagesRead", {
          messageIds: updatedIds,
          conversationId: targetConvId,
          readBy: currentUserId,
          readAt: now,
        });
      }

      if (targetConvId) {
        const convType =
          authorizedConvMap.get(targetConvId.toString()) || "DIRECT";
        const partnerId =
          convType === "DIRECT"
            ? authorizedMessages[0]?.senderId?.toString()
            : undefined;
        const readPayload = {
          conversationId: targetConvId,
          conversationType: convType,
          targetId: partnerId,
          readBy: currentUserId,
          readAt: now,
          messageIds: updatedIds,
        };
        socket
          .to(`conversation:${targetConvId}`)
          .emit("conversationRead", readPayload);
        // Sync unread badge clearing across reader's other tabs
        io.to(`user:${currentUserId}`).emit("conversationRead", readPayload);
      }
    } catch (err) {
      console.error("Error marking messages as read:", err);
    }
  });

  socket.on("addReaction", async (data = {}) => {
    try {
      const { messageId, emoji } = data || {};
      if (
        !messageId ||
        !isValidObjectId(messageId) ||
        !emoji ||
        typeof emoji !== "string" ||
        emoji.length > 16
      ) {
        return;
      }

      const target = await authorizeReactionTarget(
        messageId,
        "Unauthorized to react to this message",
      );
      if (!target) return;
      const { message, conversation } = target;

      const existingReactionIndex = message.reactions.findIndex(
        (r) => r.userId?.toString() === currentUserId,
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
      broadcastReactionUpdated(conversation, message);
    } catch (err) {
      console.error("Error handling addReaction event:", err);
    }
  });

  socket.on("removeReaction", async (data = {}) => {
    try {
      const { messageId } = data || {};
      if (!messageId || !isValidObjectId(messageId)) return;

      const target = await authorizeReactionTarget(
        messageId,
        "Unauthorized to modify reactions on this message",
      );
      if (!target) return;
      const { message, conversation } = target;

      message.reactions = message.reactions.filter(
        (r) => r.userId?.toString() !== currentUserId,
      );
      await message.save();
      broadcastReactionUpdated(conversation, message);
    } catch (err) {
      console.error("Error removing reaction:", err);
    }
  });
};

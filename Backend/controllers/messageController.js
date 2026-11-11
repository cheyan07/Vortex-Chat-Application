import mongoose from "mongoose";
import Conversation from "../models/conversationModel.js";
import Message from "../models/messageModel.js";
import User from "../models/userModel.js";
import { io, isUserOnline } from "../socket/socket.js";

export const sendMessage = async (req, res) => {
  try {
    const senderId = req.id;
    const targetId = req.params.id; // Either receiver user ID or conversation ID
    const { message, idempotencyKey } = req.body;

    if (!message || !message.trim()) {
      return res.status(400).json({
        success: false,
        message: "Message content cannot be empty",
      });
    }

    const cleanIdempotencyKey =
      typeof idempotencyKey === "string" && idempotencyKey.trim()
        ? idempotencyKey.trim()
        : undefined;

    // Check for idempotent retry
    if (cleanIdempotencyKey) {
      const existing = await Message.findOne({
        senderId,
        idempotencyKey: cleanIdempotencyKey,
      }).populate("senderId", "fullName userName profilePhoto");

      if (existing) {
        return res.status(200).json({
          success: true,
          newMessage: existing,
          isDuplicate: true,
        });
      }
    }

    let conversation = null;
    let receiverId = null;

    // Check if targetId is an existing conversation (e.g. Group conversation or existing Direct ID)
    const existingConv = await Conversation.findById(targetId);

    if (existingConv) {
      // Ensure sender is a participant
      const isParticipant = existingConv.participants.some(
        (p) => p.toString() === senderId.toString()
      );
      if (!isParticipant) {
        return res.status(403).json({
          success: false,
          message: "You are not a member of this conversation",
        });
      }
      conversation = existingConv;
      if (conversation.type === "DIRECT") {
        const otherParticipant = conversation.participants.find(
          (p) => p.toString() !== senderId.toString()
        );
        receiverId = otherParticipant ? otherParticipant.toString() : null;
      }
    } else {
      // Target is a recipient user ID for a direct conversation
      receiverId = targetId;
      if (receiverId.toString() === senderId.toString()) {
        return res.status(400).json({
          success: false,
          message: "Cannot send a direct message to yourself",
        });
      }

      const recipientExists = await User.exists({ _id: receiverId });
      if (!recipientExists) {
        return res.status(404).json({
          success: false,
          message: "Recipient user not found",
        });
      }

      const directKey = Conversation.getDirectKey(senderId, receiverId);

      // Race-condition-safe conversation retrieval / creation
      conversation = await Conversation.findOne({ directKey });

      if (!conversation) {
        // Fallback for legacy direct conversations created without directKey
        conversation = await Conversation.findOne({
          type: "DIRECT",
          participants: { $all: [senderId, receiverId], $size: 2 },
        });

        if (conversation && !conversation.directKey) {
          await Conversation.updateOne(
            { _id: conversation._id, directKey: { $exists: false } },
            { $set: { directKey } }
          );
          conversation.directKey = directKey;
        }
      }

      if (!conversation) {
        try {
          conversation = await Conversation.create({
            type: "DIRECT",
            directKey,
            participants: [senderId, receiverId],
            participantsMeta: [
              { user: senderId, role: "GROUP_MEMBER" },
              { user: receiverId, role: "GROUP_MEMBER" },
            ],
          });
        } catch (createErr) {
          if (createErr.code === 11000) {
            // Concurrency race: another request created it in parallel
            conversation = await Conversation.findOne({ directKey });
          } else {
            throw createErr;
          }
        }
      }
    }

    // Determine initial status based on recipient active presence
    const isDirect = conversation.type === "DIRECT";
    const recipientOnline = isDirect && receiverId && isUserOnline(receiverId);

    const initialStatus = recipientOnline ? "DELIVERED" : "SENT";
    const now = new Date();

    const deliveryMetadata = recipientOnline
      ? [{ userId: receiverId, deliveredAt: now }]
      : [];

    let newMessage;
    try {
      newMessage = await Message.create({
        conversationId: conversation._id,
        senderId,
        receiverId: isDirect ? receiverId : null,
        message: message.trim(),
        status: initialStatus,
        deliveryMetadata,
        reactions: [],
        ...(cleanIdempotencyKey ? { idempotencyKey: cleanIdempotencyKey } : {}),
      });
    } catch (msgErr) {
      if (msgErr.code === 11000 && cleanIdempotencyKey) {
        const existing = await Message.findOne({
          senderId,
          idempotencyKey: cleanIdempotencyKey,
        }).populate("senderId", "fullName userName profilePhoto");
        if (existing) {
          return res.status(200).json({
            success: true,
            newMessage: existing,
            isDuplicate: true,
          });
        }
      }
      throw msgErr;
    }

    // Atomic update prevents Mongoose VersionError under simultaneous group messages
    await Conversation.findByIdAndUpdate(conversation._id, {
      $set: { lastMessage: newMessage._id },
      $push: { messages: newMessage._id },
    });

    const populatedMessage = await Message.findById(newMessage._id).populate(
      "senderId",
      "fullName userName profilePhoto"
    );

    // Socket.IO real-time emission
    if (isDirect && receiverId) {
      // Deliver to recipient's personal room (all their devices/tabs)
      io.to(`user:${receiverId}`).emit("newMessage", populatedMessage);

      if (recipientOnline) {
        // Emit delivery confirmation to sender
        io.to(`user:${senderId}`).emit("messagesDelivered", {
          messageIds: [populatedMessage._id],
          deliveredTo: receiverId,
          deliveredAt: now,
        });
      }
    } else {
      // Group message: broadcast to group conversation room
      io.to(`conversation:${conversation._id}`).emit("newMessage", populatedMessage);
      // Also emit to all participants' rooms in case they haven't joined room yet
      conversation.participants.forEach((participantId) => {
        if (participantId.toString() !== senderId.toString()) {
          io.to(`user:${participantId.toString()}`).emit("newMessage", populatedMessage);
        }
      });
    }

    return res.status(200).json({
      success: true,
      newMessage: populatedMessage,
    });
  } catch (err) {
    console.error("sendMessage error:", err);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const getMessage = async (req, res) => {
  try {
    const senderId = req.id;
    const targetId = req.params.id; // Receiver user ID or conversation ID
    const { cursor, limit = 50 } = req.validatedQuery || req.query;
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 50));

    let conversation = await Conversation.findById(targetId);

    if (!conversation) {
      const directKey = Conversation.getDirectKey(senderId, targetId);
      conversation =
        (await Conversation.findOne({ directKey })) ||
        (await Conversation.findOne({
          type: "DIRECT",
          participants: { $all: [senderId, targetId], $size: 2 },
        }));
    }

    if (!conversation) {
      return res.status(200).json([]);
    }

    // Verify user is a participant
    const isMember = conversation.participants.some(
      (p) => p.toString() === senderId.toString()
    );
    if (!isMember) {
      return res.status(403).json({
        success: false,
        message: "You are not a member of this conversation",
      });
    }

    const messageQuery = { conversationId: conversation._id };
    if (cursor && mongoose.Types.ObjectId.isValid(cursor)) {
      // Cursor pagination: fetch messages strictly older than the cursor within this conversation
      const cursorMessage = await Message.findOne({
        _id: cursor,
        conversationId: conversation._id,
      });
      if (cursorMessage) {
        messageQuery.$or = [
          { createdAt: { $lt: cursorMessage.createdAt } },
          { createdAt: cursorMessage.createdAt, _id: { $lt: cursorMessage._id } },
        ];
      }
    }

    const messages = await Message.find(messageQuery)
      .sort({ createdAt: -1, _id: -1 })
      .limit(limitNum)
      .populate("senderId", "fullName userName profilePhoto")
      .lean();

    // Reverse to chronological order (oldest to newest)
    messages.reverse();

    // Automatically mark unread messages as READ for the opening user
    const unreadMessages = messages.filter(
      (m) =>
        m.senderId?._id &&
        m.senderId._id.toString() !== senderId.toString() &&
        m.status !== "READ"
    );

    if (unreadMessages.length > 0) {
      const now = new Date();
      const unreadIds = unreadMessages.map((m) => m._id);

      await Promise.all([
        Message.updateMany({ _id: { $in: unreadIds } }, { $set: { status: "READ" } }),
        Message.updateMany(
          { _id: { $in: unreadIds }, "readMetadata.userId": { $ne: senderId } },
          { $push: { readMetadata: { userId: senderId, readAt: now } } }
        ),
        Message.updateMany(
          { _id: { $in: unreadIds }, "deliveryMetadata.userId": { $ne: senderId } },
          { $push: { deliveryMetadata: { userId: senderId, deliveredAt: now } } }
        ),
      ]);

      // Keep returned lean message objects consistent with persisted status
      unreadMessages.forEach((m) => {
        m.status = "READ";
      });

      // Notify the senders
      const senders = new Set(
        unreadMessages.map((m) => m.senderId?._id?.toString()).filter(Boolean)
      );
      senders.forEach((sId) => {
        io.to(`user:${sId}`).emit("messagesRead", {
          messageIds: unreadIds,
          conversationId: conversation._id,
          readBy: senderId,
          readAt: now,
        });
      });
    }

    return res.status(200).json(messages);
  } catch (err) {
    console.error("getMessage error:", err);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const addReaction = async (req, res) => {
  try {
    const userId = req.id;
    const messageId = req.params.id;
    const { emoji } = req.body;

    if (!emoji) {
      return res.status(400).json({ success: false, message: "Emoji is required" });
    }

    const message = await Message.findById(messageId);
    if (!message) {
      return res.status(404).json({ success: false, message: "Message not found" });
    }

    const conversation = await Conversation.findOne({
      _id: message.conversationId,
      participants: userId,
    });

    if (!conversation) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to react to this message",
      });
    }

    const existingIndex = message.reactions.findIndex(
      (r) => r.userId.toString() === userId.toString()
    );

    if (existingIndex > -1) {
      if (message.reactions[existingIndex].emoji === emoji) {
        // Toggle off
        message.reactions.splice(existingIndex, 1);
      } else {
        // Update reaction
        message.reactions[existingIndex].emoji = emoji;
        message.reactions[existingIndex].createdAt = new Date();
      }
    } else {
      message.reactions.push({
        userId,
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
    conversation.participants.forEach((pId) => {
      io.to(`user:${pId.toString()}`).emit("reactionUpdated", payload);
    });

    return res.status(200).json({
      success: true,
      reactions: message.reactions,
    });
  } catch (err) {
    console.error("addReaction error:", err);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const removeReaction = async (req, res) => {
  try {
    const userId = req.id;
    const messageId = req.params.id;

    const message = await Message.findById(messageId);
    if (!message) {
      return res.status(404).json({ success: false, message: "Message not found" });
    }

    const conversation = await Conversation.findOne({
      _id: message.conversationId,
      participants: userId,
    });
    if (!conversation) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to modify reactions on this message",
      });
    }

    message.reactions = message.reactions.filter(
      (r) => r.userId?.toString() !== userId.toString()
    );
    await message.save();

    const payload = {
      messageId: message._id,
      conversationId: message.conversationId,
      reactions: message.reactions,
    };

    io.to(`conversation:${message.conversationId}`).emit("reactionUpdated", payload);
    conversation.participants.forEach((pId) => {
      io.to(`user:${pId.toString()}`).emit("reactionUpdated", payload);
    });

    return res.status(200).json({
      success: true,
      reactions: message.reactions,
    });
  } catch (err) {
    console.error("removeReaction error:", err);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

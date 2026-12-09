import mongoose from "mongoose";
import Conversation from "../models/conversationModel.js";
import Message from "../models/messageModel.js";
import User from "../models/userModel.js";
import { io, isUserOnline } from "../socket/socket.js";
import { sanitizeUserForViewer } from "../utils/sanitizeUser.js";

const SENDER_PUBLIC_FIELDS =
  "fullName userName profilePhoto profilePhotoVisibility gender";

const sanitizeMessageForViewer = (msgDoc, viewerId = null) => {
  if (!msgDoc) return msgDoc;
  const raw =
    typeof msgDoc.toObject === "function" ? msgDoc.toObject() : { ...msgDoc };
  if (raw.senderId && typeof raw.senderId === "object" && raw.senderId._id) {
    raw.senderId = sanitizeUserForViewer(raw.senderId, viewerId);
  }
  return raw;
};

const isConversationMember = (conversation, userId) =>
  conversation.participants.some((p) => p.toString() === userId.toString());

// Single chained broadcast deduplicates sockets across conversation and user rooms
const emitToConversationAndParticipants = (conversation, event, payload) => {
  let emitter = io.to(`conversation:${conversation._id}`);
  for (const pId of conversation.participants) {
    emitter = emitter.to(`user:${pId.toString()}`);
  }
  emitter.emit(event, payload);
};

const emitReactionUpdated = (conversation, message) =>
  emitToConversationAndParticipants(conversation, "reactionUpdated", {
    messageId: message._id,
    conversationId: message.conversationId,
    reactions: message.reactions,
  });

const findMessageForParticipant = async (
  messageId,
  userId,
  res,
  forbiddenMessage,
) => {
  const message = await Message.findById(messageId);
  if (!message) {
    res.status(404).json({ success: false, message: "Message not found" });
    return null;
  }
  const conversation = await Conversation.findOne({
    _id: message.conversationId,
    participants: userId,
  });
  if (!conversation) {
    res.status(403).json({ success: false, message: forbiddenMessage });
    return null;
  }
  return { message, conversation };
};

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
      }).populate("senderId", SENDER_PUBLIC_FIELDS);

      if (existing) {
        const sameTarget =
          existing.conversationId?.toString() === targetId.toString() ||
          existing.receiverId?.toString() === targetId.toString();
        if (!sameTarget) {
          return res.status(409).json({
            success: false,
            message:
              "Idempotency key already used for a different conversation",
          });
        }
        return res.status(200).json({
          success: true,
          newMessage: sanitizeMessageForViewer(existing, senderId),
          isDuplicate: true,
        });
      }
    }

    let conversation = null;
    let receiverId = null;

    const existingConv = await Conversation.findById(targetId);

    if (existingConv) {
      if (!isConversationMember(existingConv, senderId)) {
        return res.status(403).json({
          success: false,
          message: "You are not a member of this conversation",
        });
      }
      conversation = existingConv;
      if (conversation.type === "DIRECT") {
        const otherParticipant = conversation.participants.find(
          (p) => p.toString() !== senderId.toString(),
        );
        receiverId = otherParticipant ? otherParticipant.toString() : null;
      }
    } else {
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
            { $set: { directKey } },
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
        }).populate("senderId", SENDER_PUBLIC_FIELDS);
        if (existing) {
          return res.status(200).json({
            success: true,
            newMessage: sanitizeMessageForViewer(existing, senderId),
            isDuplicate: true,
          });
        }
      }
      throw msgErr;
    }

    // Atomic update maintains the latest message reference on Conversation
    await Conversation.findByIdAndUpdate(conversation._id, {
      $set: { lastMessage: newMessage._id },
    });

    const populatedMessage = await Message.findById(newMessage._id).populate(
      "senderId",
      SENDER_PUBLIC_FIELDS,
    );

    const payloadForRecipients = {
      ...sanitizeMessageForViewer(populatedMessage, null),
      conversationType: conversation.type,
    };
    const payloadForSender = {
      ...sanitizeMessageForViewer(populatedMessage, senderId),
      conversationType: conversation.type,
    };

    if (isDirect && receiverId) {
      io.to(`user:${receiverId}`).emit("newMessage", payloadForRecipients);
      io.to(`user:${senderId}`).emit("newMessage", payloadForSender);

      if (recipientOnline) {
        io.to(`user:${senderId}`).emit("messagesDelivered", {
          messageIds: [populatedMessage._id],
          deliveredTo: receiverId,
          deliveredAt: now,
        });
      }
    } else {
      emitToConversationAndParticipants(
        conversation,
        "newMessage",
        payloadForRecipients,
      );
    }

    return res.status(200).json({
      success: true,
      newMessage: payloadForSender,
    });
  } catch (err) {
    console.error("sendMessage error:", err);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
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

    if (!isConversationMember(conversation, senderId)) {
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
          {
            createdAt: cursorMessage.createdAt,
            _id: { $lt: cursorMessage._id },
          },
        ];
      }
    }

    const messages = await Message.find(messageQuery)
      .sort({ createdAt: -1, _id: -1 })
      .limit(limitNum)
      .populate("senderId", SENDER_PUBLIC_FIELDS)
      .lean();

    // Reverse to chronological order (oldest to newest)
    messages.reverse();

    const sanitizedMessages = messages.map((m) =>
      sanitizeMessageForViewer(m, senderId),
    );

    const isGroupConv = conversation.type === "GROUP";

    // Automatically mark unread messages as READ for the opening user
    // For GROUP chats, check per-user readMetadata so every member records their own read receipt
    const unreadMessages = sanitizedMessages.filter((m) => {
      if (
        !m.senderId?._id ||
        m.senderId._id.toString() === senderId.toString()
      ) {
        return false;
      }
      if (isGroupConv) {
        return !m.readMetadata?.some(
          (r) => r.userId?.toString() === senderId.toString(),
        );
      }
      return m.status !== "READ";
    });

    if (unreadMessages.length > 0) {
      const now = new Date();
      const unreadIds = unreadMessages.map((m) => m._id);

      await Promise.all([
        Message.updateMany(
          { _id: { $in: unreadIds } },
          { $set: { status: "READ" } },
        ),
        Message.updateMany(
          { _id: { $in: unreadIds }, "readMetadata.userId": { $ne: senderId } },
          { $push: { readMetadata: { userId: senderId, readAt: now } } },
        ),
        Message.updateMany(
          {
            _id: { $in: unreadIds },
            "deliveryMetadata.userId": { $ne: senderId },
          },
          {
            $push: { deliveryMetadata: { userId: senderId, deliveredAt: now } },
          },
        ),
      ]);

      // Keep returned lean message objects consistent with persisted status
      unreadMessages.forEach((m) => {
        m.status = "READ";
      });

      // Notify the senders
      const senders = new Set(
        unreadMessages.map((m) => m.senderId?._id?.toString()).filter(Boolean),
      );
      senders.forEach((sId) => {
        io.to(`user:${sId}`).emit("messagesRead", {
          messageIds: unreadIds,
          conversationId: conversation._id,
          readBy: senderId,
          readAt: now,
        });
      });

      // Sync unread badge clearing across reader's other tabs
      io.to(`user:${senderId}`).emit("conversationRead", {
        conversationId: conversation._id,
        targetId,
        conversationType: conversation.type,
        readBy: senderId,
        readAt: now,
        messageIds: unreadIds,
      });
    }

    return res.status(200).json(sanitizedMessages);
  } catch (err) {
    console.error("getMessage error:", err);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
};

export const addReaction = async (req, res) => {
  try {
    const userId = req.id;
    const messageId = req.params.id;
    const { emoji } = req.body;

    if (!emoji) {
      return res
        .status(400)
        .json({ success: false, message: "Emoji is required" });
    }

    const target = await findMessageForParticipant(
      messageId,
      userId,
      res,
      "You are not authorized to react to this message",
    );
    if (!target) return;
    const { message, conversation } = target;

    const existingIndex = message.reactions.findIndex(
      (r) => r.userId.toString() === userId.toString(),
    );

    if (existingIndex > -1) {
      if (message.reactions[existingIndex].emoji === emoji) {
        message.reactions.splice(existingIndex, 1);
      } else {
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

    emitReactionUpdated(conversation, message);

    return res.status(200).json({
      success: true,
      reactions: message.reactions,
    });
  } catch (err) {
    console.error("addReaction error:", err);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
};

export const removeReaction = async (req, res) => {
  try {
    const userId = req.id;
    const messageId = req.params.id;

    const target = await findMessageForParticipant(
      messageId,
      userId,
      res,
      "You are not authorized to modify reactions on this message",
    );
    if (!target) return;
    const { message, conversation } = target;

    message.reactions = message.reactions.filter(
      (r) => r.userId?.toString() !== userId.toString(),
    );
    await message.save();

    emitReactionUpdated(conversation, message);

    return res.status(200).json({
      success: true,
      reactions: message.reactions,
    });
  } catch (err) {
    console.error("removeReaction error:", err);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
};

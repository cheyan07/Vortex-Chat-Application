import mongoose from "mongoose";
import Conversation from "../models/conversationModel.js";
import Message from "../models/messageModel.js";
import User from "../models/userModel.js";
import { supportsTransactions } from "../config/database.js";
import { sanitizeUserForViewer } from "../utils/sanitizeUser.js";
import {
  isConversationMember,
  resolveExistingDirectConversation,
  getOrCreateDirectConversation,
  updateConversationLastMessage,
  repairConversationLastMessage,
} from "./conversationService.js";
import { consumeSendMessageQuota } from "./rateLimitService.js";

const SENDER_PUBLIC_FIELDS =
  "fullName userName profilePhoto profilePhotoVisibility gender";

export const sanitizeMessageForViewer = (msgDoc, viewerId = null) => {
  if (!msgDoc) return msgDoc;
  const raw =
    typeof msgDoc.toObject === "function" ? msgDoc.toObject() : { ...msgDoc };
  if (raw.senderId && typeof raw.senderId === "object" && raw.senderId._id) {
    raw.senderId = sanitizeUserForViewer(raw.senderId, viewerId);
  }
  return raw;
};

const emitConversationParticipants = (io, participants, event, payload) => {
  if (!io || !Array.isArray(participants)) return;
  let emitter = null;
  for (const pId of participants) {
    const room = `user:${pId.toString()}`;
    emitter = emitter ? emitter.to(room) : io.to(room);
  }
  emitter?.emit(event, payload);
};

const buildServiceError = (statusCode, message, extra = {}) =>
  Object.assign(new Error(message), { statusCode, ...extra });

const resolveTargetContext = async (senderId, targetId) => {
  const existingConv = await Conversation.findById(targetId);
  if (existingConv) {
    if (!isConversationMember(existingConv, senderId)) {
      throw buildServiceError(403, "You are not a member of this conversation");
    }
    let receiverId = null;
    if (existingConv.type === "DIRECT") {
      const other = existingConv.participants.find(
        (p) => p.toString() !== senderId.toString(),
      );
      receiverId = other ? other.toString() : null;
    }
    return {
      mode: "existing_conv",
      conversation: existingConv,
      receiverId,
    };
  }

  if (targetId.toString() === senderId.toString()) {
    throw buildServiceError(400, "Cannot send a direct message to yourself");
  }

  const recipientExists = await User.exists({ _id: targetId });
  if (!recipientExists) {
    throw buildServiceError(404, "Recipient user not found");
  }

  const existingDirect = await resolveExistingDirectConversation(
    senderId,
    targetId,
  );
  return {
    mode: "direct_user",
    conversation: existingDirect,
    receiverId: targetId.toString(),
  };
};

const validateIdempotentMatch = async ({
  existing,
  senderId,
  targetContext,
  cleanMessage,
}) => {
  const existingConv = await Conversation.findOne({
    _id: existing.conversationId,
    participants: senderId,
  });
  if (!existingConv) {
    throw buildServiceError(403, "You are not a member of this conversation");
  }

  const targetConvId = targetContext.conversation?._id?.toString();
  const sameConversation =
    Boolean(targetConvId) &&
    existing.conversationId?.toString() === targetConvId;
  const sameContent = existing.message === cleanMessage;

  if (!sameConversation || !sameContent) {
    throw buildServiceError(
      409,
      "Idempotency key already used with different message content or conversation",
    );
  }

  await repairConversationLastMessage(existing);
  return {
    conversation: existingConv,
    newMessage: sanitizeMessageForViewer(existing, senderId),
  };
};

const persistMessageAndConversationRef = async ({
  conversation,
  senderId,
  receiverId,
  cleanMessage,
  cleanIdempotencyKey,
}) => {
  const isDirect = conversation.type === "DIRECT";
  const recipientIds = isDirect
    ? [receiverId]
    : conversation.participants.filter(
        (p) => p.toString() !== senderId.toString(),
      );

  const payload = {
    conversationId: conversation._id,
    senderId,
    receiverId: isDirect ? receiverId : null,
    recipientIds,
    message: cleanMessage,
    status: "SENT",
    deliveryMetadata: [],
    readMetadata: [],
    reactions: [],
    ...(cleanIdempotencyKey ? { idempotencyKey: cleanIdempotencyKey } : {}),
  };

  if (supportsTransactions()) {
    const session = await mongoose.startSession();
    try {
      let createdDoc = null;
      await session.withTransaction(async () => {
        if (!isDirect) {
          const freshConv = await Conversation.findOne({
            _id: conversation._id,
            participants: senderId,
          })
            .select("participants")
            .session(session);
          if (!freshConv) {
            throw buildServiceError(
              403,
              "You are not a member of this conversation",
            );
          }
          payload.recipientIds = freshConv.participants.filter(
            (p) => p.toString() !== senderId.toString(),
          );
        }
        const docs = await Message.create([payload], { session });
        createdDoc = docs[0];
        await updateConversationLastMessage(
          conversation._id,
          createdDoc,
          session,
        );
      });
      if (createdDoc) return createdDoc;
    } catch (txErr) {
      const notSupported =
        txErr?.code === 20 ||
        String(txErr?.message || "").includes("replica set");
      if (!notSupported) {
        throw txErr;
      }
    } finally {
      await session.endSession();
    }
  }

  if (!isDirect) {
    const preCheck = await Conversation.findOne({
      _id: conversation._id,
      participants: senderId,
    }).select("participants");
    if (!preCheck) {
      throw buildServiceError(403, "You are not a member of this conversation");
    }
    payload.recipientIds = preCheck.participants.filter(
      (p) => p.toString() !== senderId.toString(),
    );
  }

  const createdDoc = await Message.create(payload);
  try {
    await updateConversationLastMessage(conversation._id, createdDoc);
  } catch (updateErr) {
    // Retry once immediately so transient failures recover cleanly
    console.error(
      "Retrying Conversation.lastMessage update:",
      updateErr.message,
    );
    await updateConversationLastMessage(conversation._id, createdDoc);
  }
  return createdDoc;
};

export const sendMessageService = async ({
  io,
  senderId,
  targetId,
  messageText,
  idempotencyKey,
}) => {
  const cleanMessage =
    typeof messageText === "string" ? messageText.trim() : "";
  if (!cleanMessage) {
    throw buildServiceError(400, "Message content cannot be empty");
  }

  const cleanIdempotencyKey =
    typeof idempotencyKey === "string" && idempotencyKey.trim()
      ? idempotencyKey.trim()
      : undefined;

  const targetContext = await resolveTargetContext(senderId, targetId);

  // Check legitimate idempotent retry BEFORE consuming send rate-limit quota
  if (cleanIdempotencyKey) {
    const existing = await Message.findOne({
      senderId,
      idempotencyKey: cleanIdempotencyKey,
    }).populate("senderId", SENDER_PUBLIC_FIELDS);

    if (existing) {
      const matched = await validateIdempotentMatch({
        existing,
        senderId,
        targetContext,
        cleanMessage,
      });
      return {
        isDuplicate: true,
        newMessage: {
          ...matched.newMessage,
          conversationType: matched.conversation.type,
        },
      };
    }
  }

  const quota = consumeSendMessageQuota(senderId);
  if (!quota.allowed) {
    throw buildServiceError(
      429,
      "Message rate limit exceeded, please slow down.",
      {
        code: "RATE_LIMITED",
        rateLimit: quota,
      },
    );
  }

  const conversation =
    targetContext.conversation ||
    (await getOrCreateDirectConversation(senderId, targetContext.receiverId));

  targetContext.conversation = conversation;

  let newMessage;
  try {
    newMessage = await persistMessageAndConversationRef({
      conversation,
      senderId,
      receiverId: targetContext.receiverId,
      cleanMessage,
      cleanIdempotencyKey,
    });
  } catch (err) {
    if (err?.code === 11000 && cleanIdempotencyKey) {
      const existing = await Message.findOne({
        senderId,
        idempotencyKey: cleanIdempotencyKey,
      }).populate("senderId", SENDER_PUBLIC_FIELDS);

      if (existing) {
        const matched = await validateIdempotentMatch({
          existing,
          senderId,
          targetContext,
          cleanMessage,
        });
        return {
          isDuplicate: true,
          newMessage: {
            ...matched.newMessage,
            conversationType: matched.conversation.type,
          },
        };
      }
    }
    throw err;
  }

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

  if (conversation.type === "DIRECT" && targetContext.receiverId) {
    io?.to(`user:${targetContext.receiverId}`).emit(
      "newMessage",
      payloadForRecipients,
    );
    io?.to(`user:${senderId}`).emit("newMessage", payloadForSender);
  } else {
    // Re-read authoritative participants post-write; never fall back to stale pre-write data
    const freshConv = await Conversation.findById(conversation._id).select(
      "participants",
    );
    if (!freshConv) {
      await Message.deleteOne({ _id: newMessage._id }).catch(() => {});
      throw buildServiceError(404, "Conversation no longer exists");
    }

    const senderStr = senderId.toString();
    const isSenderStillMember = freshConv.participants.some(
      (pId) => pId.toString() === senderStr,
    );
    if (!isSenderStillMember) {
      await Message.deleteOne({ _id: newMessage._id }).catch(() => {});
      throw buildServiceError(403, "You are no longer a member of this group");
    }

    const otherParticipants = freshConv.participants.filter(
      (pId) => pId.toString() !== senderStr,
    );
    if (otherParticipants.length > 0) {
      emitConversationParticipants(
        io,
        otherParticipants,
        "newMessage",
        payloadForRecipients,
      );
    }
    io?.to(`user:${senderStr}`).emit("newMessage", payloadForSender);
  }

  return {
    isDuplicate: false,
    newMessage: payloadForSender,
  };
};

export const getMessagesPageService = async ({
  userId,
  targetId,
  cursor,
  afterCursor,
  limit = 50,
}) => {
  const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 50));

  let conversation = await Conversation.findById(targetId);
  if (!conversation) {
    conversation = await resolveExistingDirectConversation(userId, targetId);
  }

  if (!conversation) {
    return {
      conversationId: null,
      messages: [],
      nextCursor: null,
      hasMore: false,
    };
  }

  if (!isConversationMember(conversation, userId)) {
    throw buildServiceError(403, "You are not a member of this conversation");
  }

  const messageQuery = { conversationId: conversation._id };

  if (afterCursor && mongoose.Types.ObjectId.isValid(afterCursor)) {
    const anchor = await Message.findOne({
      _id: afterCursor,
      conversationId: conversation._id,
    });
    if (!anchor) {
      return {
        conversationId: conversation._id,
        messages: [],
        nextCursor: null,
        hasMore: false,
        resetRequired: true,
      };
    }

    messageQuery.$or = [
      { createdAt: { $gt: anchor.createdAt } },
      { createdAt: anchor.createdAt, _id: { $gt: anchor._id } },
    ];

    const rows = await Message.find(messageQuery)
      .sort({ createdAt: 1, _id: 1 })
      .limit(limitNum + 1)
      .populate("senderId", SENDER_PUBLIC_FIELDS)
      .lean();

    const hasMore = rows.length > limitNum;
    const sliced = hasMore ? rows.slice(0, limitNum) : rows;
    const sanitized = sliced.map((m) => sanitizeMessageForViewer(m, userId));
    const nextCursor =
      sanitized.length > 0 ? sanitized[sanitized.length - 1]._id : afterCursor;

    return {
      conversationId: conversation._id,
      messages: sanitized,
      nextCursor,
      hasMore,
    };
  }

  if (cursor && mongoose.Types.ObjectId.isValid(cursor)) {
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

  const rows = await Message.find(messageQuery)
    .sort({ createdAt: -1, _id: -1 })
    .limit(limitNum + 1)
    .populate("senderId", SENDER_PUBLIC_FIELDS)
    .lean();

  const hasMore = rows.length > limitNum;
  const pageDesc = hasMore ? rows.slice(0, limitNum) : rows;
  pageDesc.reverse();

  const sanitizedMessages = pageDesc.map((m) =>
    sanitizeMessageForViewer(m, userId),
  );
  const nextCursor =
    hasMore && sanitizedMessages.length > 0 ? sanitizedMessages[0]._id : null;

  return {
    conversationId: conversation._id,
    messages: sanitizedMessages,
    nextCursor,
    hasMore,
  };
};

export const getPendingDeliveriesService = async ({
  userId,
  cursor = null,
  limit = 50,
} = {}) => {
  const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 50));
  const userOid = new mongoose.Types.ObjectId(userId.toString());
  const convs = await Conversation.find({ participants: userOid })
    .select("_id type")
    .lean();
  const convMap = new Map(convs.map((c) => [c._id.toString(), c]));
  const convIds = convs.map((c) => c._id);
  if (convIds.length === 0) {
    return { messages: [], nextCursor: null, hasMore: false };
  }

  const query = {
    conversationId: { $in: convIds },
    senderId: { $ne: userOid },
    "deliveryMetadata.userId": { $ne: userOid },
    $or: [
      { receiverId: userOid },
      { recipientIds: userOid },
      { receiverId: null, recipientIds: { $size: 0 } },
      { receiverId: null, recipientIds: { $exists: false } },
    ],
  };

  if (cursor && mongoose.Types.ObjectId.isValid(cursor)) {
    const anchor = await Message.findOne({
      _id: cursor,
      conversationId: { $in: convIds },
    })
      .select("_id createdAt")
      .lean();
    if (anchor) {
      query.$and = [
        {
          $or: [
            { createdAt: { $gt: anchor.createdAt } },
            { createdAt: anchor.createdAt, _id: { $gt: anchor._id } },
          ],
        },
      ];
    }
  }

  const rows = await Message.find(query)
    .sort({ createdAt: 1, _id: 1 })
    .limit(limitNum + 1)
    .populate("senderId", SENDER_PUBLIC_FIELDS)
    .lean();

  const hasMore = rows.length > limitNum;
  const sliced = hasMore ? rows.slice(0, limitNum) : rows;
  const sanitizedMessages = sliced.map((m) => {
    const conv = convMap.get(m.conversationId?.toString());
    return {
      ...sanitizeMessageForViewer(m, userId),
      conversationType: conv?.type || (m.receiverId ? "DIRECT" : "GROUP"),
    };
  });
  const nextCursor =
    hasMore && sanitizedMessages.length > 0
      ? sanitizedMessages[sanitizedMessages.length - 1]._id
      : null;

  return {
    messages: sanitizedMessages,
    nextCursor,
    hasMore,
  };
};

export { emitConversationParticipants };

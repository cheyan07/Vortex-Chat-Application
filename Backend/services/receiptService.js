import mongoose from "mongoose";
import Conversation from "../models/conversationModel.js";
import Message from "../models/messageModel.js";

const toIdString = (val) => (val?._id || val)?.toString() || "";

const getExpectedRecipientSet = (msg, conversationParticipants = null) => {
  if (Array.isArray(msg.recipientIds) && msg.recipientIds.length > 0) {
    return new Set(
      msg.recipientIds.map((id) => toIdString(id)).filter(Boolean),
    );
  }
  if (msg.receiverId) {
    return new Set([toIdString(msg.receiverId)]);
  }
  const senderStr = toIdString(msg.senderId);
  if (Array.isArray(conversationParticipants)) {
    return new Set(
      conversationParticipants
        .map((id) => toIdString(id))
        .filter((id) => id && id !== senderStr),
    );
  }
  return new Set();
};

const allRecipientsInMetadata = (expectedSet, metadata = []) => {
  if (expectedSet.size === 0) return false;
  const recorded = new Set(
    metadata.map((entry) => toIdString(entry.userId)).filter(Boolean),
  );
  for (const id of expectedSet) {
    if (!recorded.has(id)) return false;
  }
  return true;
};

const groupMessagesBySenderAndConversation = (records) => {
  const grouped = new Map();
  for (const record of records) {
    const senderId = toIdString(record.msg.senderId);
    const conversationId = toIdString(record.msg.conversationId);
    if (!senderId || !conversationId) continue;
    const key = `${senderId}:${conversationId}`;
    if (!grouped.has(key)) {
      grouped.set(key, { senderId, conversationId, items: [] });
    }
    grouped.get(key).items.push(record);
  }
  return Array.from(grouped.values());
};

const upgradeAggregateStatusMonotonic = async (
  msg,
  conversationParticipants,
) => {
  const expectedSet = getExpectedRecipientSet(msg, conversationParticipants);
  const allRead = allRecipientsInMetadata(expectedSet, msg.readMetadata);
  if (allRead) {
    if (msg.status !== "READ") {
      const upgraded = await Message.findOneAndUpdate(
        { _id: msg._id, status: { $ne: "READ" } },
        { $set: { status: "READ" } },
        { returnDocument: "after" },
      );
      return upgraded?.status || "READ";
    }
    return "READ";
  }

  const allDelivered = allRecipientsInMetadata(
    expectedSet,
    msg.deliveryMetadata,
  );
  if (allDelivered && msg.status === "SENT") {
    const upgraded = await Message.findOneAndUpdate(
      { _id: msg._id, status: "SENT" },
      { $set: { status: "DELIVERED" } },
      { returnDocument: "after" },
    );
    return upgraded?.status || "DELIVERED";
  }

  return msg.status;
};

export const acknowledgeDelivery = async ({ io, userId, messageIds }) => {
  const userIdStr = userId.toString();
  const userOid = new mongoose.Types.ObjectId(userIdStr);
  const validIds = [...new Set(messageIds.slice(0, 100))]
    .filter((id) => mongoose.Types.ObjectId.isValid(id))
    .map((id) => new mongoose.Types.ObjectId(id));

  if (validIds.length === 0) return [];

  const candidateMessages = await Message.find({
    _id: { $in: validIds },
    senderId: { $ne: userOid },
    "deliveryMetadata.userId": { $ne: userOid },
  });

  if (candidateMessages.length === 0) return [];

  const convIds = [
    ...new Set(candidateMessages.map((m) => toIdString(m.conversationId))),
  ];
  const authorizedConvs = await Conversation.find({
    _id: { $in: convIds },
    participants: userOid,
  }).select("_id type participants");

  const convMap = new Map(authorizedConvs.map((c) => [c._id.toString(), c]));

  const now = new Date();
  const updatedRecords = [];

  for (const msg of candidateMessages) {
    const conv = convMap.get(toIdString(msg.conversationId));
    if (!conv) continue;
    if (msg.receiverId && toIdString(msg.receiverId) !== userIdStr) continue;

    // Historical messages snapshot recipientIds; non-recipients joined later do not alter historical receipt targets
    if (Array.isArray(msg.recipientIds) && msg.recipientIds.length > 0) {
      const isIntended = msg.recipientIds.some(
        (id) => toIdString(id) === userIdStr,
      );
      if (!isIntended) continue;
    }

    const updated = await Message.findOneAndUpdate(
      { _id: msg._id, "deliveryMetadata.userId": { $ne: userOid } },
      {
        $push: { deliveryMetadata: { userId: userOid, deliveredAt: now } },
      },
      { returnDocument: "after" },
    );

    if (!updated) continue;

    const finalStatus = await upgradeAggregateStatusMonotonic(
      updated,
      conv.participants,
    );
    updatedRecords.push({
      msg: updated,
      finalStatus,
      convType: conv.type,
    });
  }

  if (updatedRecords.length === 0) return [];

  const grouped = groupMessagesBySenderAndConversation(updatedRecords);
  for (const { senderId, conversationId, items } of grouped) {
    const statuses = {};
    const deliveryMetadataByMessage = {};
    for (const item of items) {
      const idStr = item.msg._id.toString();
      statuses[idStr] = item.finalStatus;
      deliveryMetadataByMessage[idStr] = item.msg.deliveryMetadata;
    }
    io?.to(`user:${senderId}`).emit("messagesDelivered", {
      conversationId,
      messageIds: items.map((item) => item.msg._id),
      deliveredTo: userIdStr,
      deliveredAt: now,
      statuses,
      deliveryMetadataByMessage,
    });
  }

  return updatedRecords;
};

export const acknowledgeRead = async ({
  io,
  userId,
  conversationId = null,
  messageIds = null,
}) => {
  const userIdStr = userId.toString();
  const userOid = new mongoose.Types.ObjectId(userIdStr);

  const query = {
    senderId: { $ne: userOid },
    "readMetadata.userId": { $ne: userOid },
  };

  if (conversationId && mongoose.Types.ObjectId.isValid(conversationId)) {
    const isMember = await Conversation.exists({
      _id: conversationId,
      participants: userOid,
    });
    if (!isMember) return { updatedCount: 0, conversationId: null };
    query.conversationId = new mongoose.Types.ObjectId(conversationId);
  }

  if (Array.isArray(messageIds) && messageIds.length > 0) {
    const validIds = [...new Set(messageIds.slice(0, 100))]
      .filter((id) => mongoose.Types.ObjectId.isValid(id))
      .map((id) => new mongoose.Types.ObjectId(id));
    if (validIds.length === 0) return { updatedCount: 0, conversationId: null };
    query._id = { $in: validIds };
  } else if (!query.conversationId) {
    return { updatedCount: 0, conversationId: null };
  }

  const candidateMessages = await Message.find(query);
  if (candidateMessages.length === 0) {
    return { updatedCount: 0, conversationId };
  }

  const convIds = [
    ...new Set(candidateMessages.map((m) => toIdString(m.conversationId))),
  ];
  const authorizedConvs = await Conversation.find({
    _id: { $in: convIds },
    participants: userOid,
  }).select("_id type participants");

  const convMap = new Map(authorizedConvs.map((c) => [c._id.toString(), c]));

  const now = new Date();
  const implicitDeliveryRecords = [];
  const readRecords = [];

  for (const msg of candidateMessages) {
    const conv = convMap.get(toIdString(msg.conversationId));
    if (!conv) continue;
    if (msg.receiverId && toIdString(msg.receiverId) !== userIdStr) continue;

    if (Array.isArray(msg.recipientIds) && msg.recipientIds.length > 0) {
      const isIntended = msg.recipientIds.some(
        (id) => toIdString(id) === userIdStr,
      );
      if (!isIntended) continue;
    }

    // Read acknowledgement implies delivery acknowledgement if not yet recorded
    const delivUpdated = await Message.findOneAndUpdate(
      { _id: msg._id, "deliveryMetadata.userId": { $ne: userOid } },
      {
        $push: { deliveryMetadata: { userId: userOid, deliveredAt: now } },
      },
      { returnDocument: "after" },
    );

    const readUpdated = await Message.findOneAndUpdate(
      { _id: msg._id, "readMetadata.userId": { $ne: userOid } },
      {
        $push: { readMetadata: { userId: userOid, readAt: now } },
      },
      { returnDocument: "after" },
    );

    const latestDoc = readUpdated || delivUpdated;
    if (!latestDoc) continue;

    const finalStatus = await upgradeAggregateStatusMonotonic(
      latestDoc,
      conv.participants,
    );

    if (delivUpdated) {
      implicitDeliveryRecords.push({
        msg: readUpdated || delivUpdated,
        finalStatus,
        convType: conv.type,
      });
    }

    if (readUpdated) {
      readRecords.push({
        msg: readUpdated,
        finalStatus,
        convType: conv.type,
      });
    }
  }

  // Emit any newly triggered implicit deliveries grouped strictly by (senderId, conversationId)
  if (implicitDeliveryRecords.length > 0) {
    const delivGrouped = groupMessagesBySenderAndConversation(
      implicitDeliveryRecords,
    );
    for (const { senderId, conversationId: cId, items } of delivGrouped) {
      const statuses = {};
      const deliveryMetadataByMessage = {};
      for (const item of items) {
        const idStr = item.msg._id.toString();
        statuses[idStr] = item.finalStatus;
        deliveryMetadataByMessage[idStr] = item.msg.deliveryMetadata;
      }
      io?.to(`user:${senderId}`).emit("messagesDelivered", {
        conversationId: cId,
        messageIds: items.map((item) => item.msg._id),
        deliveredTo: userIdStr,
        deliveredAt: now,
        statuses,
        deliveryMetadataByMessage,
      });
    }
  }

  if (readRecords.length === 0) {
    return { updatedCount: 0, conversationId };
  }

  const readGrouped = groupMessagesBySenderAndConversation(readRecords);
  for (const { senderId, conversationId: cId, items } of readGrouped) {
    const statuses = {};
    const readMetadataByMessage = {};
    const deliveryMetadataByMessage = {};
    for (const item of items) {
      const idStr = item.msg._id.toString();
      statuses[idStr] = item.finalStatus;
      readMetadataByMessage[idStr] = item.msg.readMetadata;
      deliveryMetadataByMessage[idStr] = item.msg.deliveryMetadata;
    }
    io?.to(`user:${senderId}`).emit("messagesRead", {
      conversationId: cId,
      messageIds: items.map((item) => item.msg._id),
      readBy: userIdStr,
      readAt: now,
      statuses,
      readMetadataByMessage,
      deliveryMetadataByMessage,
    });
  }

  // Group multi-tab unread clearing notifications by conversation
  const byConv = new Map();
  for (const rec of readRecords) {
    const cId = toIdString(rec.msg.conversationId);
    if (!byConv.has(cId)) {
      byConv.set(cId, {
        convType: rec.convType,
        partnerId:
          rec.convType === "DIRECT" ? toIdString(rec.msg.senderId) : undefined,
        messageIds: [],
      });
    }
    byConv.get(cId).messageIds.push(rec.msg._id);
  }

  for (const [cId, info] of byConv.entries()) {
    io?.to(`user:${userIdStr}`).emit("conversationRead", {
      conversationId: cId,
      conversationType: info.convType,
      targetId: info.partnerId,
      readBy: userIdStr,
      readAt: now,
      messageIds: info.messageIds,
    });
  }

  return {
    updatedCount: readRecords.length,
    conversationId: conversationId || Array.from(byConv.keys())[0] || null,
  };
};

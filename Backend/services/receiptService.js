import mongoose from "mongoose";
import Conversation from "../models/conversationModel.js";
import Message from "../models/messageModel.js";

const STATUS_RANK = {
  SENT: 1,
  DELIVERED: 2,
  READ: 3,
};

const toIdString = (val) => (val?._id || val)?.toString() || "";

const hasUserEntry = (metadata = [], userIdStr) =>
  Array.isArray(metadata) &&
  metadata.some((entry) => toIdString(entry?.userId) === userIdStr);

const getExpectedRecipientOids = (msg, conversationParticipants = []) => {
  if (Array.isArray(msg.recipientIds) && msg.recipientIds.length > 0) {
    return msg.recipientIds
      .map((id) => toIdString(id))
      .filter(Boolean)
      .map((id) => new mongoose.Types.ObjectId(id));
  }
  if (msg.receiverId) {
    return [new mongoose.Types.ObjectId(toIdString(msg.receiverId))];
  }
  const senderStr = toIdString(msg.senderId);
  return (conversationParticipants || [])
    .map((id) => toIdString(id))
    .filter((id) => id && id !== senderStr)
    .map((id) => new mongoose.Types.ObjectId(id));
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

/**
 * Single atomic aggregation pipeline update that appends non-duplicate metadata
 * and monotonically promotes aggregate status (`SENT -> DELIVERED -> READ`).
 */
const applyAtomicReceiptPipeline = async ({
  msg,
  conv,
  userOid,
  now,
  markRead = false,
}) => {
  const fallbackOids = getExpectedRecipientOids(msg, conv.participants);
  const deliveryUsersExpr = {
    $map: {
      input: { $ifNull: ["$deliveryMetadata", []] },
      as: "d",
      in: "$$d.userId",
    },
  };
  const readUsersExpr = {
    $map: {
      input: { $ifNull: ["$readMetadata", []] },
      as: "r",
      in: "$$r.userId",
    },
  };

  const stage1Set = {
    _expectedRecipients: {
      $cond: [
        { $gt: [{ $size: { $ifNull: ["$recipientIds", []] } }, 0] },
        "$recipientIds",
        fallbackOids,
      ],
    },
    deliveryMetadata: {
      $cond: [
        { $in: [userOid, deliveryUsersExpr] },
        { $ifNull: ["$deliveryMetadata", []] },
        {
          $concatArrays: [
            { $ifNull: ["$deliveryMetadata", []] },
            [{ userId: userOid, deliveredAt: now }],
          ],
        },
      ],
    },
  };

  if (markRead) {
    stage1Set.readMetadata = {
      $cond: [
        { $in: [userOid, readUsersExpr] },
        { $ifNull: ["$readMetadata", []] },
        {
          $concatArrays: [
            { $ifNull: ["$readMetadata", []] },
            [{ userId: userOid, readAt: now }],
          ],
        },
      ],
    };
  }

  const allReadExpr = {
    $and: [
      { $gt: [{ $size: "$_expectedRecipients" }, 0] },
      { $setIsSubset: ["$_expectedRecipients", readUsersExpr] },
    ],
  };

  const allDeliveredExpr = {
    $and: [
      { $gt: [{ $size: "$_expectedRecipients" }, 0] },
      { $setIsSubset: ["$_expectedRecipients", deliveryUsersExpr] },
    ],
  };

  const pipeline = [
    { $set: stage1Set },
    {
      $set: {
        status: {
          $cond: [
            { $or: [{ $eq: ["$status", "READ"] }, allReadExpr] },
            "READ",
            {
              $cond: [
                { $or: [{ $eq: ["$status", "DELIVERED"] }, allDeliveredExpr] },
                "DELIVERED",
                "$status",
              ],
            },
          ],
        },
      },
    },
    { $unset: "_expectedRecipients" },
  ];

  return Message.findOneAndUpdate({ _id: msg._id }, pipeline, {
    returnDocument: "after",
    updatePipeline: true,
  });
};

export const countConversationUnreadForUser = async (
  conversationId,
  userId,
) => {
  const convOid =
    conversationId instanceof mongoose.Types.ObjectId
      ? conversationId
      : new mongoose.Types.ObjectId(conversationId.toString());
  const userOid =
    userId instanceof mongoose.Types.ObjectId
      ? userId
      : new mongoose.Types.ObjectId(userId.toString());

  return Message.countDocuments({
    conversationId: convOid,
    senderId: { $ne: userOid },
    "readMetadata.userId": { $ne: userOid },
    $or: [
      { receiverId: userOid },
      { recipientIds: userOid },
      { receiverId: null, recipientIds: { $size: 0 } },
      { receiverId: null, recipientIds: { $exists: false } },
    ],
  });
};

const isEligibleIntendedRecipient = (msg, conv, userIdStr) => {
  if (!conv) return false;
  if (msg.receiverId && toIdString(msg.receiverId) !== userIdStr) return false;
  if (Array.isArray(msg.recipientIds) && msg.recipientIds.length > 0) {
    return msg.recipientIds.some((id) => toIdString(id) === userIdStr);
  }
  return true;
};

export const acknowledgeDelivery = async ({ io, userId, messageIds }) => {
  const userIdStr = userId.toString();
  const userOid = new mongoose.Types.ObjectId(userIdStr);
  const validIds = [...new Set((messageIds || []).slice(0, 100))]
    .filter((id) => mongoose.Types.ObjectId.isValid(id))
    .map((id) => new mongoose.Types.ObjectId(id));

  if (validIds.length === 0) {
    return {
      updatedCount: 0,
      messageIds: [],
      deliveredAt: null,
      statuses: {},
      deliveryMetadataByMessage: {},
    };
  }

  // Match messages needing delivery metadata OR status repair
  const candidateMessages = await Message.find({
    _id: { $in: validIds },
    senderId: { $ne: userOid },
    $or: [{ "deliveryMetadata.userId": { $ne: userOid } }, { status: "SENT" }],
  });

  if (candidateMessages.length === 0) {
    return {
      updatedCount: 0,
      messageIds: [],
      deliveredAt: null,
      statuses: {},
      deliveryMetadataByMessage: {},
    };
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
  const updatedRecords = [];

  for (const msg of candidateMessages) {
    const conv = convMap.get(toIdString(msg.conversationId));
    if (!isEligibleIntendedRecipient(msg, conv, userIdStr)) continue;

    const hadDelivery = hasUserEntry(msg.deliveryMetadata, userIdStr);
    const updated = await applyAtomicReceiptPipeline({
      msg,
      conv,
      userOid,
      now,
      markRead: false,
    });
    if (!updated) continue;

    const statusPromoted =
      (STATUS_RANK[updated.status] || 0) > (STATUS_RANK[msg.status] || 0);

    if (!hadDelivery || statusPromoted) {
      updatedRecords.push({
        msg: updated,
        finalStatus: updated.status,
        convType: conv.type,
      });
    }
  }

  if (updatedRecords.length === 0) {
    return {
      updatedCount: 0,
      messageIds: [],
      deliveredAt: null,
      statuses: {},
      deliveryMetadataByMessage: {},
    };
  }

  const allStatuses = {};
  const allDeliveryMetadata = {};
  const allMessageIds = [];

  const grouped = groupMessagesBySenderAndConversation(updatedRecords);
  for (const { senderId, conversationId, items } of grouped) {
    const statuses = {};
    const deliveryMetadataByMessage = {};
    for (const item of items) {
      const idStr = item.msg._id.toString();
      statuses[idStr] = item.finalStatus;
      deliveryMetadataByMessage[idStr] = item.msg.deliveryMetadata;
      allStatuses[idStr] = item.finalStatus;
      allDeliveryMetadata[idStr] = item.msg.deliveryMetadata;
      allMessageIds.push(item.msg._id);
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

  return {
    updatedCount: updatedRecords.length,
    messageIds: allMessageIds,
    deliveredAt: now,
    statuses: allStatuses,
    deliveryMetadataByMessage: allDeliveryMetadata,
  };
};

export const acknowledgeRead = async ({
  io,
  userId,
  conversationId = null,
  messageIds = null,
}) => {
  const userIdStr = userId.toString();
  const userOid = new mongoose.Types.ObjectId(userIdStr);

  const validIds = [...new Set((messageIds || []).slice(0, 100))]
    .filter((id) => mongoose.Types.ObjectId.isValid(id))
    .map((id) => new mongoose.Types.ObjectId(id));

  if (validIds.length === 0) {
    return {
      updatedCount: 0,
      conversationId: null,
      messageIds: [],
      readAt: null,
      statuses: {},
      readMetadataByMessage: {},
      deliveryMetadataByMessage: {},
      unreadCount: undefined,
      unreadCounts: {},
    };
  }

  const query = {
    _id: { $in: validIds },
    senderId: { $ne: userOid },
  };

  if (conversationId && mongoose.Types.ObjectId.isValid(conversationId)) {
    const isMember = await Conversation.exists({
      _id: conversationId,
      participants: userOid,
    });
    if (!isMember) {
      return {
        updatedCount: 0,
        conversationId: null,
        messageIds: [],
        readAt: null,
        statuses: {},
        readMetadataByMessage: {},
        deliveryMetadataByMessage: {},
        unreadCount: undefined,
        unreadCounts: {},
      };
    }
    query.conversationId = new mongoose.Types.ObjectId(conversationId);
  }

  const candidateMessages = await Message.find(query);
  if (candidateMessages.length === 0) {
    return {
      updatedCount: 0,
      conversationId,
      messageIds: [],
      readAt: null,
      statuses: {},
      readMetadataByMessage: {},
      deliveryMetadataByMessage: {},
      unreadCount: undefined,
      unreadCounts: {},
    };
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
  const confirmedAuthorizedMessages = [];

  for (const msg of candidateMessages) {
    const conv = convMap.get(toIdString(msg.conversationId));
    if (!isEligibleIntendedRecipient(msg, conv, userIdStr)) continue;

    const hadDelivery = hasUserEntry(msg.deliveryMetadata, userIdStr);
    const hadRead = hasUserEntry(msg.readMetadata, userIdStr);

    if (hadDelivery && hadRead && msg.status === "READ") {
      confirmedAuthorizedMessages.push({ msg, conv });
      continue;
    }

    const updated = await applyAtomicReceiptPipeline({
      msg,
      conv,
      userOid,
      now,
      markRead: true,
    });
    if (!updated) continue;

    confirmedAuthorizedMessages.push({ msg: updated, conv });
    const statusPromoted =
      (STATUS_RANK[updated.status] || 0) > (STATUS_RANK[msg.status] || 0);

    if (!hadDelivery) {
      implicitDeliveryRecords.push({
        msg: updated,
        finalStatus: updated.status,
        convType: conv.type,
      });
    }

    if (!hadRead || statusPromoted) {
      readRecords.push({
        msg: updated,
        finalStatus: updated.status,
        convType: conv.type,
      });
    }
  }

  // Emit newly triggered implicit deliveries grouped strictly by (senderId, conversationId)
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

  // Compute authoritative remaining unread counts per touched conversation
  const touchedConvMeta = new Map();
  for (const { msg, conv } of confirmedAuthorizedMessages) {
    const cId = conv._id.toString();
    if (!touchedConvMeta.has(cId)) {
      const partnerId =
        conv.type === "DIRECT"
          ? toIdString(
              conv.participants.find((p) => toIdString(p) !== userIdStr),
            )
          : undefined;
      touchedConvMeta.set(cId, {
        convType: conv.type,
        partnerId,
      });
    }
  }

  const unreadCounts = {};
  await Promise.all(
    Array.from(touchedConvMeta.keys()).map(async (cId) => {
      unreadCounts[cId] = await countConversationUnreadForUser(cId, userOid);
    }),
  );

  // Emit messagesRead to senders only for newly persisted/promoted reads
  if (readRecords.length > 0) {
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
  }

  // Build confirmed metadata map for reader synchronization (covers both fresh updates & retries)
  const byConvConfirmed = new Map();
  const allStatuses = {};
  const allReadMetadataByMessage = {};
  const allDeliveryMetadataByMessage = {};
  const allMessageIds = [];

  for (const { msg, conv } of confirmedAuthorizedMessages) {
    const cId = conv._id.toString();
    const idStr = msg._id.toString();
    const meta = touchedConvMeta.get(cId);

    if (!byConvConfirmed.has(cId)) {
      byConvConfirmed.set(cId, {
        convType: meta.convType,
        partnerId: meta.partnerId,
        messageIds: [],
        statuses: {},
        readMetadataByMessage: {},
        deliveryMetadataByMessage: {},
        unreadCount: unreadCounts[cId],
      });
    }
    const entry = byConvConfirmed.get(cId);
    entry.messageIds.push(msg._id);
    entry.statuses[idStr] = msg.status;
    entry.readMetadataByMessage[idStr] = msg.readMetadata;
    entry.deliveryMetadataByMessage[idStr] = msg.deliveryMetadata;

    allMessageIds.push(msg._id);
    allStatuses[idStr] = msg.status;
    allReadMetadataByMessage[idStr] = msg.readMetadata;
    allDeliveryMetadataByMessage[idStr] = msg.deliveryMetadata;
  }

  if (readRecords.length > 0) {
    const updatedConvIds = new Set(
      readRecords.map((r) => toIdString(r.msg.conversationId)),
    );
    for (const cId of updatedConvIds) {
      const info = byConvConfirmed.get(cId);
      if (!info) continue;
      io?.to(`user:${userIdStr}`).emit("conversationRead", {
        conversationId: cId,
        conversationType: info.convType,
        targetId: info.partnerId,
        readBy: userIdStr,
        readAt: now,
        messageIds: info.messageIds,
        statuses: info.statuses,
        readMetadataByMessage: info.readMetadataByMessage,
        deliveryMetadataByMessage: info.deliveryMetadataByMessage,
        unreadCount: info.unreadCount,
        unreadCounts: { [cId]: info.unreadCount },
      });
    }
  }

  const primaryConvId =
    conversationId || Array.from(byConvConfirmed.keys())[0] || null;
  return {
    updatedCount: readRecords.length,
    conversationId: primaryConvId,
    messageIds: allMessageIds,
    readAt: now,
    statuses: allStatuses,
    readMetadataByMessage: allReadMetadataByMessage,
    deliveryMetadataByMessage: allDeliveryMetadataByMessage,
    unreadCount: primaryConvId ? unreadCounts[primaryConvId] : undefined,
    unreadCounts,
  };
};

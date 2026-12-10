import { io } from "../socket/socket.js";
import {
  sendMessageService,
  getMessagesPageService,
  getPendingDeliveriesService,
} from "../services/messageService.js";
import {
  acknowledgeDelivery,
  acknowledgeRead,
} from "../services/receiptService.js";
import { setReaction, clearReaction } from "../services/reactionService.js";
import { sendRateLimitResponse } from "../services/rateLimitService.js";

const handleServiceError = (res, err, logLabel) => {
  if (err?.code === "RATE_LIMITED" && err.rateLimit) {
    return sendRateLimitResponse(res, err.message, err.rateLimit);
  }
  if (err?.statusCode && err.statusCode < 500) {
    return res.status(err.statusCode).json({
      success: false,
      message: err.message,
    });
  }
  console.error(`${logLabel} error:`, err);
  return res
    .status(500)
    .json({ success: false, message: "Internal server error" });
};

export const sendMessage = async (req, res) => {
  try {
    const result = await sendMessageService({
      io,
      senderId: req.id,
      targetId: req.params.id,
      messageText: req.body.message,
      idempotencyKey: req.body.idempotencyKey,
    });

    return res.status(200).json({
      success: true,
      newMessage: result.newMessage,
      ...(result.isDuplicate ? { isDuplicate: true } : {}),
    });
  } catch (err) {
    return handleServiceError(res, err, "sendMessage");
  }
};

export const getMessage = async (req, res) => {
  try {
    const { cursor, afterCursor, limit } = req.validatedQuery || req.query;
    const result = await getMessagesPageService({
      userId: req.id,
      targetId: req.params.id,
      cursor,
      afterCursor,
      limit,
    });

    return res.status(200).json({
      success: true,
      ...result,
    });
  } catch (err) {
    return handleServiceError(res, err, "getMessage");
  }
};

export const getPendingDeliveries = async (req, res) => {
  try {
    const { cursor, limit } = req.validatedQuery || req.query;
    const result = await getPendingDeliveriesService({
      userId: req.id,
      cursor,
      limit,
    });
    return res.status(200).json({
      success: true,
      ...result,
    });
  } catch (err) {
    return handleServiceError(res, err, "getPendingDeliveries");
  }
};

export const markMessagesDeliveredHttp = async (req, res) => {
  try {
    const result = await acknowledgeDelivery({
      io,
      userId: req.id,
      messageIds: req.body.messageIds,
    });
    return res.status(200).json({
      success: true,
      updatedCount: result.updatedCount,
      messageIds: result.messageIds,
      deliveredAt: result.deliveredAt,
      statuses: result.statuses,
      deliveryMetadataByMessage: result.deliveryMetadataByMessage,
    });
  } catch (err) {
    return handleServiceError(res, err, "markMessagesDeliveredHttp");
  }
};

export const markMessagesReadHttp = async (req, res) => {
  try {
    const result = await acknowledgeRead({
      io,
      userId: req.id,
      conversationId: req.body.conversationId || null,
      messageIds: req.body.messageIds,
    });
    return res.status(200).json({
      success: true,
      updatedCount: result.updatedCount,
      conversationId: result.conversationId,
      messageIds: result.messageIds || [],
      readAt: result.readAt || null,
      statuses: result.statuses || {},
      readMetadataByMessage: result.readMetadataByMessage || {},
      deliveryMetadataByMessage: result.deliveryMetadataByMessage || {},
      unreadCount: result.unreadCount,
      unreadCounts: result.unreadCounts || {},
    });
  } catch (err) {
    return handleServiceError(res, err, "markMessagesReadHttp");
  }
};

export const addReaction = async (req, res) => {
  try {
    const reactions = await setReaction({
      io,
      messageId: req.params.id,
      userId: req.id,
      emoji: req.body.emoji,
    });
    return res.status(200).json({
      success: true,
      reactions,
    });
  } catch (err) {
    return handleServiceError(res, err, "addReaction");
  }
};

export const removeReaction = async (req, res) => {
  try {
    const reactions = await clearReaction({
      io,
      messageId: req.params.id,
      userId: req.id,
    });
    return res.status(200).json({
      success: true,
      reactions,
    });
  } catch (err) {
    return handleServiceError(res, err, "removeReaction");
  }
};

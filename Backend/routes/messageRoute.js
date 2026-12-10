import express from "express";
import {
  getMessage,
  sendMessage,
  addReaction,
  removeReaction,
  getPendingDeliveries,
  markMessagesDeliveredHttp,
  markMessagesReadHttp,
} from "../controllers/messageController.js";
import isAuthenticated from "../middleware/isAuthenticated.js";
import {
  reactionLimiter,
  messageHistoryLimiter,
  deliveryReceiptLimiter,
  readReceiptLimiter,
} from "../middleware/rateLimiter.js";
import {
  validate,
  sendMessageSchema,
  reactionSchema,
  messageQuerySchema,
  pendingDeliveriesQuerySchema,
  receiptMarkDeliveredSchema,
  receiptMarkReadSchema,
  validateObjectIdParam,
} from "../middleware/validator.js";

const router = express.Router();

router
  .route("/pending/deliveries")
  .get(
    isAuthenticated,
    messageHistoryLimiter,
    validate({ query: pendingDeliveriesQuerySchema }),
    getPendingDeliveries,
  );

router
  .route("/delivered")
  .post(
    isAuthenticated,
    validate({ body: receiptMarkDeliveredSchema }),
    deliveryReceiptLimiter,
    markMessagesDeliveredHttp,
  );

router
  .route("/read")
  .post(
    isAuthenticated,
    validate({ body: receiptMarkReadSchema }),
    readReceiptLimiter,
    markMessagesReadHttp,
  );

router
  .route("/send/:id")
  .post(
    isAuthenticated,
    validateObjectIdParam("id"),
    validate({ body: sendMessageSchema }),
    sendMessage,
  );

router
  .route("/:id")
  .get(
    isAuthenticated,
    messageHistoryLimiter,
    validateObjectIdParam("id"),
    validate({ query: messageQuerySchema }),
    getMessage,
  );

router
  .route("/:id/react")
  .post(
    isAuthenticated,
    reactionLimiter,
    validateObjectIdParam("id"),
    validate({ body: reactionSchema }),
    addReaction,
  )
  .delete(
    isAuthenticated,
    reactionLimiter,
    validateObjectIdParam("id"),
    removeReaction,
  );

export default router;

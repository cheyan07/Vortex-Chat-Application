import express from "express";
import {
  getMessage,
  sendMessage,
  addReaction,
  removeReaction,
} from "../controllers/messageController.js";
import isAuthenticated from "../middleware/isAuthenticated.js";
import {
  validate,
  sendMessageSchema,
  reactionSchema,
  messageQuerySchema,
  validateObjectIdParam,
} from "../middleware/validator.js";

const router = express.Router();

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
    validateObjectIdParam("id"),
    validate({ query: messageQuerySchema }),
    getMessage,
  );

router
  .route("/:id/react")
  .post(
    isAuthenticated,
    validateObjectIdParam("id"),
    validate({ body: reactionSchema }),
    addReaction,
  )
  .delete(isAuthenticated, validateObjectIdParam("id"), removeReaction);

export default router;

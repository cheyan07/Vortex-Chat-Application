import mongoose from "mongoose";
import Conversation from "../models/conversationModel.js";
import Message from "../models/messageModel.js";

const emitReactionBroadcast = (io, conversation, message) => {
  const payload = {
    messageId: message._id,
    conversationId: message.conversationId,
    reactions: message.reactions,
  };
  let emitter = io.to(`conversation:${message.conversationId}`);
  for (const pId of conversation.participants) {
    emitter = emitter.to(`user:${pId.toString()}`);
  }
  emitter.emit("reactionUpdated", payload);
};

const authorizeMessageForReaction = async (
  messageId,
  userId,
  forbiddenMessage,
) => {
  if (!mongoose.Types.ObjectId.isValid(messageId)) {
    const err = new Error("Invalid message identifier");
    err.statusCode = 400;
    throw err;
  }

  const message =
    await Message.findById(messageId).select("_id conversationId");
  if (!message) {
    const err = new Error("Message not found");
    err.statusCode = 404;
    throw err;
  }

  const conversation = await Conversation.findOne({
    _id: message.conversationId,
    participants: userId,
  }).select("_id participants");

  if (!conversation) {
    const err = new Error(forbiddenMessage);
    err.statusCode = 403;
    throw err;
  }

  return { message, conversation };
};

/**
 * Atomically sets or updates the caller's single reaction on a message.
 * Idempotent when retried with the same emoji and safe against concurrent updates from other users.
 */
export const setReaction = async ({ io, messageId, userId, emoji }) => {
  const cleanEmoji = typeof emoji === "string" ? emoji.trim() : "";
  if (!cleanEmoji || cleanEmoji.length > 16) {
    const err = new Error("Valid emoji is required");
    err.statusCode = 400;
    throw err;
  }

  const { conversation } = await authorizeMessageForReaction(
    messageId,
    userId,
    "You are not authorized to react to this message",
  );

  const userOid = new mongoose.Types.ObjectId(userId.toString());
  const now = new Date();

  let updated = await Message.findOneAndUpdate(
    { _id: messageId, "reactions.userId": userOid },
    {
      $set: {
        "reactions.$.emoji": cleanEmoji,
        "reactions.$.createdAt": now,
      },
    },
    { returnDocument: "after" },
  );

  if (!updated) {
    updated = await Message.findOneAndUpdate(
      { _id: messageId, "reactions.userId": { $ne: userOid } },
      {
        $push: {
          reactions: { userId: userOid, emoji: cleanEmoji, createdAt: now },
        },
      },
      { returnDocument: "after" },
    );

    // Handle rare race where another tab of the same user inserted a reaction first
    if (!updated) {
      updated = await Message.findOneAndUpdate(
        { _id: messageId, "reactions.userId": userOid },
        {
          $set: {
            "reactions.$.emoji": cleanEmoji,
            "reactions.$.createdAt": now,
          },
        },
        { returnDocument: "after" },
      );
    }
  }

  if (!updated) {
    const err = new Error("Message not found");
    err.statusCode = 404;
    throw err;
  }

  // Re-fetch current conversation participants post-persistence to avoid emitting to concurrently removed users
  const freshConv =
    (await Conversation.findById(conversation._id).select("participants")) ||
    conversation;
  emitReactionBroadcast(io, freshConv, updated);

  return updated.reactions;
};

/**
 * Atomically removes the caller's reaction from a message (idempotent on repeated retries).
 */
export const clearReaction = async ({ io, messageId, userId }) => {
  const { conversation } = await authorizeMessageForReaction(
    messageId,
    userId,
    "You are not authorized to modify reactions on this message",
  );

  const userOid = new mongoose.Types.ObjectId(userId.toString());
  const updated = await Message.findByIdAndUpdate(
    messageId,
    { $pull: { reactions: { userId: userOid } } },
    { returnDocument: "after" },
  );

  if (!updated) {
    const err = new Error("Message not found");
    err.statusCode = 404;
    throw err;
  }

  const freshConv =
    (await Conversation.findById(conversation._id).select("participants")) ||
    conversation;
  emitReactionBroadcast(io, freshConv, updated);

  return updated.reactions;
};

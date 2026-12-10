import mongoose from "mongoose";
import { env } from "../config/env.js";
import User from "../models/userModel.js";
import Conversation from "../models/conversationModel.js";
import Message from "../models/messageModel.js";

/**
 * Idempotent, concurrency-safe schema migration.
 * - Backfills missing user visibility/publicId fields
 * - Ensures conversations have type, directKey, participantsMeta
 * - Removes legacy unbounded `Conversation.messages` array via native collection ops
 * - Backfills missing `Conversation.lastMessage` atomically without overwriting newer concurrent writes
 * - Backfills missing message receipt/reaction defaults
 */
export async function runMigration({
  uri = env.MONGO_URI,
  disconnectOnFinish = false,
  exitOnFinish = false,
} = {}) {
  let didConnectHere = false;
  let exitCode = 0;

  try {
    if (mongoose.connection.readyState !== 1) {
      console.log("Connecting to database for schema migration...");
      await mongoose.connect(uri);
      didConnectHere = true;
      console.log("Connected to MongoDB successfully.");
    }

    // 1. Migrate Users
    console.log("Migrating users...");
    const users = await User.find({
      $or: [
        { profilePhotoVisibility: { $exists: false } },
        { profileVisibility: { $exists: false } },
        { profilePhotoPublicId: { $exists: false } },
        { tokenVersion: { $exists: false } },
        { profilePhoto: { $regex: /tinyurl\.com/ } },
      ],
    });

    let usersUpdated = 0;
    for (const user of users) {
      let modified = false;
      if (!user.profilePhotoVisibility) {
        user.profilePhotoVisibility = "PRIVATE";
        modified = true;
      }
      if (!user.profileVisibility) {
        user.profileVisibility = "PUBLIC";
        modified = true;
      }
      if (user.profilePhotoPublicId === undefined) {
        user.profilePhotoPublicId = "";
        modified = true;
      }
      if (user.tokenVersion === undefined) {
        user.tokenVersion = 0;
        modified = true;
      }
      if (
        typeof user.profilePhoto === "string" &&
        user.profilePhoto.includes("tinyurl.com")
      ) {
        user.profilePhoto =
          String(user.gender || "").toLowerCase() === "female"
            ? "/default_female.jpg"
            : "/default_male.jpg";
        modified = true;
      }
      if (modified) {
        await user.save();
        usersUpdated++;
      }
    }
    console.log(`✅ Users migration complete. Updated ${usersUpdated} users.`);

    // 2. Migrate Conversations metadata
    console.log("Migrating conversations...");
    const conversations = await Conversation.find({});
    let conversationsUpdated = 0;

    for (const conv of conversations) {
      let modified = false;

      if (!conv.type) {
        conv.type = "DIRECT";
        modified = true;
      }

      if (
        conv.type === "DIRECT" &&
        conv.participants.length === 2 &&
        !conv.directKey
      ) {
        conv.directKey = Conversation.getDirectKey(
          conv.participants[0],
          conv.participants[1],
        );
        modified = true;
      }

      if (!conv.participantsMeta || conv.participantsMeta.length === 0) {
        conv.participantsMeta = conv.participants.map((p) => ({
          user: p,
          role: "GROUP_MEMBER",
          joinedAt: conv.createdAt || new Date(),
          lastReadAt: new Date(),
        }));
        modified = true;
      }

      if (modified) {
        try {
          await conv.save();
          conversationsUpdated++;
        } catch (saveErr) {
          console.warn(
            `Warning updating conversation ${conv._id}:`,
            saveErr.message,
          );
        }
      }
    }

    // 2b. Remove Unbounded messages array from Conversations using native collection
    // (bypasses Mongoose strictQuery stripping) and safely backfill missing lastMessage
    console.log(
      "Safely migrating Conversation documents to remove unbounded messages array...",
    );
    const convCollection = mongoose.connection.collection("conversations");
    const legacyConvs = await convCollection
      .find({
        $or: [
          { messages: { $exists: true } },
          { lastMessage: { $exists: false } },
          { lastMessage: null },
          { lastMessageCreatedAt: { $exists: false } },
          { lastMessageCreatedAt: null },
        ],
      })
      .toArray();

    let unboundedRemovedCount = 0;
    let lastMessageBackfilledCount = 0;

    for (const conv of legacyConvs) {
      if (Object.prototype.hasOwnProperty.call(conv, "messages")) {
        await convCollection.updateOne(
          { _id: conv._id },
          { $unset: { messages: "" } },
        );
        unboundedRemovedCount++;
      }

      // Only backfill lastMessage when missing/null, and guard atomically so a
      // newer concurrent sendMessage write is never overwritten.
      if (!conv.lastMessage) {
        const latestMessage = await Message.findOne({
          conversationId: conv._id,
        })
          .sort({ createdAt: -1, _id: -1 })
          .select("_id createdAt")
          .lean();

        if (latestMessage) {
          const backfillRes = await convCollection.updateOne(
            {
              _id: conv._id,
              $or: [{ lastMessage: { $exists: false } }, { lastMessage: null }],
            },
            {
              $set: {
                lastMessage: latestMessage._id,
                lastMessageCreatedAt: latestMessage.createdAt || new Date(),
              },
            },
          );
          if (backfillRes.modifiedCount > 0) {
            lastMessageBackfilledCount++;
          }
        }
      } else if (!conv.lastMessageCreatedAt) {
        const refMsg = await Message.findById(conv.lastMessage)
          .select("createdAt")
          .lean();
        if (refMsg?.createdAt) {
          await convCollection.updateOne(
            {
              _id: conv._id,
              lastMessage: conv.lastMessage,
              $or: [
                { lastMessageCreatedAt: { $exists: false } },
                { lastMessageCreatedAt: null },
              ],
            },
            { $set: { lastMessageCreatedAt: refMsg.createdAt } },
          );
        }
      }
    }
    console.log(
      `✅ Unbounded messages array removed from ${unboundedRemovedCount} conversations; backfilled lastMessage on ${lastMessageBackfilledCount} conversations (updated ${conversationsUpdated} metadata docs).`,
    );

    // 3. Migrate Messages
    console.log("Migrating messages...");
    const convParticipantMap = new Map();
    const allConvsForRecipients = await Conversation.find({})
      .select("_id participants")
      .lean();
    for (const c of allConvsForRecipients) {
      convParticipantMap.set(
        c._id.toString(),
        (c.participants || []).map((p) => p.toString()),
      );
    }

    const messages = await Message.find({
      $or: [
        { status: { $exists: false } },
        { reactions: { $exists: false } },
        { deliveryMetadata: { $exists: false } },
        { readMetadata: { $exists: false } },
        { recipientIds: { $exists: false } },
        { recipientIds: { $size: 0 } },
      ],
    });

    let messagesUpdated = 0;
    for (const msg of messages) {
      let modified = false;
      if (!msg.status) {
        msg.status = "SENT";
        modified = true;
      }
      if (!msg.reactions) {
        msg.reactions = [];
        modified = true;
      }
      if (!msg.deliveryMetadata) {
        msg.deliveryMetadata = [];
        modified = true;
      }
      if (!msg.readMetadata) {
        msg.readMetadata = [];
        modified = true;
      }
      if (!msg.recipientIds || msg.recipientIds.length === 0) {
        if (msg.receiverId) {
          msg.recipientIds = [msg.receiverId];
        } else {
          const senderStr = msg.senderId?.toString();
          const participants =
            convParticipantMap.get(msg.conversationId?.toString()) || [];
          msg.recipientIds = participants.filter((id) => id !== senderStr);
        }
        modified = true;
      }
      if (modified) {
        await msg.save();
        messagesUpdated++;
      }
    }
    console.log(
      `✅ Messages migration complete. Updated ${messagesUpdated} messages.`,
    );
    console.log("🎉 All migrations completed successfully!");

    return {
      usersUpdated,
      conversationsUpdated,
      unboundedRemovedCount,
      lastMessageBackfilledCount,
      messagesUpdated,
    };
  } catch (error) {
    exitCode = 1;
    console.error("Migration failed:", error);
    throw error;
  } finally {
    if (disconnectOnFinish && didConnectHere) {
      await mongoose.disconnect();
    }
    if (exitOnFinish) {
      process.exit(exitCode);
    }
  }
}

if (process.argv[1] && process.argv[1].endsWith("migrateSchemas.js")) {
  runMigration({ disconnectOnFinish: true, exitOnFinish: true }).catch(() => {
    process.exit(1);
  });
}

export default runMigration;

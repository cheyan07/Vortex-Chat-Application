import mongoose from "mongoose";
import dotenv from "dotenv";
import User from "../models/userModel.js";
import Conversation from "../models/conversationModel.js";
import Message from "../models/messageModel.js";

dotenv.config({});

const MONGO_URI = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/vortex";

async function runMigration() {
  try {
    console.log("Connecting to database for schema migration...");
    await mongoose.connect(MONGO_URI);
    console.log("Connected to MongoDB successfully.");

    // 1. Migrate Users
    console.log("Migrating users...");
    const users = await User.find({
      $or: [
        { profilePhotoVisibility: { $exists: false } },
        { profilePhotoPublicId: { $exists: false } },
      ],
    });

    let usersUpdated = 0;
    for (const user of users) {
      let modified = false;
      if (!user.profilePhotoVisibility) {
        user.profilePhotoVisibility = "PRIVATE";
        modified = true;
      }
      if (user.profilePhotoPublicId === undefined) {
        user.profilePhotoPublicId = "";
        modified = true;
      }
      if (modified) {
        await user.save();
        usersUpdated++;
      }
    }
    console.log(`✅ Users migration complete. Updated ${usersUpdated} users.`);

    // 2. Migrate Conversations
    console.log("Migrating conversations...");
    const conversations = await Conversation.find({});
    let conversationsUpdated = 0;

    for (const conv of conversations) {
      let modified = false;

      if (!conv.type) {
        conv.type = "DIRECT";
        modified = true;
      }

      if (conv.type === "DIRECT" && conv.participants.length === 2 && !conv.directKey) {
        conv.directKey = Conversation.getDirectKey(
          conv.participants[0],
          conv.participants[1]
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
          console.warn(`Warning updating conversation ${conv._id}:`, saveErr.message);
        }
      }
    }
    console.log(`✅ Conversations migration complete. Updated ${conversationsUpdated} conversations.`);

    // 3. Migrate Messages
    console.log("Migrating messages...");
    const messages = await Message.find({
      $or: [
        { status: { $exists: false } },
        { reactions: { $exists: false } },
        { deliveryMetadata: { $exists: false } },
        { readMetadata: { $exists: false } },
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
      if (modified) {
        await msg.save();
        messagesUpdated++;
      }
    }
    console.log(`✅ Messages migration complete. Updated ${messagesUpdated} messages.`);

    console.log("🎉 All migrations completed successfully!");
  } catch (error) {
    console.error("Migration failed:", error);
  } finally {
    await mongoose.disconnect();
    process.exit(0);
  }
}

if (process.argv[1] && process.argv[1].endsWith("migrateSchemas.js")) {
  runMigration();
}

export default runMigration;


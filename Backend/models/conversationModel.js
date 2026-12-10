import mongoose from "mongoose";

const participantMetaSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    role: {
      type: String,
      enum: ["GROUP_ADMIN", "GROUP_MEMBER"],
      default: "GROUP_MEMBER",
    },
    joinedAt: {
      type: Date,
      default: Date.now,
    },
    lastReadAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false },
);

const conversationSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ["DIRECT", "GROUP"],
      default: "DIRECT",
      index: true,
    },
    // Unique key for direct conversations between two users: sorted(id1, id2).join("_")
    directKey: {
      type: String,
      unique: true,
      sparse: true,
    },
    participants: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
    ],
    participantsMeta: [participantMetaSchema],
    groupName: {
      type: String,
      trim: true,
      default: "",
    },
    groupDescription: {
      type: String,
      trim: true,
      default: "",
    },
    groupPhoto: {
      type: String,
      default: "",
    },
    groupPhotoPublicId: {
      type: String,
      default: "",
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
    lastMessage: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Message",
    },
    lastMessageCreatedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true },
);

// Helper static to construct deterministic directKey
conversationSchema.statics.getDirectKey = function (userId1, userId2) {
  const ids = [userId1.toString(), userId2.toString()].sort();
  return `${ids[0]}_${ids[1]}`;
};

conversationSchema.index({ participants: 1 });
conversationSchema.index({ participants: 1, type: 1, updatedAt: -1 });
conversationSchema.index({ updatedAt: -1 });

const Conversation =
  mongoose.models.Conversation ||
  mongoose.model("Conversation", conversationSchema);

export default Conversation;

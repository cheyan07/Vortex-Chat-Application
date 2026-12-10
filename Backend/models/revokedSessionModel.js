import mongoose from "mongoose";

const revokedSessionSchema = new mongoose.Schema({
  sid: {
    type: String,
    required: true,
    unique: true,
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    default: null,
  },
  expiresAt: {
    type: Date,
    required: true,
  },
});

revokedSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const RevokedSession =
  mongoose.models.RevokedSession ||
  mongoose.model("RevokedSession", revokedSessionSchema);

export default RevokedSession;

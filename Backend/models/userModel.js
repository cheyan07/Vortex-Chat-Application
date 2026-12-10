import mongoose from "mongoose";
import { sanitizeUserForViewer } from "../utils/sanitizeUser.js";

const userSchema = new mongoose.Schema(
  {
    fullName: {
      type: String,
      required: true,
      trim: true,
    },
    userName: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
    },
    password: {
      type: String,
      required: true,
    },
    profilePhoto: {
      type: String,
      default: "",
    },
    profilePhotoPublicId: {
      type: String,
      default: "",
    },
    profilePhotoVisibility: {
      type: String,
      enum: ["PRIVATE", "PUBLIC"],
      default: "PUBLIC",
    },
    profileVisibility: {
      type: String,
      enum: ["PRIVATE", "PUBLIC"],
      default: "PUBLIC",
    },
    gender: {
      type: String,
      enum: ["male", "female", "other"],
      required: true,
    },
    tokenVersion: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true },
);

// Helper method to sanitize user profile when returned to other users
userSchema.methods.toSafeProfile = function (requestingUserId) {
  return sanitizeUserForViewer(this, requestingUserId);
};

userSchema.index({ profileVisibility: 1 });

const User = mongoose.models.User || mongoose.model("User", userSchema);
export default User;

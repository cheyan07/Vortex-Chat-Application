import mongoose from "mongoose";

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
      index: true,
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
      default: "PRIVATE",
    },
    gender: {
      type: String,
      enum: ["male", "female", "other"],
      required: true,
    },
    wallpaper: {
      type: String,
      default: "",
    },
    wallpaperPublicId: {
      type: String,
      default: "",
    },
    theme: {
      type: String,
      default: "default",
    },
  },
  { timestamps: true }
);

// Helper method to sanitize user profile when returned to other users
userSchema.methods.toSafeProfile = function (requestingUserId) {
  const isOwner = requestingUserId && this._id.toString() === requestingUserId.toString();
  const showPhoto = isOwner || this.profilePhotoVisibility === "PUBLIC";

  const defaultPhoto =
    this.gender === "female"
      ? "https://tinyurl.com/mr473d5w"
      : "https://tinyurl.com/3xcr7zdf";

  return {
    _id: this._id,
    fullName: this.fullName,
    userName: this.userName,
    gender: this.gender,
    profilePhoto: showPhoto && this.profilePhoto ? this.profilePhoto : defaultPhoto,
    profilePhotoVisibility: this.profilePhotoVisibility,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  };
};

const User = mongoose.models.User || mongoose.model("User", userSchema);
export default User;

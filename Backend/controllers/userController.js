import User from "../models/userModel.js";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { uploadToCloudinary, deleteFromCloudinary } from "../config/cloudinary.js";

export const register = async (req, res) => {
  try {
    const { fullName, userName, password, confirmPassword, gender } = req.body;

    if (!fullName || !userName || !password || !gender) {
      return res.status(400).json({
        success: false,
        message: "All fields are mandatory!",
      });
    }

    if (confirmPassword && password !== confirmPassword) {
      return res.status(400).json({
        success: false,
        message: "Password and Confirm Password do not match!",
      });
    }

    const normalizedUserName = userName.trim().toLowerCase();
    const existingUser = await User.findOne({ userName: normalizedUserName });
    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: "Username already exists, try different username!",
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const maleProfilePhoto = `https://tinyurl.com/3xcr7zdf`;
    const femaleProfilePhoto = `https://tinyurl.com/mr473d5w`;
    const defaultPhoto = gender === "female" ? femaleProfilePhoto : maleProfilePhoto;

    const newUser = await User.create({
      fullName: fullName.trim(),
      userName: normalizedUserName,
      password: hashedPassword,
      profilePhoto: defaultPhoto,
      profilePhotoVisibility: "PRIVATE",
      gender,
    });

    return res.status(201).json({
      success: true,
      message: "Account created successfully!",
      userId: newUser._id,
    });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(400).json({
        success: false,
        message: "Username already exists, try different username!",
      });
    }
    console.error("Register error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const login = async (req, res) => {
  try {
    const { userName, password } = req.body;

    if (!userName || !password) {
      return res.status(400).json({
        success: false,
        message: "All fields are mandatory!",
      });
    }

    const normalizedUserName = userName.trim().toLowerCase();
    const user = await User.findOne({ userName: normalizedUserName });
    if (!user) {
      return res.status(400).json({
        success: false,
        message: "Incorrect username or password",
      });
    }

    const isPasswordMatch = await bcrypt.compare(password, user.password);
    if (!isPasswordMatch) {
      return res.status(400).json({
        success: false,
        message: "Incorrect username or password",
      });
    }

    const token = jwt.sign({ userId: user._id }, env.JWT_SECRET_KEY, {
      expiresIn: "1d",
    });

    return res
      .status(200)
      .cookie("token", token, {
        maxAge: 24 * 60 * 60 * 1000,
        httpOnly: true,
        sameSite: env.isProduction ? "none" : "lax",
        secure: env.isProduction,
      })
      .json({
        success: true,
        token,
        _id: user._id,
        userName: user.userName,
        fullName: user.fullName,
        gender: user.gender,
        profilePhoto: user.profilePhoto,
        profilePhotoVisibility: user.profilePhotoVisibility,
        wallpaper: user.wallpaper || "",
        theme: user.theme || "default",
      });
  } catch (error) {
    console.error("Login error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const logout = (req, res) => {
  try {
    return res
      .status(200)
      .cookie("token", "", {
        maxAge: 0,
        httpOnly: true,
        sameSite: env.isProduction ? "none" : "lax",
        secure: env.isProduction,
      })
      .json({
        success: true,
        message: "User logged out successfully!",
      });
  } catch (error) {
    console.error("Logout error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

const PUBLIC_USER_PROJECTION =
  "_id fullName userName gender profilePhoto profilePhotoVisibility createdAt updatedAt";

const sanitizeUserForOtherViewer = (u) => {
  const showPhoto = u.profilePhotoVisibility === "PUBLIC";
  const defaultPhoto =
    u.gender === "female"
      ? "https://tinyurl.com/mr473d5w"
      : "https://tinyurl.com/3xcr7zdf";
  return {
    ...u,
    profilePhoto: showPhoto && u.profilePhoto ? u.profilePhoto : defaultPhoto,
  };
};

export const getOtherUsers = async (req, res) => {
  try {
    const loggedInUserId = req.id;
    const { page, limit, search } = req.validatedQuery || req.query;

    const query = { _id: { $ne: loggedInUserId } };

    if (search && search.trim()) {
      const escapedSearch = search
        .trim()
        .replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const searchRegex = new RegExp(escapedSearch, "i");
      query.$or = [{ fullName: searchRegex }, { userName: searchRegex }];
    }

    if (page || limit) {
      const pageNum = Math.max(1, parseInt(page, 10) || 1);
      const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
      const skip = (pageNum - 1) * limitNum;

      const users = await User.find(query)
        .select(PUBLIC_USER_PROJECTION)
        .skip(skip)
        .limit(limitNum)
        .lean();

      return res.status(200).json(users.map(sanitizeUserForOtherViewer));
    }

    const otherUsers = await User.find(query)
      .select(PUBLIC_USER_PROJECTION)
      .lean();

    return res.status(200).json(otherUsers.map(sanitizeUserForOtherViewer));
  } catch (error) {
    console.error("getOtherUsers error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const getProfile = async (req, res) => {
  try {
    const loggedInUserId = req.id;
    const currentUser = await User.findById(loggedInUserId).select(
      "-password -profilePhotoPublicId -wallpaperPublicId"
    );

    if (!currentUser) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    return res.status(200).json(currentUser);
  } catch (error) {
    console.error("getProfile error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const updatePhotoVisibility = async (req, res) => {
  try {
    const loggedInUserId = req.id;
    const { visibility } = req.body;

    if (!["PRIVATE", "PUBLIC"].includes(visibility)) {
      return res.status(400).json({
        success: false,
        message: "Visibility must be either 'PRIVATE' or 'PUBLIC'",
      });
    }

    const user = await User.findByIdAndUpdate(
      loggedInUserId,
      { profilePhotoVisibility: visibility },
      { returnDocument: "after" }
    ).select("-password -profilePhotoPublicId -wallpaperPublicId");

    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    return res.status(200).json({
      success: true,
      message: `Profile photo visibility updated to ${visibility}`,
      user,
    });
  } catch (error) {
    console.error("updatePhotoVisibility error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const uploadProfilePhoto = async (req, res) => {
  try {
    const loggedInUserId = req.id;

    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "Please upload an image file (JPEG, PNG, WEBP, or GIF)",
      });
    }

    const user = await User.findById(loggedInUserId);
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    const previousPublicId = user.profilePhotoPublicId;
    const uploadResult = await uploadToCloudinary(req.file.buffer, "vortex/avatars");

    user.profilePhoto = uploadResult.secure_url;
    user.profilePhotoPublicId = uploadResult.public_id;
    await user.save();

    if (previousPublicId && previousPublicId !== uploadResult.public_id) {
      await deleteFromCloudinary(previousPublicId);
    }

    return res.status(200).json({
      success: true,
      message: "Profile photo uploaded successfully",
      profilePhoto: user.profilePhoto,
      profilePhotoVisibility: user.profilePhotoVisibility,
      user: {
        _id: user._id,
        userName: user.userName,
        fullName: user.fullName,
        profilePhoto: user.profilePhoto,
        profilePhotoVisibility: user.profilePhotoVisibility,
      },
    });
  } catch (error) {
    console.error("uploadProfilePhoto error:", error);
    const statusCode =
      error.statusCode ||
      (error.http_code >= 400 && error.http_code < 500 ? error.http_code : 500);
    return res.status(statusCode).json({
      success: false,
      message: error.message || "Failed to upload profile photo",
    });
  }
};

export const deleteProfilePhoto = async (req, res) => {
  try {
    const loggedInUserId = req.id;
    const user = await User.findById(loggedInUserId);

    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    if (user.profilePhotoPublicId) {
      await deleteFromCloudinary(user.profilePhotoPublicId);
      user.profilePhotoPublicId = "";
    }

    const malePhoto = `https://tinyurl.com/3xcr7zdf`;
    const femalePhoto = `https://tinyurl.com/mr473d5w`;
    user.profilePhoto = user.gender === "female" ? femalePhoto : malePhoto;
    await user.save();

    return res.status(200).json({
      success: true,
      message: "Profile photo reset to default avatar",
      profilePhoto: user.profilePhoto,
      profilePhotoVisibility: user.profilePhotoVisibility,
      user: {
        _id: user._id,
        userName: user.userName,
        fullName: user.fullName,
        profilePhoto: user.profilePhoto,
        profilePhotoVisibility: user.profilePhotoVisibility,
      },
    });
  } catch (error) {
    console.error("deleteProfilePhoto error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const uploadWallpaper = async (req, res) => {
  try {
    const loggedInUserId = req.id;
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "Please select an image file to upload as wallpaper",
      });
    }

    const user = await User.findById(loggedInUserId);
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    const previousPublicId = user.wallpaperPublicId;
    const uploadResult = await uploadToCloudinary(req.file.buffer, "vortex/wallpapers");

    user.wallpaper = uploadResult.secure_url;
    user.wallpaperPublicId = uploadResult.public_id;
    await user.save();

    if (previousPublicId && previousPublicId !== uploadResult.public_id) {
      await deleteFromCloudinary(previousPublicId);
    }

    return res.status(200).json({
      success: true,
      message: "Custom wallpaper uploaded successfully!",
      wallpaper: user.wallpaper,
    });
  } catch (error) {
    console.error("uploadWallpaper error:", error);
    const statusCode =
      error.statusCode ||
      (error.http_code >= 400 && error.http_code < 500 ? error.http_code : 500);
    return res.status(statusCode).json({
      success: false,
      message: error.message || "Failed to upload wallpaper",
    });
  }
};

export const deleteWallpaper = async (req, res) => {
  try {
    const loggedInUserId = req.id;
    const user = await User.findById(loggedInUserId);
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    if (user.wallpaperPublicId) {
      await deleteFromCloudinary(user.wallpaperPublicId);
      user.wallpaperPublicId = "";
    }

    user.wallpaper = "";
    await user.save();

    return res.status(200).json({
      success: true,
      message: "Wallpaper reset to default anime wallpaper",
      wallpaper: "",
    });
  } catch (error) {
    console.error("deleteWallpaper error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const updateTheme = async (req, res) => {
  try {
    const loggedInUserId = req.id;
    const { theme } = req.body || {};

    const allowedThemes = ["default", "cyberpunk", "ocean", "emerald", "sunset", "light"];
    if (!allowedThemes.includes(theme)) {
      return res.status(400).json({
        success: false,
        message: `Invalid theme. Choose from: ${allowedThemes.join(", ")}`,
      });
    }

    const user = await User.findByIdAndUpdate(
      loggedInUserId,
      { theme },
      { returnDocument: "after" }
    ).select("-password -profilePhotoPublicId -wallpaperPublicId");

    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    return res.status(200).json({
      success: true,
      message: `Theme updated to ${theme}`,
      theme: user.theme,
    });
  } catch (error) {
    console.error("updateTheme error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

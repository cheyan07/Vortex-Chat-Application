import User from "../models/userModel.js";
import Conversation from "../models/conversationModel.js";
import Message from "../models/messageModel.js";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import { env, getCookieOptions, getClearCookieOptions } from "../config/env.js";
import {
  uploadToCloudinary,
  deleteFromCloudinary,
} from "../config/cloudinary.js";
import {
  generateCsrfToken,
  verifyCsrfTokenSignature,
} from "../middleware/csrf.js";
import {
  getDefaultPhotoForGender,
  sanitizeUserForViewer,
} from "../utils/sanitizeUser.js";
import {
  extractAuthToken,
  signSessionToken,
  revokeSessionFromToken,
} from "../services/sessionService.js";
import {
  getClientIp,
  reserveLoginAttemptQuota,
  sendRateLimitResponse,
} from "../services/rateLimitService.js";
import { disconnectSessionSockets } from "../socket/socket.js";

// Valid 10-round bcrypt hash used when username is not found to equalize login response timing
const DUMMY_BCRYPT_HASH = bcrypt.hashSync("vortex-timing-equalization", 10);

const PUBLIC_USER_PROJECTION =
  "_id fullName userName gender profilePhoto profilePhotoVisibility profileVisibility createdAt updatedAt";

const sanitizeUserForOtherViewer = (u) => sanitizeUserForViewer(u, null);

const formatAvatarResponse = (user, message) => ({
  success: true,
  message,
  profilePhoto: user.profilePhoto,
  profilePhotoVisibility: user.profilePhotoVisibility,
  profileVisibility: user.profileVisibility,
  user: {
    _id: user._id,
    userName: user.userName,
    fullName: user.fullName,
    profilePhoto: user.profilePhoto,
    profilePhotoVisibility: user.profilePhotoVisibility,
    profileVisibility: user.profileVisibility,
  },
});

export const register = async (req, res) => {
  try {
    const { fullName, userName, password, confirmPassword, gender } = req.body;

    if (!fullName || !userName || !password || !gender) {
      return res.status(400).json({
        success: false,
        message: "All fields are mandatory!",
      });
    }

    if (confirmPassword !== undefined && password !== confirmPassword) {
      return res.status(400).json({
        success: false,
        message: "Password and Confirm Password do not match!",
      });
    }

    if (Buffer.byteLength(password, "utf8") > 72) {
      return res.status(400).json({
        success: false,
        message: "Password must not exceed 72 bytes",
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
    const defaultPhoto = getDefaultPhotoForGender(gender);

    const newUser = await User.create({
      fullName: fullName.trim(),
      userName: normalizedUserName,
      password: hashedPassword,
      profilePhoto: defaultPhoto,
      profilePhotoVisibility: "PUBLIC",
      profileVisibility: "PUBLIC",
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
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
};

export const login = async (req, res) => {
  let quotaReservation = null;
  try {
    const { userName, password } = req.body;

    if (!userName || !password) {
      return res.status(400).json({
        success: false,
        message: "All fields are mandatory!",
      });
    }

    const normalizedUserName = userName.trim().toLowerCase();
    const clientIp = getClientIp(req);

    // Reserve failed-login capacity atomically before password hashing work
    quotaReservation = await reserveLoginAttemptQuota(
      normalizedUserName,
      clientIp,
    );
    if (!quotaReservation.allowed) {
      return sendRateLimitResponse(
        res,
        "Too many failed login attempts. Please try again later.",
        {
          limit: 5,
          retryAfterSeconds: quotaReservation.retryAfterSeconds,
        },
      );
    }

    const user = await User.findOne({ userName: normalizedUserName });
    const hashToCompare = user?.password || DUMMY_BCRYPT_HASH;
    const isPasswordMatch = await bcrypt.compare(password, hashToCompare);

    if (!user || !isPasswordMatch) {
      return res.status(400).json({
        success: false,
        message: "Incorrect username or password",
      });
    }

    // Release login-failure reservation on successful authentication
    await quotaReservation.release();

    const { token } = signSessionToken(user);
    const csrfToken = generateCsrfToken(token);

    res.cookie("token", token, getCookieOptions({ httpOnly: true }));
    res.cookie(
      "vortex_csrf_token",
      csrfToken,
      getCookieOptions({ httpOnly: false }),
    );

    return res.status(200).json({
      success: true,
      csrfToken,
      _id: user._id,
      userName: user.userName,
      fullName: user.fullName,
      gender: user.gender,
      profilePhoto: sanitizeUserForViewer(user, user._id).profilePhoto,
      profilePhotoVisibility: user.profilePhotoVisibility || "PUBLIC",
      profileVisibility: user.profileVisibility || "PUBLIC",
    });
  } catch (error) {
    await quotaReservation?.release?.();
    console.error("Login error:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
};

export const logout = async (req, res) => {
  try {
    const { token } = extractAuthToken({
      cookieToken: req.cookies?.token,
      authHeader: req.headers?.authorization,
    });

    if (token) {
      const revoked = await revokeSessionFromToken(token);
      if (revoked?.userId && revoked?.sid) {
        disconnectSessionSockets(revoked.userId, revoked.sid);
      }
    }

    return res
      .status(200)
      .clearCookie("token", getClearCookieOptions({ httpOnly: true }))
      .clearCookie(
        "vortex_csrf_token",
        getClearCookieOptions({ httpOnly: false }),
      )
      .json({
        success: true,
        message: "User logged out successfully!",
      });
  } catch (error) {
    console.error("Logout error:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
};

export const getOtherUsers = async (req, res) => {
  try {
    const loggedInUserId = req.id;
    const loggedInUserOid = new mongoose.Types.ObjectId(loggedInUserId);
    const { page, limit, search } = req.validatedQuery || req.query;

    const [directConversations, userGroups] = await Promise.all([
      Conversation.find({
        type: "DIRECT",
        participants: loggedInUserId,
        lastMessage: { $exists: true, $ne: null },
      })
        .populate({
          path: "lastMessage",
          select: "message createdAt senderId",
        })
        .select("participants updatedAt lastMessage")
        .lean(),
      Conversation.find({
        type: "GROUP",
        participants: loggedInUserId,
      })
        .select("participants")
        .lean(),
    ]);

    const conversationMap = new Map();
    const interactedUserIds = new Set();

    for (const conv of directConversations) {
      const partner = conv.participants?.find(
        (p) => p.toString() !== loggedInUserId.toString(),
      );
      if (partner) {
        const partnerId = partner.toString();
        interactedUserIds.add(partnerId);
        const lastMsgTime = conv.lastMessage?.createdAt || conv.updatedAt;
        conversationMap.set(partnerId, {
          lastMessageTime: lastMsgTime
            ? new Date(lastMsgTime).toISOString()
            : null,
          lastMessage: conv.lastMessage?.message || "",
        });
      }
    }

    for (const g of userGroups) {
      for (const p of g.participants || []) {
        if (p.toString() !== loggedInUserId.toString()) {
          interactedUserIds.add(p.toString());
        }
      }
    }

    const visibilityFilter = {
      $or: [
        { _id: { $in: Array.from(interactedUserIds) } },
        { profileVisibility: "PUBLIC" },
        { profileVisibility: { $exists: false } },
      ],
    };

    let query = {
      _id: { $ne: loggedInUserId },
      ...visibilityFilter,
    };

    if (search && search.trim()) {
      const escapedSearch = search
        .trim()
        .replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const searchRegex = new RegExp(escapedSearch, "i");
      query = {
        _id: { $ne: loggedInUserId },
        $and: [
          visibilityFilter,
          { $or: [{ fullName: searchRegex }, { userName: searchRegex }] },
        ],
      };
    }

    const [unreadAgg, rawUsers] = await Promise.all([
      Message.aggregate([
        {
          $match: {
            receiverId: loggedInUserOid,
            senderId: { $ne: loggedInUserOid },
            "readMetadata.userId": { $ne: loggedInUserOid },
          },
        },
        {
          $group: {
            _id: "$senderId",
            count: { $sum: 1 },
          },
        },
      ]),
      User.find(query).select(PUBLIC_USER_PROJECTION).lean(),
    ]);

    const unreadMap = new Map();
    for (const item of unreadAgg) {
      if (item._id) {
        unreadMap.set(item._id.toString(), item.count);
      }
    }

    const decoratedUsers = rawUsers.map((user) => {
      const chatInfo = conversationMap.get(user._id.toString());
      return {
        ...user,
        lastMessageTime: chatInfo?.lastMessageTime || null,
        lastMessage: chatInfo?.lastMessage || "",
        unreadCount: unreadMap.get(user._id.toString()) || 0,
      };
    });

    decoratedUsers.sort((a, b) => {
      const timeA = a.lastMessageTime
        ? new Date(a.lastMessageTime).getTime()
        : 0;
      const timeB = b.lastMessageTime
        ? new Date(b.lastMessageTime).getTime()
        : 0;

      if (timeA !== timeB) {
        return timeB - timeA;
      }
      return a.fullName.localeCompare(b.fullName);
    });

    if (page || limit) {
      const pageNum = Math.max(1, parseInt(page, 10) || 1);
      const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
      const skip = (pageNum - 1) * limitNum;
      const paginated = decoratedUsers.slice(skip, skip + limitNum);
      return res.status(200).json(paginated.map(sanitizeUserForOtherViewer));
    }

    return res.status(200).json(decoratedUsers.map(sanitizeUserForOtherViewer));
  } catch (error) {
    console.error("getOtherUsers error:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
};

export const getProfile = async (req, res) => {
  try {
    const loggedInUserId = req.id;
    const currentUser = await User.findById(loggedInUserId)
      .select("-password -profilePhotoPublicId -tokenVersion")
      .lean();

    if (!currentUser) {
      return res
        .status(404)
        .json({ success: false, message: "User not found" });
    }

    const sessionJwt = req.cookies?.token || req.token;
    let csrfToken = req.cookies?.vortex_csrf_token;
    if (!csrfToken || !verifyCsrfTokenSignature(csrfToken, sessionJwt)) {
      csrfToken = generateCsrfToken(sessionJwt);
      res.cookie(
        "vortex_csrf_token",
        csrfToken,
        getCookieOptions({ httpOnly: false }),
      );
    }

    return res.status(200).json({
      ...sanitizeUserForViewer(currentUser, loggedInUserId),
      csrfToken,
    });
  } catch (error) {
    console.error("getProfile error:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
};

export const updateProfileVisibility = async (req, res) => {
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
      {
        profileVisibility: visibility,
        profilePhotoVisibility: visibility,
      },
      { returnDocument: "after" },
    ).select("-password -profilePhotoPublicId -tokenVersion");

    if (!user) {
      return res
        .status(404)
        .json({ success: false, message: "User not found" });
    }

    return res.status(200).json({
      success: true,
      message: `Profile visibility updated to ${visibility.toLowerCase()}`,
      user: sanitizeUserForViewer(user, loggedInUserId),
      profileVisibility: user.profileVisibility,
      profilePhotoVisibility: user.profilePhotoVisibility,
    });
  } catch (error) {
    console.error("updateProfileVisibility error:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
};

export const updatePhotoVisibility = updateProfileVisibility;

export const uploadProfilePhoto = async (req, res) => {
  let uploadedPublicId = null;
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
      return res
        .status(404)
        .json({ success: false, message: "User not found" });
    }

    const previousPublicId = user.profilePhotoPublicId;
    const uploadResult = await uploadToCloudinary(
      req.file.buffer,
      "vortex/avatars",
      req.file.verifiedMimeType,
    );
    uploadedPublicId = uploadResult.public_id;

    // Persist new photo reference before deleting previous remote asset to avoid orphaned broken URLs
    user.profilePhoto = uploadResult.secure_url;
    user.profilePhotoPublicId = uploadResult.public_id;
    await user.save();
    uploadedPublicId = null;

    if (previousPublicId && previousPublicId !== uploadResult.public_id) {
      await deleteFromCloudinary(previousPublicId);
    }

    return res
      .status(200)
      .json(formatAvatarResponse(user, "Profile photo uploaded successfully"));
  } catch (error) {
    if (uploadedPublicId) {
      await deleteFromCloudinary(uploadedPublicId).catch(() => {});
    }
    console.error("uploadProfilePhoto error:", error);
    const statusCode =
      error.statusCode ||
      (error.http_code >= 400 && error.http_code < 500 ? error.http_code : 500);
    const message =
      statusCode >= 500 && env.isProduction
        ? "Internal server error"
        : error.message || "Failed to upload profile photo";
    return res.status(statusCode).json({
      success: false,
      message,
    });
  }
};

export const deleteProfilePhoto = async (req, res) => {
  try {
    const loggedInUserId = req.id;
    const user = await User.findById(loggedInUserId);

    if (!user) {
      return res
        .status(404)
        .json({ success: false, message: "User not found" });
    }

    const previousPublicId = user.profilePhotoPublicId;
    user.profilePhoto = getDefaultPhotoForGender(user.gender);
    user.profilePhotoPublicId = "";
    await user.save();

    if (previousPublicId) {
      await deleteFromCloudinary(previousPublicId);
    }

    return res
      .status(200)
      .json(
        formatAvatarResponse(user, "Profile photo reset to default avatar"),
      );
  } catch (error) {
    console.error("deleteProfilePhoto error:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
};

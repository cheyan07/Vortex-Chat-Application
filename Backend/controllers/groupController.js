import Conversation from "../models/conversationModel.js";
import User from "../models/userModel.js";
import Message from "../models/messageModel.js";
import mongoose from "mongoose";
import { io } from "../socket/socket.js";
import { sanitizeUserForViewer } from "../utils/sanitizeUser.js";

const PARTICIPANT_PUBLIC_FIELDS =
  "fullName userName profilePhoto profilePhotoVisibility gender";

const sanitizeGroupForViewer = (groupDoc, viewerId = null) => {
  if (!groupDoc) return groupDoc;
  const raw =
    typeof groupDoc.toObject === "function"
      ? groupDoc.toObject()
      : { ...groupDoc };
  if (Array.isArray(raw.participants)) {
    raw.participants = raw.participants.map((p) =>
      p && typeof p === "object" && p._id
        ? sanitizeUserForViewer(p, viewerId)
        : p,
    );
  }
  if (Array.isArray(raw.participantsMeta)) {
    raw.participantsMeta = raw.participantsMeta.map((m) => ({
      ...m,
      user:
        m?.user && typeof m.user === "object" && m.user._id
          ? sanitizeUserForViewer(m.user, viewerId)
          : m?.user,
    }));
  }
  return raw;
};

const emitGroupEvent = (participantIds, event, buildPayload) => {
  const seen = new Set();
  for (const pId of participantIds || []) {
    const idStr = (pId?._id || pId)?.toString();
    if (!idStr || seen.has(idStr)) continue;
    seen.add(idStr);
    io.to(`user:${idStr}`).emit(event, buildPayload(idStr));
  }
};

const isUserAdmin = (conversation, userId) => {
  const meta = conversation.participantsMeta?.find(
    (p) => p.user?.toString() === userId.toString(),
  );
  return meta?.role === "GROUP_ADMIN";
};

const populateGroupById = (groupId) =>
  Conversation.findById(groupId)
    .populate("participants", PARTICIPANT_PUBLIC_FIELDS)
    .populate("participantsMeta.user", PARTICIPANT_PUBLIC_FIELDS);

const findGroupAndAuthorizeAdmin = async (
  groupId,
  userId,
  res,
  forbiddenMessage,
) => {
  const group = await Conversation.findOne({ _id: groupId, type: "GROUP" });
  if (!group) {
    res.status(404).json({ success: false, message: "Group not found" });
    return null;
  }
  if (!isUserAdmin(group, userId)) {
    res.status(403).json({ success: false, message: forbiddenMessage });
    return null;
  }
  return group;
};

export const createGroup = async (req, res) => {
  try {
    const creatorId = req.id;
    const {
      groupName,
      groupDescription = "",
      members = [],
      groupPhoto = "",
    } = req.body || {};

    if (!groupName || !groupName.trim()) {
      return res.status(400).json({
        success: false,
        message: "Group name is required",
      });
    }

    // Ensure member IDs are unique and creator is not duplicated in members array
    const memberSet = new Set(
      members
        .map((m) => m.toString())
        .filter((m) => m !== creatorId.toString()),
    );

    if (memberSet.size === 0) {
      return res.status(400).json({
        success: false,
        message: "Group must have at least one additional member",
      });
    }

    const uniqueMemberIds = Array.from(memberSet);

    // Verify all members exist
    const validUsersCount = await User.countDocuments({
      _id: { $in: uniqueMemberIds },
    });
    if (validUsersCount !== uniqueMemberIds.length) {
      return res.status(400).json({
        success: false,
        message: "One or more selected members do not exist",
      });
    }

    const participants = [creatorId, ...uniqueMemberIds];

    const participantsMeta = [
      {
        user: creatorId,
        role: "GROUP_ADMIN",
        joinedAt: new Date(),
      },
      ...uniqueMemberIds.map((mId) => ({
        user: mId,
        role: "GROUP_MEMBER",
        joinedAt: new Date(),
      })),
    ];

    const groupConversation = await Conversation.create({
      type: "GROUP",
      groupName: groupName.trim(),
      groupDescription: groupDescription.trim(),
      groupPhoto,
      createdBy: creatorId,
      participants,
      participantsMeta,
    });

    const populatedGroup = await populateGroupById(groupConversation._id);

    emitGroupEvent(participants, "groupCreated", (viewerId) =>
      sanitizeGroupForViewer(populatedGroup, viewerId),
    );

    return res.status(201).json({
      success: true,
      message: "Group created successfully",
      group: sanitizeGroupForViewer(populatedGroup, creatorId),
    });
  } catch (error) {
    console.error("createGroup error:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
};

export const getGroupDetails = async (req, res) => {
  try {
    const userId = req.id;
    const groupId = req.params.id;

    const group = await Conversation.findOne({
      _id: groupId,
      type: "GROUP",
      participants: userId,
    })
      .populate("participants", PARTICIPANT_PUBLIC_FIELDS)
      .populate("participantsMeta.user", PARTICIPANT_PUBLIC_FIELDS)
      .populate("createdBy", "fullName userName");

    if (!group) {
      return res.status(404).json({
        success: false,
        message: "Group not found or you are not a member",
      });
    }

    return res.status(200).json({
      success: true,
      group: sanitizeGroupForViewer(group, userId),
    });
  } catch (error) {
    console.error("getGroupDetails error:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
};

export const updateGroup = async (req, res) => {
  try {
    const userId = req.id;
    const groupId = req.params.id;
    const { groupName, groupDescription, groupPhoto } = req.body;

    const group = await findGroupAndAuthorizeAdmin(
      groupId,
      userId,
      res,
      "Only group administrators can modify group information",
    );
    if (!group) return;

    if (groupName !== undefined) group.groupName = groupName.trim();
    if (groupDescription !== undefined)
      group.groupDescription = groupDescription.trim();
    if (groupPhoto !== undefined) group.groupPhoto = groupPhoto;

    await group.save();

    const populatedGroup = await populateGroupById(groupId);

    emitGroupEvent(group.participants, "groupUpdated", (viewerId) =>
      sanitizeGroupForViewer(populatedGroup, viewerId),
    );

    return res.status(200).json({
      success: true,
      message: "Group updated successfully",
      group: sanitizeGroupForViewer(populatedGroup, userId),
    });
  } catch (error) {
    console.error("updateGroup error:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
};

export const addMembers = async (req, res) => {
  try {
    const userId = req.id;
    const groupId = req.params.id;
    const { members } = req.body || {};

    if (!members || !Array.isArray(members) || members.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Members array is required and must not be empty",
      });
    }

    const group = await findGroupAndAuthorizeAdmin(
      groupId,
      userId,
      res,
      "Only group administrators can add new members",
    );
    if (!group) return;

    const existingParticipantIds = new Set(
      group.participants.map((p) => p.toString()),
    );
    const newMembersToAdd = Array.from(
      new Set(members.map((m) => m.toString())),
    ).filter((mId) => !existingParticipantIds.has(mId));

    if (newMembersToAdd.length === 0) {
      return res.status(400).json({
        success: false,
        message: "All specified users are already members of this group",
      });
    }

    const validUsersCount = await User.countDocuments({
      _id: { $in: newMembersToAdd },
    });
    if (validUsersCount !== newMembersToAdd.length) {
      return res.status(400).json({
        success: false,
        message: "One or more specified users do not exist",
      });
    }

    newMembersToAdd.forEach((mId) => {
      group.participants.push(mId);
      group.participantsMeta.push({
        user: mId,
        role: "GROUP_MEMBER",
        joinedAt: new Date(),
      });
    });

    await group.save();

    const populatedGroup = await populateGroupById(groupId);

    emitGroupEvent(group.participants, "groupMemberAdded", (viewerId) => ({
      group: sanitizeGroupForViewer(populatedGroup, viewerId),
      addedMembers: newMembersToAdd,
    }));

    return res.status(200).json({
      success: true,
      message: `${newMembersToAdd.length} member(s) added successfully`,
      group: sanitizeGroupForViewer(populatedGroup, userId),
    });
  } catch (error) {
    console.error("addMembers error:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
};

export const removeMember = async (req, res) => {
  try {
    const adminId = req.id;
    const groupId = req.params.id;
    const memberToRemoveId = req.params.userId;

    const group = await findGroupAndAuthorizeAdmin(
      groupId,
      adminId,
      res,
      "Only group administrators can remove members",
    );
    if (!group) return;

    const isMember = group.participants.some(
      (p) => p.toString() === memberToRemoveId.toString(),
    );
    if (!isMember) {
      return res.status(404).json({
        success: false,
        message: "User is not a member of this group",
      });
    }

    // Check if member to remove is an admin
    const targetMeta = group.participantsMeta.find(
      (p) => p.user.toString() === memberToRemoveId.toString(),
    );

    if (targetMeta?.role === "GROUP_ADMIN") {
      const adminCount = group.participantsMeta.filter(
        (p) => p.role === "GROUP_ADMIN",
      ).length;
      if (adminCount <= 1) {
        return res.status(400).json({
          success: false,
          message: "Cannot remove the last remaining administrator",
        });
      }
    }

    group.participants = group.participants.filter(
      (p) => p.toString() !== memberToRemoveId.toString(),
    );
    group.participantsMeta = group.participantsMeta.filter(
      (p) => p.user.toString() !== memberToRemoveId.toString(),
    );

    await group.save();

    const populatedGroup = await populateGroupById(groupId);

    // Evict all sockets of removed user from the conversation room immediately
    io.in(`user:${memberToRemoveId}`).socketsLeave(`conversation:${groupId}`);
    io.to(`user:${memberToRemoveId}`).emit("removedFromGroup", { groupId });

    emitGroupEvent(group.participants, "groupMemberRemoved", (viewerId) => ({
      group: sanitizeGroupForViewer(populatedGroup, viewerId),
      removedUserId: memberToRemoveId,
    }));

    return res.status(200).json({
      success: true,
      message: "Member removed successfully",
      group: sanitizeGroupForViewer(populatedGroup, adminId),
    });
  } catch (error) {
    console.error("removeMember error:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
};

export const updateMemberRole = async (req, res) => {
  try {
    const adminId = req.id;
    const groupId = req.params.id;
    const targetUserId = req.params.userId;
    const { role } = req.body;

    if (!["GROUP_ADMIN", "GROUP_MEMBER"].includes(role)) {
      return res.status(400).json({
        success: false,
        message: "Role must be 'GROUP_ADMIN' or 'GROUP_MEMBER'",
      });
    }

    const group = await findGroupAndAuthorizeAdmin(
      groupId,
      adminId,
      res,
      "Only group administrators can modify member roles",
    );
    if (!group) return;

    if (adminId.toString() === targetUserId.toString()) {
      return res.status(400).json({
        success: false,
        message: "You cannot change your own administrative role",
      });
    }

    const targetMeta = group.participantsMeta.find(
      (p) => p.user.toString() === targetUserId.toString(),
    );

    if (!targetMeta) {
      return res.status(404).json({
        success: false,
        message: "User is not a member of this group",
      });
    }

    // Demoting check: ensure at least one admin remains
    if (role === "GROUP_MEMBER" && targetMeta.role === "GROUP_ADMIN") {
      const adminCount = group.participantsMeta.filter(
        (p) => p.role === "GROUP_ADMIN",
      ).length;
      if (adminCount <= 1) {
        return res.status(400).json({
          success: false,
          message: "Cannot demote the last remaining administrator",
        });
      }
    }

    targetMeta.role = role;
    await group.save();

    const populatedGroup = await populateGroupById(groupId);

    emitGroupEvent(group.participants, "groupRoleUpdated", (viewerId) => ({
      group: sanitizeGroupForViewer(populatedGroup, viewerId),
      userId: targetUserId,
      newRole: role,
    }));

    return res.status(200).json({
      success: true,
      message: `User role updated to ${role}`,
      group: sanitizeGroupForViewer(populatedGroup, adminId),
    });
  } catch (error) {
    console.error("updateMemberRole error:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
};

export const leaveGroup = async (req, res) => {
  try {
    const userId = req.id;
    const groupId = req.params.id;

    const group = await Conversation.findOne({
      _id: groupId,
      type: "GROUP",
      participants: userId,
    });

    if (!group) {
      return res.status(404).json({
        success: false,
        message: "Group not found or you are not a member",
      });
    }

    const userMeta = group.participantsMeta.find(
      (p) => p.user.toString() === userId.toString(),
    );
    const wasAdmin = userMeta?.role === "GROUP_ADMIN";

    // Remove user from participants
    group.participants = group.participants.filter(
      (p) => p.toString() !== userId.toString(),
    );
    group.participantsMeta = group.participantsMeta.filter(
      (p) => p.user.toString() !== userId.toString(),
    );

    // Evict leaving user's sockets from the conversation room immediately
    io.in(`user:${userId}`).socketsLeave(`conversation:${groupId}`);

    // If no participants left, conversation is empty
    if (group.participants.length > 0) {
      // If leaving user was admin, check if any admins remain
      const remainingAdmins = group.participantsMeta.filter(
        (p) => p.role === "GROUP_ADMIN",
      );

      // Safeguard: automatically promote earliest remaining member if last admin leaves
      if (wasAdmin && remainingAdmins.length === 0) {
        group.participantsMeta[0].role = "GROUP_ADMIN";
      }

      await group.save();

      const populatedGroup = await populateGroupById(groupId);

      emitGroupEvent(group.participants, "groupMemberRemoved", (viewerId) => ({
        group: sanitizeGroupForViewer(populatedGroup, viewerId),
        removedUserId: userId,
      }));
    } else {
      await Conversation.findByIdAndDelete(groupId);
    }

    return res.status(200).json({
      success: true,
      message: "You have left the group",
    });
  } catch (error) {
    console.error("leaveGroup error:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
};

export const getUserConversations = async (req, res) => {
  try {
    const userId = req.id;

    const conversations = await Conversation.find({ participants: userId })
      .populate("participants", PARTICIPANT_PUBLIC_FIELDS)
      .populate("lastMessage")
      .sort({ updatedAt: -1 })
      .lean();

    // Compute unread message counts for group conversations
    const groupIds = conversations
      .filter((c) => c.type === "GROUP")
      .map((c) => c._id);

    let groupUnreadMap = new Map();
    if (groupIds.length > 0) {
      const groupUnreadAgg = await Message.aggregate([
        {
          $match: {
            conversationId: { $in: groupIds },
            senderId: { $ne: new mongoose.Types.ObjectId(userId) },
            "readMetadata.userId": { $ne: new mongoose.Types.ObjectId(userId) },
          },
        },
        {
          $group: {
            _id: "$conversationId",
            count: { $sum: 1 },
          },
        },
      ]);
      for (const item of groupUnreadAgg) {
        if (item._id) {
          groupUnreadMap.set(item._id.toString(), item.count);
        }
      }
    }

    // Sanitize profile photos for direct conversation partners
    const sanitizedConversations = conversations.map((conv) => {
      const sanitizedParticipants = conv.participants.map((p) =>
        sanitizeUserForViewer(p, userId),
      );

      return {
        ...conv,
        unreadCount: groupUnreadMap.get(conv._id.toString()) || 0,
        participants: sanitizedParticipants,
      };
    });

    return res.status(200).json({
      success: true,
      conversations: sanitizedConversations,
    });
  } catch (error) {
    console.error("getUserConversations error:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
};

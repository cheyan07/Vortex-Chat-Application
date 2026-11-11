import Conversation from "../models/conversationModel.js";
import User from "../models/userModel.js";
import { io } from "../socket/socket.js";

/**
 * Helper to check whether a user is an admin of a conversation
 */
const isUserAdmin = (conversation, userId) => {
  const meta = conversation.participantsMeta?.find(
    (p) => p.user?.toString() === userId.toString()
  );
  return meta?.role === "GROUP_ADMIN";
};

/**
 * Create a new group conversation
 */
export const createGroup = async (req, res) => {
  try {
    const creatorId = req.id;
    const { groupName, groupDescription = "", members = [], groupPhoto = "" } = req.body || {};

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
        .filter((m) => m !== creatorId.toString())
    );

    if (memberSet.size === 0) {
      return res.status(400).json({
        success: false,
        message: "Group must have at least one additional member",
      });
    }

    const uniqueMemberIds = Array.from(memberSet);

    // Verify all members exist
    const validUsersCount = await User.countDocuments({ _id: { $in: uniqueMemberIds } });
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
      messages: [],
    });

    const populatedGroup = await Conversation.findById(groupConversation._id)
      .populate("participants", "fullName userName profilePhoto")
      .populate("participantsMeta.user", "fullName userName profilePhoto");

    // Real-time broadcast to all participants
    participants.forEach((pId) => {
      io.to(`user:${pId.toString()}`).emit("groupCreated", populatedGroup);
    });

    return res.status(201).json({
      success: true,
      message: "Group created successfully",
      group: populatedGroup,
    });
  } catch (error) {
    console.error("createGroup error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

/**
 * Get details of a group conversation
 */
export const getGroupDetails = async (req, res) => {
  try {
    const userId = req.id;
    const groupId = req.params.id;

    const group = await Conversation.findOne({
      _id: groupId,
      type: "GROUP",
      participants: userId,
    })
      .populate("participants", "fullName userName profilePhoto")
      .populate("participantsMeta.user", "fullName userName profilePhoto")
      .populate("createdBy", "fullName userName");

    if (!group) {
      return res.status(404).json({
        success: false,
        message: "Group not found or you are not a member",
      });
    }

    return res.status(200).json({
      success: true,
      group,
    });
  } catch (error) {
    console.error("getGroupDetails error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

/**
 * Update group metadata (Admin only)
 */
export const updateGroup = async (req, res) => {
  try {
    const userId = req.id;
    const groupId = req.params.id;
    const { groupName, groupDescription, groupPhoto } = req.body;

    const group = await Conversation.findOne({ _id: groupId, type: "GROUP" });
    if (!group) {
      return res.status(404).json({ success: false, message: "Group not found" });
    }

    if (!isUserAdmin(group, userId)) {
      return res.status(403).json({
        success: false,
        message: "Only group administrators can modify group information",
      });
    }

    if (groupName !== undefined) group.groupName = groupName.trim();
    if (groupDescription !== undefined) group.groupDescription = groupDescription.trim();
    if (groupPhoto !== undefined) group.groupPhoto = groupPhoto;

    await group.save();

    const populatedGroup = await Conversation.findById(groupId)
      .populate("participants", "fullName userName profilePhoto")
      .populate("participantsMeta.user", "fullName userName profilePhoto");

    io.to(`conversation:${groupId}`).emit("groupUpdated", populatedGroup);
    group.participants.forEach((pId) => {
      io.to(`user:${pId.toString()}`).emit("groupUpdated", populatedGroup);
    });

    return res.status(200).json({
      success: true,
      message: "Group updated successfully",
      group: populatedGroup,
    });
  } catch (error) {
    console.error("updateGroup error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

/**
 * Add members to a group (Admin only)
 */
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

    const group = await Conversation.findOne({ _id: groupId, type: "GROUP" });
    if (!group) {
      return res.status(404).json({ success: false, message: "Group not found" });
    }

    if (!isUserAdmin(group, userId)) {
      return res.status(403).json({
        success: false,
        message: "Only group administrators can add new members",
      });
    }

    const existingParticipantIds = new Set(group.participants.map((p) => p.toString()));
    const newMembersToAdd = Array.from(
      new Set(members.map((m) => m.toString()))
    ).filter((mId) => !existingParticipantIds.has(mId));

    if (newMembersToAdd.length === 0) {
      return res.status(400).json({
        success: false,
        message: "All specified users are already members of this group",
      });
    }

    // Verify valid users
    const validUsersCount = await User.countDocuments({ _id: { $in: newMembersToAdd } });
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

    const populatedGroup = await Conversation.findById(groupId)
      .populate("participants", "fullName userName profilePhoto")
      .populate("participantsMeta.user", "fullName userName profilePhoto");

    io.to(`conversation:${groupId}`).emit("groupMemberAdded", {
      group: populatedGroup,
      addedMembers: newMembersToAdd,
    });
    populatedGroup.participants.forEach((p) => {
      io.to(`user:${p._id.toString()}`).emit("groupMemberAdded", {
        group: populatedGroup,
        addedMembers: newMembersToAdd,
      });
    });

    return res.status(200).json({
      success: true,
      message: `${newMembersToAdd.length} member(s) added successfully`,
      group: populatedGroup,
    });
  } catch (error) {
    console.error("addMembers error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

/**
 * Remove a member from a group (Admin only)
 */
export const removeMember = async (req, res) => {
  try {
    const adminId = req.id;
    const groupId = req.params.id;
    const memberToRemoveId = req.params.userId;

    const group = await Conversation.findOne({ _id: groupId, type: "GROUP" });
    if (!group) {
      return res.status(404).json({ success: false, message: "Group not found" });
    }

    if (!isUserAdmin(group, adminId)) {
      return res.status(403).json({
        success: false,
        message: "Only group administrators can remove members",
      });
    }

    // Ensure target is actually in group
    const isMember = group.participants.some(
      (p) => p.toString() === memberToRemoveId.toString()
    );
    if (!isMember) {
      return res.status(404).json({
        success: false,
        message: "User is not a member of this group",
      });
    }

    // Check if member to remove is an admin
    const targetMeta = group.participantsMeta.find(
      (p) => p.user.toString() === memberToRemoveId.toString()
    );

    if (targetMeta?.role === "GROUP_ADMIN") {
      const adminCount = group.participantsMeta.filter(
        (p) => p.role === "GROUP_ADMIN"
      ).length;
      if (adminCount <= 1) {
        return res.status(400).json({
          success: false,
          message: "Cannot remove the last remaining administrator",
        });
      }
    }

    group.participants = group.participants.filter(
      (p) => p.toString() !== memberToRemoveId.toString()
    );
    group.participantsMeta = group.participantsMeta.filter(
      (p) => p.user.toString() !== memberToRemoveId.toString()
    );

    await group.save();

    const populatedGroup = await Conversation.findById(groupId)
      .populate("participants", "fullName userName profilePhoto")
      .populate("participantsMeta.user", "fullName userName profilePhoto");

    io.to(`conversation:${groupId}`).emit("groupMemberRemoved", {
      group: populatedGroup,
      removedUserId: memberToRemoveId,
    });
    io.to(`user:${memberToRemoveId}`).emit("removedFromGroup", { groupId });

    populatedGroup.participants.forEach((p) => {
      io.to(`user:${p._id.toString()}`).emit("groupMemberRemoved", {
        group: populatedGroup,
        removedUserId: memberToRemoveId,
      });
    });

    return res.status(200).json({
      success: true,
      message: "Member removed successfully",
      group: populatedGroup,
    });
  } catch (error) {
    console.error("removeMember error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

/**
 * Update member role (Promote to Admin or Demote to Member)
 */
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

    const group = await Conversation.findOne({ _id: groupId, type: "GROUP" });
    if (!group) {
      return res.status(404).json({ success: false, message: "Group not found" });
    }

    if (!isUserAdmin(group, adminId)) {
      return res.status(403).json({
        success: false,
        message: "Only group administrators can modify member roles",
      });
    }

    // Self-modification prevention check: user cannot modify their own role
    if (adminId.toString() === targetUserId.toString()) {
      return res.status(400).json({
        success: false,
        message: "You cannot change your own administrative role",
      });
    }

    const targetMeta = group.participantsMeta.find(
      (p) => p.user.toString() === targetUserId.toString()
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
        (p) => p.role === "GROUP_ADMIN"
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

    const populatedGroup = await Conversation.findById(groupId)
      .populate("participants", "fullName userName profilePhoto")
      .populate("participantsMeta.user", "fullName userName profilePhoto");

    io.to(`conversation:${groupId}`).emit("groupRoleUpdated", {
      group: populatedGroup,
      userId: targetUserId,
      newRole: role,
    });
    populatedGroup.participants.forEach((p) => {
      io.to(`user:${p._id.toString()}`).emit("groupRoleUpdated", {
        group: populatedGroup,
        userId: targetUserId,
        newRole: role,
      });
    });

    return res.status(200).json({
      success: true,
      message: `User role updated to ${role}`,
      group: populatedGroup,
    });
  } catch (error) {
    console.error("updateMemberRole error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

/**
 * Leave group with safeguards
 */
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
      (p) => p.user.toString() === userId.toString()
    );
    const wasAdmin = userMeta?.role === "GROUP_ADMIN";

    // Remove user from participants
    group.participants = group.participants.filter(
      (p) => p.toString() !== userId.toString()
    );
    group.participantsMeta = group.participantsMeta.filter(
      (p) => p.user.toString() !== userId.toString()
    );

    // If no participants left, conversation is empty
    if (group.participants.length > 0) {
      // If leaving user was admin, check if any admins remain
      const remainingAdmins = group.participantsMeta.filter(
        (p) => p.role === "GROUP_ADMIN"
      );

      // Safeguard: automatically promote earliest remaining member if last admin leaves
      if (wasAdmin && remainingAdmins.length === 0) {
        group.participantsMeta[0].role = "GROUP_ADMIN";
      }

      await group.save();

      const populatedGroup = await Conversation.findById(groupId)
        .populate("participants", "fullName userName profilePhoto")
        .populate("participantsMeta.user", "fullName userName profilePhoto");

      io.to(`conversation:${groupId}`).emit("groupMemberRemoved", {
        group: populatedGroup,
        removedUserId: userId,
      });
      populatedGroup.participants.forEach((p) => {
        io.to(`user:${p._id.toString()}`).emit("groupMemberRemoved", {
          group: populatedGroup,
          removedUserId: userId,
        });
      });
    } else {
      // All members left: remove group
      await Conversation.findByIdAndDelete(groupId);
    }

    return res.status(200).json({
      success: true,
      message: "You have left the group",
    });
  } catch (error) {
    console.error("leaveGroup error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

/**
 * Get all conversations for the authenticated user (both DIRECT and GROUP)
 */
export const getUserConversations = async (req, res) => {
  try {
    const userId = req.id;

    const conversations = await Conversation.find({ participants: userId })
      .populate("participants", "fullName userName profilePhoto profilePhotoVisibility gender")
      .populate("lastMessage")
      .sort({ updatedAt: -1 })
      .lean();

    // Sanitize profile photos for direct conversation partners
    const sanitizedConversations = conversations.map((conv) => {
      const sanitizedParticipants = conv.participants.map((p) => {
        const isOwner = p._id.toString() === userId.toString();
        const showPhoto = isOwner || p.profilePhotoVisibility === "PUBLIC";
        const defaultPhoto =
          p.gender === "female"
            ? "https://tinyurl.com/mr473d5w"
            : "https://tinyurl.com/3xcr7zdf";

        return {
          ...p,
          profilePhoto: showPhoto && p.profilePhoto ? p.profilePhoto : defaultPhoto,
        };
      });

      return {
        ...conv,
        participants: sanitizedParticipants,
      };
    });

    return res.status(200).json({
      success: true,
      conversations: sanitizedConversations,
    });
  } catch (error) {
    console.error("getUserConversations error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};


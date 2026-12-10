import mongoose from "mongoose";
import Conversation from "../models/conversationModel.js";
import Message from "../models/messageModel.js";
import User from "../models/userModel.js";
import { env } from "../config/env.js";
import { sanitizeUserForViewer } from "../utils/sanitizeUser.js";

const PARTICIPANT_PUBLIC_FIELDS =
  "fullName userName profilePhoto profilePhotoVisibility gender";
const MAX_CONFLICT_RETRIES = 4;

const buildServiceError = (statusCode, message) =>
  Object.assign(new Error(message), { statusCode });

export const sanitizeGroupForViewer = (groupDoc, viewerId = null) => {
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

const emitGroupEvent = (io, participantIds, event, buildPayload) => {
  if (!io) return;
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

const evictUserFromGroupRoom = (io, userId, groupId) => {
  if (!io) return;
  const room = `conversation:${groupId}`;
  const userRoom = `user:${userId}`;
  io.in(userRoom).socketsLeave(room);
  // Second sweep catches any concurrent join finishing on the same tick
  setImmediate(() => {
    io.in(userRoom).socketsLeave(room);
  });
};

export const createGroupService = async ({
  io,
  creatorId,
  groupName,
  groupDescription = "",
  members = [],
  groupPhoto = "",
}) => {
  const maxGroupSize = env.MAX_GROUP_SIZE;
  if (!groupName || !groupName.trim()) {
    throw buildServiceError(400, "Group name is required");
  }

  const memberSet = new Set(
    members.map((m) => m.toString()).filter((m) => m !== creatorId.toString()),
  );

  if (memberSet.size === 0) {
    throw buildServiceError(
      400,
      "Group must have at least one additional member",
    );
  }

  if (memberSet.size + 1 > maxGroupSize) {
    throw buildServiceError(
      400,
      `Group size cannot exceed ${maxGroupSize} total participants`,
    );
  }

  const uniqueMemberIds = Array.from(memberSet);
  const validUsersCount = await User.countDocuments({
    _id: { $in: uniqueMemberIds },
  });
  if (validUsersCount !== uniqueMemberIds.length) {
    throw buildServiceError(400, "One or more selected members do not exist");
  }

  const now = new Date();
  const participants = [creatorId, ...uniqueMemberIds];
  const participantsMeta = [
    { user: creatorId, role: "GROUP_ADMIN", joinedAt: now },
    ...uniqueMemberIds.map((mId) => ({
      user: mId,
      role: "GROUP_MEMBER",
      joinedAt: now,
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

  emitGroupEvent(io, participants, "groupCreated", (viewerId) =>
    sanitizeGroupForViewer(populatedGroup, viewerId),
  );

  return sanitizeGroupForViewer(populatedGroup, creatorId);
};

export const getGroupDetailsService = async ({ userId, groupId }) => {
  const group = await Conversation.findOne({
    _id: groupId,
    type: "GROUP",
    participants: userId,
  })
    .populate("participants", PARTICIPANT_PUBLIC_FIELDS)
    .populate("participantsMeta.user", PARTICIPANT_PUBLIC_FIELDS)
    .populate("createdBy", "fullName userName");

  if (!group) {
    throw buildServiceError(404, "Group not found or you are not a member");
  }

  return sanitizeGroupForViewer(group, userId);
};

export const updateGroupService = async ({
  io,
  userId,
  groupId,
  groupName,
  groupDescription,
  groupPhoto,
}) => {
  const updates = {};
  if (groupName !== undefined) updates.groupName = groupName.trim();
  if (groupDescription !== undefined)
    updates.groupDescription = groupDescription.trim();
  if (groupPhoto !== undefined) updates.groupPhoto = groupPhoto;

  const userOid = new mongoose.Types.ObjectId(userId.toString());
  const updatedGroup = await Conversation.findOneAndUpdate(
    {
      _id: groupId,
      type: "GROUP",
      participants: userOid,
      participantsMeta: { $elemMatch: { user: userOid, role: "GROUP_ADMIN" } },
    },
    { $set: updates, $inc: { __v: 1 } },
    { returnDocument: "after" },
  );

  if (!updatedGroup) {
    const exists = await Conversation.exists({ _id: groupId, type: "GROUP" });
    if (!exists) throw buildServiceError(404, "Group not found");
    throw buildServiceError(
      403,
      "Only group administrators can modify group information",
    );
  }

  const populatedGroup = await populateGroupById(groupId);
  emitGroupEvent(io, updatedGroup.participants, "groupUpdated", (viewerId) =>
    sanitizeGroupForViewer(populatedGroup, viewerId),
  );

  return sanitizeGroupForViewer(populatedGroup, userId);
};

export const addMembersService = async ({ io, userId, groupId, members }) => {
  if (!members || !Array.isArray(members) || members.length === 0) {
    throw buildServiceError(
      400,
      "Members array is required and must not be empty",
    );
  }

  const maxGroupSize = env.MAX_GROUP_SIZE;
  const userOid = new mongoose.Types.ObjectId(userId.toString());
  const candidateIds = Array.from(new Set(members.map((m) => m.toString())));

  for (let attempt = 0; attempt < MAX_CONFLICT_RETRIES; attempt++) {
    const group = await Conversation.findOne({ _id: groupId, type: "GROUP" });
    if (!group) throw buildServiceError(404, "Group not found");

    if (!isUserAdmin(group, userId)) {
      throw buildServiceError(
        403,
        "Only group administrators can add new members",
      );
    }

    const existingIds = new Set(group.participants.map((p) => p.toString()));
    const newMembersToAdd = candidateIds.filter((id) => !existingIds.has(id));

    if (newMembersToAdd.length === 0) {
      throw buildServiceError(
        400,
        "All specified users are already members of this group",
      );
    }

    if (group.participants.length + newMembersToAdd.length > maxGroupSize) {
      throw buildServiceError(
        400,
        `Group cannot exceed ${maxGroupSize} total participants`,
      );
    }

    const validUsersCount = await User.countDocuments({
      _id: { $in: newMembersToAdd },
    });
    if (validUsersCount !== newMembersToAdd.length) {
      throw buildServiceError(400, "One or more specified users do not exist");
    }

    const now = new Date();
    const memberOids = newMembersToAdd.map(
      (id) => new mongoose.Types.ObjectId(id),
    );
    const metaDocs = memberOids.map((mOid) => ({
      user: mOid,
      role: "GROUP_MEMBER",
      joinedAt: now,
    }));

    const updated = await Conversation.findOneAndUpdate(
      {
        _id: groupId,
        type: "GROUP",
        __v: group.__v,
        participants: { $nin: memberOids },
        participantsMeta: {
          $elemMatch: { user: userOid, role: "GROUP_ADMIN" },
        },
        $expr: {
          $lte: [
            { $add: [{ $size: "$participants" }, newMembersToAdd.length] },
            maxGroupSize,
          ],
        },
      },
      {
        $push: {
          participants: { $each: memberOids },
          participantsMeta: { $each: metaDocs },
        },
        $inc: { __v: 1 },
      },
      { returnDocument: "after" },
    );

    if (updated) {
      const populatedGroup = await populateGroupById(groupId);
      emitGroupEvent(
        io,
        updated.participants,
        "groupMemberAdded",
        (viewerId) => ({
          group: sanitizeGroupForViewer(populatedGroup, viewerId),
          addedMembers: newMembersToAdd,
        }),
      );
      return {
        addedCount: newMembersToAdd.length,
        group: sanitizeGroupForViewer(populatedGroup, userId),
      };
    }
  }

  throw buildServiceError(
    409,
    "Group membership was modified concurrently; please try again",
  );
};

export const removeMemberService = async ({
  io,
  adminId,
  groupId,
  memberToRemoveId,
}) => {
  const adminOid = new mongoose.Types.ObjectId(adminId.toString());
  const targetOid = new mongoose.Types.ObjectId(memberToRemoveId.toString());

  for (let attempt = 0; attempt < MAX_CONFLICT_RETRIES; attempt++) {
    const group = await Conversation.findOne({ _id: groupId, type: "GROUP" });
    if (!group) throw buildServiceError(404, "Group not found");

    if (!isUserAdmin(group, adminId)) {
      throw buildServiceError(
        403,
        "Only group administrators can remove members",
      );
    }

    const isMember = group.participants.some(
      (p) => p.toString() === memberToRemoveId.toString(),
    );
    if (!isMember) {
      throw buildServiceError(404, "User is not a member of this group");
    }

    const targetMeta = group.participantsMeta.find(
      (p) => p.user?.toString() === memberToRemoveId.toString(),
    );
    if (targetMeta?.role === "GROUP_ADMIN") {
      const adminCount = group.participantsMeta.filter(
        (p) => p.role === "GROUP_ADMIN",
      ).length;
      if (adminCount <= 1) {
        throw buildServiceError(
          400,
          "Cannot remove the last remaining administrator",
        );
      }
    }

    const updated = await Conversation.findOneAndUpdate(
      {
        _id: groupId,
        type: "GROUP",
        __v: group.__v,
        participants: targetOid,
        participantsMeta: {
          $elemMatch: { user: adminOid, role: "GROUP_ADMIN" },
        },
      },
      {
        $pull: {
          participants: targetOid,
          participantsMeta: { user: targetOid },
        },
        $inc: { __v: 1 },
      },
      { returnDocument: "after" },
    );

    if (updated) {
      const populatedGroup = await populateGroupById(groupId);
      evictUserFromGroupRoom(io, memberToRemoveId, groupId);
      io?.to(`user:${memberToRemoveId}`).emit("removedFromGroup", { groupId });

      emitGroupEvent(
        io,
        updated.participants,
        "groupMemberRemoved",
        (viewerId) => ({
          group: sanitizeGroupForViewer(populatedGroup, viewerId),
          removedUserId: memberToRemoveId,
        }),
      );

      return sanitizeGroupForViewer(populatedGroup, adminId);
    }
  }

  throw buildServiceError(
    409,
    "Group membership changed concurrently; please retry",
  );
};

export const updateMemberRoleService = async ({
  io,
  adminId,
  groupId,
  targetUserId,
  role,
}) => {
  if (!["GROUP_ADMIN", "GROUP_MEMBER"].includes(role)) {
    throw buildServiceError(
      400,
      "Role must be 'GROUP_ADMIN' or 'GROUP_MEMBER'",
    );
  }
  if (adminId.toString() === targetUserId.toString()) {
    throw buildServiceError(
      400,
      "You cannot change your own administrative role",
    );
  }

  const adminOid = new mongoose.Types.ObjectId(adminId.toString());
  const targetOid = new mongoose.Types.ObjectId(targetUserId.toString());

  for (let attempt = 0; attempt < MAX_CONFLICT_RETRIES; attempt++) {
    const group = await Conversation.findOne({ _id: groupId, type: "GROUP" });
    if (!group) throw buildServiceError(404, "Group not found");

    if (!isUserAdmin(group, adminId)) {
      throw buildServiceError(
        403,
        "Only group administrators can modify member roles",
      );
    }

    const targetMeta = group.participantsMeta.find(
      (p) => p.user?.toString() === targetUserId.toString(),
    );
    if (!targetMeta) {
      throw buildServiceError(404, "User is not a member of this group");
    }

    if (role === "GROUP_MEMBER" && targetMeta.role === "GROUP_ADMIN") {
      const adminCount = group.participantsMeta.filter(
        (p) => p.role === "GROUP_ADMIN",
      ).length;
      if (adminCount <= 1) {
        throw buildServiceError(
          400,
          "Cannot demote the last remaining administrator",
        );
      }
    }

    const updated = await Conversation.findOneAndUpdate(
      {
        _id: groupId,
        type: "GROUP",
        __v: group.__v,
        participants: targetOid,
        participantsMeta: {
          $elemMatch: { user: adminOid, role: "GROUP_ADMIN" },
        },
      },
      {
        $set: { "participantsMeta.$[target].role": role },
        $inc: { __v: 1 },
      },
      {
        arrayFilters: [{ "target.user": targetOid }],
        returnDocument: "after",
      },
    );

    if (updated) {
      const populatedGroup = await populateGroupById(groupId);
      emitGroupEvent(
        io,
        updated.participants,
        "groupRoleUpdated",
        (viewerId) => ({
          group: sanitizeGroupForViewer(populatedGroup, viewerId),
          userId: targetUserId,
          newRole: role,
        }),
      );
      return sanitizeGroupForViewer(populatedGroup, adminId);
    }
  }

  throw buildServiceError(409, "Role update conflicted; please try again");
};

export const leaveGroupService = async ({ io, userId, groupId }) => {
  const userOid = new mongoose.Types.ObjectId(userId.toString());

  for (let attempt = 0; attempt < MAX_CONFLICT_RETRIES; attempt++) {
    const group = await Conversation.findOne({
      _id: groupId,
      type: "GROUP",
      participants: userOid,
    });
    if (!group) {
      throw buildServiceError(404, "Group not found or you are not a member");
    }

    const remainingParticipants = group.participants.filter(
      (p) => p.toString() !== userId.toString(),
    );

    if (remainingParticipants.length === 0) {
      const deleted = await Conversation.findOneAndDelete({
        _id: groupId,
        type: "GROUP",
        __v: group.__v,
        participants: [userOid],
      });
      if (deleted) {
        evictUserFromGroupRoom(io, userId, groupId);
        // Clean up group messages when the last participant leaves and the group is deleted
        await Message.deleteMany({ conversationId: groupId });
        return;
      }
      continue;
    }

    const userMeta = group.participantsMeta.find(
      (p) => p.user?.toString() === userId.toString(),
    );
    const wasAdmin = userMeta?.role === "GROUP_ADMIN";
    const remainingMeta = group.participantsMeta
      .filter((p) => p.user?.toString() !== userId.toString())
      .map((m) => ({ ...m.toObject() }));

    const remainingAdmins = remainingMeta.filter(
      (m) => m.role === "GROUP_ADMIN",
    );
    if (wasAdmin && remainingAdmins.length === 0 && remainingMeta.length > 0) {
      remainingMeta[0].role = "GROUP_ADMIN";
    }

    const updated = await Conversation.findOneAndUpdate(
      {
        _id: groupId,
        type: "GROUP",
        __v: group.__v,
        participants: userOid,
      },
      {
        $set: {
          participants: remainingParticipants,
          participantsMeta: remainingMeta,
        },
        $inc: { __v: 1 },
      },
      { returnDocument: "after" },
    );

    if (updated) {
      evictUserFromGroupRoom(io, userId, groupId);
      const populatedGroup = await populateGroupById(groupId);
      emitGroupEvent(
        io,
        updated.participants,
        "groupMemberRemoved",
        (viewerId) => ({
          group: sanitizeGroupForViewer(populatedGroup, viewerId),
          removedUserId: userId,
        }),
      );
      return;
    }
  }

  throw buildServiceError(
    409,
    "Group membership changed concurrently while leaving; please retry",
  );
};

export const getUserConversationsService = async (userId) => {
  const userOid = new mongoose.Types.ObjectId(userId.toString());
  const conversations = await Conversation.find({ participants: userOid })
    .populate("participants", PARTICIPANT_PUBLIC_FIELDS)
    .populate("lastMessage")
    .sort({ updatedAt: -1 })
    .lean();

  const groupIds = conversations
    .filter((c) => c.type === "GROUP")
    .map((c) => c._id);

  const groupUnreadMap = new Map();
  if (groupIds.length > 0) {
    const groupUnreadAgg = await Message.aggregate([
      {
        $match: {
          conversationId: { $in: groupIds },
          senderId: { $ne: userOid },
          "readMetadata.userId": { $ne: userOid },
          $or: [
            { recipientIds: userOid },
            { recipientIds: { $exists: false } },
            { recipientIds: { $size: 0 } },
          ],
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

  return conversations.map((conv) => ({
    ...conv,
    unreadCount: groupUnreadMap.get(conv._id.toString()) || 0,
    participants: conv.participants.map((p) =>
      sanitizeUserForViewer(p, userId),
    ),
  }));
};

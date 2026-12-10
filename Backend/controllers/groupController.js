import { io } from "../socket/socket.js";
import {
  createGroupService,
  getGroupDetailsService,
  updateGroupService,
  addMembersService,
  removeMemberService,
  updateMemberRoleService,
  leaveGroupService,
  getUserConversationsService,
} from "../services/groupService.js";

const handleGroupError = (res, err, logLabel) => {
  if (err?.statusCode && err.statusCode < 500) {
    return res.status(err.statusCode).json({
      success: false,
      message: err.message,
    });
  }
  console.error(`${logLabel} error:`, err);
  return res
    .status(500)
    .json({ success: false, message: "Internal server error" });
};

export const createGroup = async (req, res) => {
  try {
    const group = await createGroupService({
      io,
      creatorId: req.id,
      groupName: req.body?.groupName,
      groupDescription: req.body?.groupDescription,
      members: req.body?.members,
      groupPhoto: req.body?.groupPhoto,
    });
    return res.status(201).json({
      success: true,
      message: "Group created successfully",
      group,
    });
  } catch (error) {
    return handleGroupError(res, error, "createGroup");
  }
};

export const getGroupDetails = async (req, res) => {
  try {
    const group = await getGroupDetailsService({
      userId: req.id,
      groupId: req.params.id,
    });
    return res.status(200).json({
      success: true,
      group,
    });
  } catch (error) {
    return handleGroupError(res, error, "getGroupDetails");
  }
};

export const updateGroup = async (req, res) => {
  try {
    const group = await updateGroupService({
      io,
      userId: req.id,
      groupId: req.params.id,
      groupName: req.body?.groupName,
      groupDescription: req.body?.groupDescription,
      groupPhoto: req.body?.groupPhoto,
    });
    return res.status(200).json({
      success: true,
      message: "Group updated successfully",
      group,
    });
  } catch (error) {
    return handleGroupError(res, error, "updateGroup");
  }
};

export const addMembers = async (req, res) => {
  try {
    const result = await addMembersService({
      io,
      userId: req.id,
      groupId: req.params.id,
      members: req.body?.members,
    });
    return res.status(200).json({
      success: true,
      message: `${result.addedCount} member(s) added successfully`,
      group: result.group,
    });
  } catch (error) {
    return handleGroupError(res, error, "addMembers");
  }
};

export const removeMember = async (req, res) => {
  try {
    const group = await removeMemberService({
      io,
      adminId: req.id,
      groupId: req.params.id,
      memberToRemoveId: req.params.userId,
    });
    return res.status(200).json({
      success: true,
      message: "Member removed successfully",
      group,
    });
  } catch (error) {
    return handleGroupError(res, error, "removeMember");
  }
};

export const updateMemberRole = async (req, res) => {
  try {
    const group = await updateMemberRoleService({
      io,
      adminId: req.id,
      groupId: req.params.id,
      targetUserId: req.params.userId,
      role: req.body?.role,
    });
    return res.status(200).json({
      success: true,
      message: `User role updated to ${req.body.role}`,
      group,
    });
  } catch (error) {
    return handleGroupError(res, error, "updateMemberRole");
  }
};

export const leaveGroup = async (req, res) => {
  try {
    await leaveGroupService({
      io,
      userId: req.id,
      groupId: req.params.id,
    });
    return res.status(200).json({
      success: true,
      message: "You have left the group",
    });
  } catch (error) {
    return handleGroupError(res, error, "leaveGroup");
  }
};

export const getUserConversations = async (req, res) => {
  try {
    const conversations = await getUserConversationsService(req.id);
    return res.status(200).json({
      success: true,
      conversations,
    });
  } catch (error) {
    return handleGroupError(res, error, "getUserConversations");
  }
};

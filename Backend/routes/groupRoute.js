import express from "express";
import {
  createGroup,
  getGroupDetails,
  updateGroup,
  addMembers,
  removeMember,
  updateMemberRole,
  leaveGroup,
  getUserConversations,
} from "../controllers/groupController.js";
import isAuthenticated from "../middleware/isAuthenticated.js";
import {
  validate,
  createGroupSchema,
  updateGroupSchema,
  addMembersSchema,
  updateMemberRoleSchema,
  validateObjectIdParam,
} from "../middleware/validator.js";

const router = express.Router();

// List user conversations (both direct and group)
router.route("/conversations").get(isAuthenticated, getUserConversations);

// Create group
router
  .route("/")
  .post(isAuthenticated, validate({ body: createGroupSchema }), createGroup);

// Get and update group details
router
  .route("/:id")
  .get(isAuthenticated, validateObjectIdParam("id"), getGroupDetails)
  .put(
    isAuthenticated,
    validateObjectIdParam("id"),
    validate({ body: updateGroupSchema }),
    updateGroup
  );

// Add members
router
  .route("/:id/members")
  .post(
    isAuthenticated,
    validateObjectIdParam("id"),
    validate({ body: addMembersSchema }),
    addMembers
  );

// Remove member
router
  .route("/:id/members/:userId")
  .delete(
    isAuthenticated,
    validateObjectIdParam("id"),
    validateObjectIdParam("userId"),
    removeMember
  );

// Update member role
router
  .route("/:id/members/:userId/role")
  .put(
    isAuthenticated,
    validateObjectIdParam("id"),
    validateObjectIdParam("userId"),
    validate({ body: updateMemberRoleSchema }),
    updateMemberRole
  );

// Leave group
router
  .route("/:id/leave")
  .post(isAuthenticated, validateObjectIdParam("id"), leaveGroup);

export default router;


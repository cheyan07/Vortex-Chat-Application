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
  groupCreateLimiter,
  groupManageLimiter,
} from "../middleware/rateLimiter.js";
import {
  validate,
  createGroupSchema,
  updateGroupSchema,
  addMembersSchema,
  updateMemberRoleSchema,
  validateObjectIdParam,
} from "../middleware/validator.js";

const router = express.Router();

router.route("/conversations").get(isAuthenticated, getUserConversations);

router
  .route("/")
  .post(
    isAuthenticated,
    groupCreateLimiter,
    validate({ body: createGroupSchema }),
    createGroup,
  );

router
  .route("/:id")
  .get(isAuthenticated, validateObjectIdParam("id"), getGroupDetails)
  .put(
    isAuthenticated,
    groupManageLimiter,
    validateObjectIdParam("id"),
    validate({ body: updateGroupSchema }),
    updateGroup,
  );

router
  .route("/:id/members")
  .post(
    isAuthenticated,
    groupManageLimiter,
    validateObjectIdParam("id"),
    validate({ body: addMembersSchema }),
    addMembers,
  );

router
  .route("/:id/members/:userId")
  .delete(
    isAuthenticated,
    groupManageLimiter,
    validateObjectIdParam("id"),
    validateObjectIdParam("userId"),
    removeMember,
  );

router
  .route("/:id/members/:userId/role")
  .put(
    isAuthenticated,
    groupManageLimiter,
    validateObjectIdParam("id"),
    validateObjectIdParam("userId"),
    validate({ body: updateMemberRoleSchema }),
    updateMemberRole,
  );

router
  .route("/:id/leave")
  .post(
    isAuthenticated,
    groupManageLimiter,
    validateObjectIdParam("id"),
    leaveGroup,
  );

export default router;

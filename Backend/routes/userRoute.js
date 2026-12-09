import express from "express";
import {
  getOtherUsers,
  getProfile,
  login,
  logout,
  register,
  updateProfileVisibility,
  updatePhotoVisibility,
  uploadProfilePhoto,
  deleteProfilePhoto,
} from "../controllers/userController.js";
import isAuthenticated from "../middleware/isAuthenticated.js";
import { authLimiter } from "../middleware/rateLimiter.js";
import { uploadImage, verifyImageSignature } from "../middleware/upload.js";
import {
  validate,
  registerSchema,
  loginSchema,
  updateVisibilitySchema,
  paginationQuerySchema,
} from "../middleware/validator.js";

const router = express.Router();

router
  .route("/register")
  .post(authLimiter, validate({ body: registerSchema }), register);
router
  .route("/login")
  .post(authLimiter, validate({ body: loginSchema }), login);
router.route("/logout").post(logout);
router.route("/profile").get(isAuthenticated, getProfile);
router
  .route("/")
  .get(
    isAuthenticated,
    validate({ query: paginationQuerySchema }),
    getOtherUsers,
  );

router
  .route("/profile-photo")
  .post(
    isAuthenticated,
    uploadImage.single("image"),
    verifyImageSignature,
    uploadProfilePhoto,
  )
  .delete(isAuthenticated, deleteProfilePhoto);

router
  .route("/profile-visibility")
  .put(
    isAuthenticated,
    validate({ body: updateVisibilitySchema }),
    updateProfileVisibility,
  );

router
  .route("/profile-photo/visibility")
  .put(
    isAuthenticated,
    validate({ body: updateVisibilitySchema }),
    updatePhotoVisibility,
  );

export default router;

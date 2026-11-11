import express from "express";
import {
  getOtherUsers,
  getProfile,
  login,
  logout,
  register,
  updatePhotoVisibility,
  uploadProfilePhoto,
  deleteProfilePhoto,
  uploadWallpaper,
  deleteWallpaper,
  updateTheme,
} from "../controllers/userController.js";
import isAuthenticated from "../middleware/isAuthenticated.js";
import { authLimiter } from "../middleware/rateLimiter.js";
import { uploadImage } from "../middleware/upload.js";
import {
  validate,
  registerSchema,
  loginSchema,
  updateVisibilitySchema,
  updateThemeSchema,
  paginationQuerySchema,
} from "../middleware/validator.js";

const router = express.Router();

router.route("/register").post(authLimiter, validate({ body: registerSchema }), register);
router.route("/login").post(authLimiter, validate({ body: loginSchema }), login);
router.route("/logout").post(logout).get(logout);
router.route("/profile").get(isAuthenticated, getProfile);
router.route("/").get(isAuthenticated, validate({ query: paginationQuerySchema }), getOtherUsers);

router
  .route("/profile-photo")
  .post(isAuthenticated, uploadImage.single("image"), uploadProfilePhoto)
  .delete(isAuthenticated, deleteProfilePhoto);

router
  .route("/profile-photo/visibility")
  .put(isAuthenticated, validate({ body: updateVisibilitySchema }), updatePhotoVisibility);

router
  .route("/wallpaper")
  .post(isAuthenticated, uploadImage.single("image"), uploadWallpaper)
  .delete(isAuthenticated, deleteWallpaper);

router
  .route("/theme")
  .put(isAuthenticated, validate({ body: updateThemeSchema }), updateTheme);

export default router;

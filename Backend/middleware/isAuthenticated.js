import jwt from "jsonwebtoken";
import { env } from "../config/env.js";

const isAuthenticated = async (req, res, next) => {
  try {
    let token = req.cookies?.token;

    // Also support Authorization header Bearer token for API / mobile clients / testing
    if (!token && req.headers?.authorization?.startsWith("Bearer ")) {
      token = req.headers.authorization.split(" ")[1];
    }

    if (!token) {
      return res.status(401).json({
        success: false,
        message: "Please login again! Authentication token is missing.",
      });
    }

    const decoded = jwt.verify(token, env.JWT_SECRET_KEY);

    if (!decoded || !decoded.userId) {
      return res.status(401).json({
        success: false,
        message: "Invalid or expired token.",
      });
    }

    req.id = decoded.userId;
    req.token = token;
    next();
  } catch (error) {
    if (error.name === "TokenExpiredError") {
      return res.status(401).json({
        success: false,
        message: "Session expired, please login again.",
      });
    }
    return res.status(401).json({
      success: false,
      message: "Authentication failed. Invalid token.",
    });
  }
};

export default isAuthenticated;

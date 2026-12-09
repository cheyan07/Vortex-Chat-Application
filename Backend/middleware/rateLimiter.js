import rateLimit from "express-rate-limit";

const createLimiter = (max, message) =>
  rateLimit({
    windowMs: 15 * 60 * 1000,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => process.env.NODE_ENV === "test",
    message: { success: false, message },
  });

export const authLimiter = createLimiter(
  30,
  "Too many authentication attempts from this IP, please try again after 15 minutes.",
);

export const apiLimiter = createLimiter(
  500,
  "Too many requests, please slow down.",
);

import crypto from "crypto";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import User from "../models/userModel.js";
import RevokedSession from "../models/revokedSessionModel.js";
import { isDatabaseConnected } from "../config/database.js";

const JWT_ALGORITHM = "HS256";
const JWT_EXPIRES_IN = "1d";
const TOKEN_TTL_MS = 24 * 60 * 60 * 1000;

// In-memory cache of revoked session IDs (expires alongside token lifetime)
const revokedSessionCache = new Map();

const cleanupRevokedCache = () => {
  const now = Date.now();
  for (const [sid, expiresAt] of revokedSessionCache.entries()) {
    if (expiresAt <= now) {
      revokedSessionCache.delete(sid);
    }
  }
};

const cleanupTimer = setInterval(cleanupRevokedCache, 60 * 1000);
cleanupTimer.unref?.();

export const stopSessionCleanup = () => {
  clearInterval(cleanupTimer);
  revokedSessionCache.clear();
};

export const fallbackSessionIdFromToken = (token) =>
  crypto.createHash("sha256").update(token).digest("hex").slice(0, 24);

export const signSessionToken = (user) => {
  const sid = crypto.randomUUID();
  const tokenVersion = user?.tokenVersion ?? 0;
  const token = jwt.sign(
    {
      userId: user._id.toString(),
      sid,
      tv: tokenVersion,
    },
    env.JWT_SECRET_KEY,
    {
      algorithm: JWT_ALGORITHM,
      expiresIn: JWT_EXPIRES_IN,
    },
  );
  return { token, sid, tokenVersion };
};

/**
 * Enforces strict Cookie > Authorization Bearer > handshake auth precedence.
 * Rejects falling back when a cookie token exists, and rejects malformed Bearer headers.
 */
export const extractAuthToken = ({
  cookieToken = null,
  authHeader = null,
  handshakeAuthToken = null,
} = {}) => {
  if (typeof cookieToken === "string" && cookieToken.trim().length > 0) {
    return {
      token: cookieToken.trim(),
      source: "cookie",
      malformedHeader: false,
    };
  }

  if (typeof authHeader === "string" && authHeader.trim().length > 0) {
    const match = authHeader.trim().match(/^Bearer\s+([^\s]+)$/i);
    if (!match || !match[1]) {
      return { token: null, source: "header", malformedHeader: true };
    }
    return { token: match[1], source: "header", malformedHeader: false };
  }

  if (
    typeof handshakeAuthToken === "string" &&
    handshakeAuthToken.trim().length > 0
  ) {
    return {
      token: handshakeAuthToken.trim(),
      source: "handshake",
      malformedHeader: false,
    };
  }

  return { token: null, source: null, malformedHeader: false };
};

export const isSessionRevoked = async (sid) => {
  if (!sid) return false;
  const cachedExpiry = revokedSessionCache.get(sid);
  if (cachedExpiry && cachedExpiry > Date.now()) {
    return true;
  }
  if (!isDatabaseConnected()) return false;
  const record = await RevokedSession.exists({ sid });
  if (record) {
    revokedSessionCache.set(sid, Date.now() + TOKEN_TTL_MS);
    return true;
  }
  return false;
};

export const revokeSessionFromToken = async (token) => {
  if (!token || typeof token !== "string") return null;

  let decoded;
  try {
    decoded = jwt.verify(token, env.JWT_SECRET_KEY, {
      algorithms: [JWT_ALGORITHM],
      ignoreExpiration: true,
    });
  } catch {
    return null;
  }

  if (!decoded?.userId) return null;

  const sid = decoded.sid || fallbackSessionIdFromToken(token);
  const expMs = decoded.exp ? decoded.exp * 1000 : Date.now() + TOKEN_TTL_MS;
  const expiresAt = new Date(Math.max(Date.now() + 60_000, expMs));

  revokedSessionCache.set(sid, expiresAt.getTime());

  if (isDatabaseConnected()) {
    await RevokedSession.updateOne(
      { sid },
      { $setOnInsert: { sid, userId: decoded.userId, expiresAt } },
      { upsert: true },
    ).catch((err) => {
      if (err?.code !== 11000) {
        console.error("Failed to record revoked session:", err.message);
      }
    });
  }

  return { sid, userId: decoded.userId.toString() };
};

export const createAuthError = (code, message) => {
  const err = new Error(message);
  err.code = code;
  err.statusCode = 401;
  return err;
};

export const verifyActiveSessionToken = async (token) => {
  if (!token) {
    throw createAuthError(
      "TOKEN_MISSING",
      "Please login again! Authentication token is missing.",
    );
  }

  let decoded;
  try {
    decoded = jwt.verify(token, env.JWT_SECRET_KEY, {
      algorithms: [JWT_ALGORITHM],
    });
  } catch (err) {
    if (err?.name === "TokenExpiredError") {
      throw createAuthError(
        "TOKEN_EXPIRED",
        "Session expired, please login again.",
      );
    }
    throw createAuthError(
      "INVALID_TOKEN",
      "Authentication failed. Invalid token.",
    );
  }

  if (!decoded || !decoded.userId) {
    throw createAuthError("INVALID_TOKEN", "Invalid token payload.");
  }

  const sid = decoded.sid || fallbackSessionIdFromToken(token);

  if (await isSessionRevoked(sid)) {
    throw createAuthError(
      "SESSION_REVOKED",
      "Session has been logged out. Please login again.",
    );
  }

  if (!isDatabaseConnected()) {
    const dbErr = new Error("Database is temporarily unavailable.");
    dbErr.code = "SERVICE_UNAVAILABLE";
    dbErr.statusCode = 503;
    throw dbErr;
  }

  const user = await User.findById(decoded.userId)
    .select(
      "_id userName fullName gender profilePhoto profilePhotoVisibility profileVisibility tokenVersion",
    )
    .lean();

  if (!user) {
    throw createAuthError(
      "USER_NOT_FOUND",
      "Account no longer exists. Please login again.",
    );
  }

  const currentVersion = user.tokenVersion ?? 0;
  const tokenVersion = decoded.tv ?? 0;
  if (tokenVersion !== currentVersion) {
    throw createAuthError(
      "SESSION_INVALIDATED",
      "Session expired or invalidated. Please login again.",
    );
  }

  return { user, decoded, sid };
};

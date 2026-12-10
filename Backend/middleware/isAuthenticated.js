import {
  extractAuthToken,
  verifyActiveSessionToken,
} from "../services/sessionService.js";
import { sanitizeUserForViewer } from "../utils/sanitizeUser.js";

const isAuthenticated = async (req, res, next) => {
  try {
    const { token, malformedHeader } = extractAuthToken({
      cookieToken: req.cookies?.token,
      authHeader: req.headers?.authorization,
    });

    if (malformedHeader) {
      return res.status(401).json({
        success: false,
        code: "INVALID_AUTH_HEADER",
        message: "Malformed Authorization header.",
      });
    }

    const { user, decoded, sid } = await verifyActiveSessionToken(token);

    req.id = user._id.toString();
    req.token = token;
    req.sessionId = sid;
    req.tokenExp = decoded.exp || null;
    req.user = sanitizeUserForViewer(user, user._id);
    next();
  } catch (error) {
    const statusCode = error?.statusCode || 401;
    return res.status(statusCode).json({
      success: false,
      code: error?.code || "UNAUTHORIZED",
      message: error?.message || "Authentication failed.",
    });
  }
};

export default isAuthenticated;

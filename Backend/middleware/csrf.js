import crypto from "crypto";
import { env, getCookieOptions, isAllowedOrigin } from "../config/env.js";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);
const AUTH_ENTRYPOINT_PATHS = new Set([
  "/api/v1/user/login",
  "/api/v1/user/register",
]);

const getSessionBinding = (jwtToken) => {
  if (!jwtToken || typeof jwtToken !== "string") {
    return "anon";
  }
  return crypto
    .createHash("sha256")
    .update(jwtToken)
    .digest("hex")
    .slice(0, 24);
};

const signCsrfNonce = (nonce, binding) => {
  return crypto
    .createHmac("sha256", env.JWT_SECRET_KEY)
    .update(`csrf:${nonce}:${binding}`)
    .digest("hex")
    .slice(0, 32);
};

/**
 * Generate a cryptographically random, HMAC-bound CSRF token.
 * Binding to the user's JWT session prevents double-submit cookie injection.
 */
export const generateCsrfToken = (jwtToken = null) => {
  const nonce = crypto.randomBytes(24).toString("hex");
  const binding = getSessionBinding(jwtToken);
  const sig = signCsrfNonce(nonce, binding);
  return `${nonce}.${sig}`;
};

/**
 * Validate a signed CSRF token against the current session binding.
 */
export const verifyCsrfTokenSignature = (token, jwtToken = null) => {
  if (!token || typeof token !== "string") return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [nonce, sig] = parts;
  if (!/^[0-9a-f]{48}$/i.test(nonce) || !/^[0-9a-f]{32}$/i.test(sig)) {
    return false;
  }

  const expectedSig = signCsrfNonce(nonce, getSessionBinding(jwtToken));
  const sigBuf = Buffer.from(sig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  return (
    sigBuf.length === expectedBuf.length &&
    crypto.timingSafeEqual(sigBuf, expectedBuf)
  );
};

const parseRefererOrigin = (referer) => {
  if (!referer) return null;
  try {
    return new URL(referer).origin;
  } catch {
    return "invalid";
  }
};

/**
 * Attach CSRF cookie to safe read-only responses if missing or bound to an older session.
 */
export const ensureCsrfCookie = (req, res, next) => {
  if (!SAFE_METHODS.has(req.method)) {
    return next();
  }

  const jwtToken = req.cookies?.token || null;
  const existing = req.cookies?.vortex_csrf_token;

  if (!existing || !verifyCsrfTokenSignature(existing, jwtToken)) {
    const token = generateCsrfToken(jwtToken);
    req.cookies = req.cookies || {};
    req.cookies.vortex_csrf_token = token;
    res.cookie(
      "vortex_csrf_token",
      token,
      getCookieOptions({ httpOnly: false }),
    );
  }
  next();
};

/**
 * CSRF Protection Middleware
 * - Validates Origin, Referer, and Sec-Fetch-Site for state-changing requests (POST, PUT, PATCH, DELETE)
 * - Validates session-bound double-submit CSRF token for cookie-authenticated requests
 */
export const csrfProtection = (req, res, next) => {
  if (SAFE_METHODS.has(req.method)) {
    return next();
  }

  // 1. Origin header verification
  const origin = req.headers.origin;
  if (origin && !isAllowedOrigin(origin)) {
    return res.status(403).json({
      success: false,
      message: `Cross-site request blocked: Origin '${origin}' is not authorized.`,
    });
  }

  // 2. Referer fallback verification when Origin is absent
  if (!origin && req.headers.referer) {
    const refererOrigin = parseRefererOrigin(req.headers.referer);
    if (refererOrigin === "invalid" || !isAllowedOrigin(refererOrigin)) {
      return res.status(403).json({
        success: false,
        message: "Cross-site request blocked: Referer is not authorized.",
      });
    }
  }

  // 3. Sec-Fetch-Site validation (defense-in-depth)
  const secFetchSite = req.headers["sec-fetch-site"];
  if (secFetchSite === "cross-site" && (!origin || !isAllowedOrigin(origin))) {
    return res.status(403).json({
      success: false,
      message: "Cross-site request blocked by Sec-Fetch-Site policy.",
    });
  }

  // 4. Exempt public onboarding routes that establish initial session
  const requestPath = (req.originalUrl || req.path || "")
    .split("?")[0]
    .replace(/\/+$/, "");
  if (AUTH_ENTRYPOINT_PATHS.has(requestPath)) {
    return next();
  }

  // Non-cookie Authorization Bearer requests are not susceptible to ambient cookie CSRF
  const hasAuthHeader = req.headers.authorization?.startsWith("Bearer ");
  const cookieJwt = req.cookies?.token;
  const hasCookieToken = Boolean(cookieJwt);

  if (hasAuthHeader && !hasCookieToken) {
    return next();
  }

  // 5. Enforce signed double-submit CSRF token on cookie-authenticated mutations
  if (hasCookieToken) {
    if (!req.cookies?.vortex_csrf_token && req.headers?.cookie) {
      const match = req.headers.cookie.match(
        /(?:^|;\s*)vortex_csrf_token=([^;]+)/,
      );
      if (match && match[1]) {
        req.cookies = req.cookies || {};
        req.cookies.vortex_csrf_token = decodeURIComponent(match[1].trim());
      }
    }

    const clientToken =
      req.headers["x-csrf-token"] || req.headers["x-xsrf-token"];
    const cookieToken = req.cookies?.vortex_csrf_token;

    if (!clientToken || !cookieToken) {
      return res.status(403).json({
        success: false,
        message: "CSRF token missing. Please refresh or log in again.",
      });
    }

    const clientBuf = Buffer.from(String(clientToken));
    const cookieBuf = Buffer.from(String(cookieToken));

    if (
      clientBuf.length !== cookieBuf.length ||
      !crypto.timingSafeEqual(clientBuf, cookieBuf) ||
      !verifyCsrfTokenSignature(cookieToken, cookieJwt)
    ) {
      return res.status(403).json({
        success: false,
        message: "Invalid CSRF token. Request rejected.",
      });
    }
  }

  next();
};

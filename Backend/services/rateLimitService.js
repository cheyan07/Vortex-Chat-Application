import RateLimitBucket from "../models/rateLimitModel.js";

const MINUTE_MS = 60 * 1000;
const FIFTEEN_MINUTES_MS = 15 * MINUTE_MS;
const HOUR_MS = 60 * MINUTE_MS;
const MAX_MEMORY_BUCKETS = 50_000;

const memoryBuckets = new Map();

const cleanupExpiredMemoryBuckets = () => {
  const now = Date.now();
  for (const [key, entry] of memoryBuckets.entries()) {
    if (entry.resetAt <= now) {
      memoryBuckets.delete(key);
    }
  }
  if (memoryBuckets.size > MAX_MEMORY_BUCKETS) {
    const excess = memoryBuckets.size - MAX_MEMORY_BUCKETS;
    const keys = memoryBuckets.keys();
    for (let i = 0; i < excess; i++) {
      const next = keys.next();
      if (next.done) break;
      memoryBuckets.delete(next.value);
    }
  }
};

const cleanupInterval = setInterval(cleanupExpiredMemoryBuckets, MINUTE_MS);
cleanupInterval.unref?.();

export const stopRateLimitCleanup = () => {
  clearInterval(cleanupInterval);
  memoryBuckets.clear();
};

export const resetAllRateLimitsForTesting = async () => {
  memoryBuckets.clear();
  if (process.env.NODE_ENV === "test") {
    await RateLimitBucket.deleteMany({});
  }
};

const isRateLimitBypassed = () => process.env.DISABLE_RATE_LIMIT === "true";

export const getClientIp = (req) =>
  req?.ip || req?.socket?.remoteAddress || req?.handshake?.address || "unknown";

export const consumeMemoryQuota = (namespace, identifier, max, windowMs) => {
  const now = Date.now();
  if (isRateLimitBypassed()) {
    return {
      allowed: true,
      limit: max,
      remaining: max,
      retryAfterSeconds: 0,
      resetAtMs: now + windowMs,
    };
  }

  const bucketKey = `${namespace}:${identifier}`;
  let entry = memoryBuckets.get(bucketKey);

  if (!entry || entry.resetAt <= now) {
    if (!entry && memoryBuckets.size >= MAX_MEMORY_BUCKETS) {
      cleanupExpiredMemoryBuckets();
    }
    entry = { count: 0, resetAt: now + windowMs };
    memoryBuckets.set(bucketKey, entry);
  }

  if (entry.count >= max) {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((entry.resetAt - now) / 1000),
    );
    return {
      allowed: false,
      limit: max,
      remaining: 0,
      retryAfterSeconds,
      resetAtMs: entry.resetAt,
    };
  }

  entry.count += 1;
  return {
    allowed: true,
    limit: max,
    remaining: Math.max(0, max - entry.count),
    retryAfterSeconds: 0,
    resetAtMs: entry.resetAt,
  };
};

const sendRateLimitResponse = (res, message, result) => {
  res.setHeader("RateLimit-Limit", String(result.limit));
  res.setHeader("RateLimit-Remaining", "0");
  res.setHeader("RateLimit-Reset", String(result.retryAfterSeconds));
  res.setHeader("Retry-After", String(result.retryAfterSeconds));
  return res.status(429).json({
    success: false,
    code: "RATE_LIMITED",
    retryAfter: result.retryAfterSeconds,
    message,
  });
};

const attachRateLimitHeaders = (res, result) => {
  res.setHeader("RateLimit-Limit", String(result.limit));
  res.setHeader("RateLimit-Remaining", String(result.remaining));
  res.setHeader(
    "RateLimit-Reset",
    String(Math.max(1, Math.ceil((result.resetAtMs - Date.now()) / 1000))),
  );
};

export const createUserRateLimiter = ({
  namespace,
  max,
  windowMs,
  message = "Too many requests, please try again later.",
}) => {
  return (req, res, next) => {
    const key = req.id ? req.id.toString() : `ip:${getClientIp(req)}`;
    const result = consumeMemoryQuota(namespace, key, max, windowMs);
    if (!result.allowed) {
      return sendRateLimitResponse(res, message, result);
    }
    attachRateLimitHeaders(res, result);
    next();
  };
};

export const createIpRateLimiter = ({
  namespace,
  max,
  windowMs,
  message = "Too many requests, please slow down.",
}) => {
  return (req, res, next) => {
    const key = getClientIp(req);
    const result = consumeMemoryQuota(namespace, key, max, windowMs);
    if (!result.allowed) {
      return sendRateLimitResponse(res, message, result);
    }
    attachRateLimitHeaders(res, result);
    next();
  };
};

// Shared reaction quota across both REST and Socket.IO
export const consumeReactionQuota = (userId) =>
  consumeMemoryQuota("reaction", userId.toString(), 30, MINUTE_MS);

// Shared delivery & read receipt quotas across both HTTP and Socket.IO
export const consumeDeliveryReceiptQuota = (userId) =>
  consumeMemoryQuota("receipt_delivered", userId.toString(), 60, MINUTE_MS);

export const consumeReadReceiptQuota = (userId) =>
  consumeMemoryQuota("receipt_read", userId.toString(), 60, MINUTE_MS);

// Send message quota checked cleanly so valid idempotent retries are not penalized
export const consumeSendMessageQuota = (userId) =>
  consumeMemoryQuota("send_message", userId.toString(), 60, MINUTE_MS);

// HTTP Policies matching spec table
export const httpLimiters = {
  api: createIpRateLimiter({
    namespace: "http_api",
    max: 500,
    windowMs: FIFTEEN_MINUTES_MS,
    message: "Too many requests, please slow down.",
  }),
  register: createIpRateLimiter({
    namespace: "http_register",
    max: 5,
    windowMs: HOUR_MS,
    message:
      "Too many registration attempts from this IP, please try again later.",
  }),
  reaction: (req, res, next) => {
    const result = consumeReactionQuota(req.id);
    if (!result.allowed) {
      return sendRateLimitResponse(
        res,
        "Too many reaction updates, please slow down.",
        result,
      );
    }
    attachRateLimitHeaders(res, result);
    next();
  },
  groupCreate: createUserRateLimiter({
    namespace: "group_create",
    max: 5,
    windowMs: HOUR_MS,
    message: "Group creation limit reached, please try again later.",
  }),
  groupManage: createUserRateLimiter({
    namespace: "group_manage",
    max: 30,
    windowMs: MINUTE_MS,
    message: "Too many group membership or role changes, please slow down.",
  }),
  avatarUpload: createUserRateLimiter({
    namespace: "avatar_upload",
    max: 5,
    windowMs: HOUR_MS,
    message: "Too many profile photo uploads, please try again later.",
  }),
  userSearch: createUserRateLimiter({
    namespace: "user_search",
    max: 60,
    windowMs: MINUTE_MS,
    message: "Too many user search requests, please slow down.",
  }),
  messageHistory: createUserRateLimiter({
    namespace: "message_history",
    max: 60,
    windowMs: MINUTE_MS,
    message: "Too many message history requests, please slow down.",
  }),
  deliveryReceipt: (req, res, next) => {
    const result = consumeDeliveryReceiptQuota(req.id);
    if (!result.allowed) {
      return sendRateLimitResponse(
        res,
        "Too many delivery acknowledgements, please slow down.",
        result,
      );
    }
    attachRateLimitHeaders(res, result);
    next();
  },
  readReceipt: (req, res, next) => {
    const result = consumeReadReceiptQuota(req.id);
    if (!result.allowed) {
      return sendRateLimitResponse(
        res,
        "Too many read acknowledgements, please slow down.",
        result,
      );
    }
    attachRateLimitHeaders(res, result);
    next();
  },
};

// Socket.IO Policies (scoped primarily by authenticated userId)
export const SOCKET_POLICIES = {
  typing: { max: 20, windowMs: MINUTE_MS, label: "typing events" },
  markDelivered: {
    max: 60,
    windowMs: MINUTE_MS,
    label: "delivery acknowledgements",
  },
  markRead: { max: 60, windowMs: MINUTE_MS, label: "read acknowledgements" },
  reaction: { max: 30, windowMs: MINUTE_MS, label: "reaction updates" },
  room: { max: 30, windowMs: MINUTE_MS, label: "room operations" },
  getOnlineUsers: { max: 10, windowMs: MINUTE_MS, label: "presence refreshes" },
};

export const consumeSocketQuota = (eventKey, userId) => {
  if (eventKey === "reaction") {
    return consumeReactionQuota(userId);
  }
  if (eventKey === "markDelivered") {
    return consumeDeliveryReceiptQuota(userId);
  }
  if (eventKey === "markRead") {
    return consumeReadReceiptQuota(userId);
  }
  const policy = SOCKET_POLICIES[eventKey];
  if (!policy) {
    return { allowed: true, retryAfterSeconds: 0 };
  }
  return consumeMemoryQuota(
    `socket_${eventKey}`,
    userId.toString(),
    policy.max,
    policy.windowMs,
  );
};

export const consumeSocketConnectionQuota = (ip, userId) => {
  const ipRes = consumeMemoryQuota("socket_conn_ip", ip, 30, MINUTE_MS);
  if (!ipRes.allowed) return ipRes;
  if (userId) {
    return consumeMemoryQuota(
      "socket_conn_user",
      userId.toString(),
      30,
      MINUTE_MS,
    );
  }
  return ipRes;
};

// MongoDB-backed atomic login failure quota reservation
const atomicReserveBucket = async (scopeKey, max, windowMs) => {
  const now = Date.now();
  const windowIndex = Math.floor(now / windowMs);
  const bucketEnd = (windowIndex + 1) * windowMs;
  const fullKey = `${scopeKey}:${windowIndex}`;

  let doc;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      doc = await RateLimitBucket.findOneAndUpdate(
        { key: fullKey },
        {
          $inc: { count: 1 },
          $setOnInsert: { expiresAt: new Date(bucketEnd + 60_000) },
        },
        { upsert: true, returnDocument: "after" },
      );
      break;
    } catch (err) {
      if (err?.code === 11000 && attempt < 2) continue;
      throw err;
    }
  }

  if (doc.count > max) {
    await RateLimitBucket.updateOne(
      { key: fullKey, count: { $gt: 0 } },
      { $inc: { count: -1 } },
    ).catch(() => {});
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((bucketEnd - now) / 1000)),
      fullKey: null,
    };
  }

  return { allowed: true, retryAfterSeconds: 0, fullKey };
};

const releaseReservedBuckets = async (keys) => {
  if (!keys || keys.length === 0) return;
  await Promise.all(
    keys.map((fullKey) =>
      RateLimitBucket.updateOne(
        { key: fullKey, count: { $gt: 0 } },
        { $inc: { count: -1 } },
      ).catch(() => {}),
    ),
  );
};

export const reserveLoginAttemptQuota = async (
  normalizedUserName,
  clientIp,
) => {
  if (isRateLimitBypassed()) {
    return { allowed: true, retryAfterSeconds: 0, release: async () => {} };
  }

  const scopes = [
    {
      key: `login_uip:${normalizedUserName}:${clientIp}`,
      max: 5,
      windowMs: FIFTEEN_MINUTES_MS,
    },
    {
      key: `login_ip:${clientIp}`,
      max: 30,
      windowMs: FIFTEEN_MINUTES_MS,
    },
    {
      key: `login_u:${normalizedUserName}`,
      max: 15,
      windowMs: FIFTEEN_MINUTES_MS,
    },
  ];

  const reservedKeys = [];
  for (const scope of scopes) {
    const res = await atomicReserveBucket(scope.key, scope.max, scope.windowMs);
    if (!res.allowed) {
      await releaseReservedBuckets(reservedKeys);
      return {
        allowed: false,
        retryAfterSeconds: res.retryAfterSeconds,
        release: async () => {},
      };
    }
    reservedKeys.push(res.fullKey);
  }

  let released = false;
  return {
    allowed: true,
    retryAfterSeconds: 0,
    release: async () => {
      if (released) return;
      released = true;
      await releaseReservedBuckets(reservedKeys);
    },
  };
};

export { sendRateLimitResponse, attachRateLimitHeaders };

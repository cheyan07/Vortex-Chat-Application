import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";
import { z } from "zod";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load .env from cwd first, then check Backend/.env relative to this file
dotenv.config({ quiet: true });
if (!process.env.MONGO_URI || !process.env.JWT_SECRET_KEY) {
  dotenv.config({ path: path.resolve(__dirname, "../.env"), quiet: true });
}

// In test environment, provide secure fallback defaults only if not explicitly set
if (process.env.NODE_ENV === "test") {
  process.env.JWT_SECRET_KEY =
    process.env.JWT_SECRET_KEY ||
    "test_super_secret_jwt_key_32_characters_minimum_entropy_for_hs256!";
  process.env.PORT = process.env.PORT || "5001";
  process.env.CLIENT_URL = process.env.CLIENT_URL || "http://localhost:3000";
  process.env.MONGO_URI =
    process.env.MONGO_URI || "mongodb://127.0.0.1:27017/vortex_test";
}

const PLACEHOLDER_SECRETS = new Set([
  "replace_with_a_secure_random_256bit_secret_min_32_characters_long",
  "your_super_secret_jwt_key_here_min_32_characters",
  "vortex_super_secret_jwt_key_change_in_production",
]);

const envSchema = z
  .object({
    PORT: z.coerce.number().default(5000),
    NODE_ENV: z
      .enum(["development", "production", "test"])
      .default("development"),
    MONGO_URI: z.string().min(1, "MONGO_URI is required"),
    JWT_SECRET_KEY: z
      .string({ required_error: "JWT_SECRET_KEY is required" })
      .min(
        32,
        "JWT_SECRET_KEY must be at least 32 characters (256 bits) long for cryptographic security",
      ),
    CLIENT_URL: z.string().default("http://localhost:3000"),
    COOKIE_DOMAIN: z.string().optional().default(""),
    MAX_GROUP_SIZE: z.coerce.number().int().min(2).max(500).default(100),
    CLOUDINARY_CLOUD_NAME: z.string().optional().default(""),
    CLOUDINARY_API_KEY: z.string().optional().default(""),
    CLOUDINARY_API_SECRET: z.string().optional().default(""),
  })
  .superRefine((data, ctx) => {
    if (data.NODE_ENV === "production") {
      if (PLACEHOLDER_SECRETS.has(data.JWT_SECRET_KEY)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["JWT_SECRET_KEY"],
          message:
            "JWT_SECRET_KEY cannot use a placeholder value in production",
        });
      }
      if (new Set(data.JWT_SECRET_KEY).size < 8) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["JWT_SECRET_KEY"],
          message:
            "JWT_SECRET_KEY has insufficient character entropy for production",
        });
      }
    }
  });

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const issues = parsed.error.issues
    .map((i) => ` - ${i.path.join(".")}: ${i.message}`)
    .join("\n");
  console.error(
    "❌ Fatal Configuration Error in environment variables:\n" + issues,
  );
  throw new Error(
    "Fatal Configuration Error: Missing or invalid mandatory environment variables:\n" +
      issues,
  );
}

export const env = {
  PORT: parsed.data.PORT,
  NODE_ENV: parsed.data.NODE_ENV,
  MONGO_URI: parsed.data.MONGO_URI,
  JWT_SECRET_KEY: parsed.data.JWT_SECRET_KEY,
  CLIENT_URL: parsed.data.CLIENT_URL,
  COOKIE_DOMAIN: parsed.data.COOKIE_DOMAIN.trim(),
  MAX_GROUP_SIZE: parsed.data.MAX_GROUP_SIZE,
  CLOUDINARY_CLOUD_NAME: parsed.data.CLOUDINARY_CLOUD_NAME,
  CLOUDINARY_API_KEY: parsed.data.CLOUDINARY_API_KEY,
  CLOUDINARY_API_SECRET: parsed.data.CLOUDINARY_API_SECRET,
  isProduction: parsed.data.NODE_ENV === "production",
};

const buildCookieBase = (httpOnly = true) => ({
  httpOnly,
  sameSite: env.isProduction ? "none" : "lax",
  secure: env.isProduction,
  path: "/",
  ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}),
});

export const getCookieOptions = ({
  httpOnly = true,
  maxAge = 24 * 60 * 60 * 1000,
} = {}) => ({
  maxAge,
  ...buildCookieBase(httpOnly),
});

export const getClearCookieOptions = ({ httpOnly = true } = {}) =>
  buildCookieBase(httpOnly);

export const configuredOrigins = env.CLIENT_URL.split(",")
  .map((o) => o.trim().replace(/\/+$/, ""))
  .filter(Boolean);

export const devOrigins = [
  "http://localhost:3000",
  "http://localhost:5173",
  "http://127.0.0.1:3000",
];

export const isAllowedDevOrigin = (origin) => {
  if (!origin) return false;
  try {
    const url = new URL(origin);
    const host = url.hostname;
    if (host === "localhost" || host === "127.0.0.1" || host === "::1")
      return true;
    if (
      /^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host) ||
      /^192\.168\.\d{1,3}\.\d{1,3}$/.test(host) ||
      /^172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}$/.test(host)
    ) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
};

export const isAllowedOrigin = (origin) => {
  if (!origin) return false;
  const normalized = origin.replace(/\/+$/, "");
  if (configuredOrigins.includes(normalized)) {
    return true;
  }
  if (
    !env.isProduction &&
    (devOrigins.includes(normalized) || isAllowedDevOrigin(normalized))
  ) {
    return true;
  }
  return false;
};

/**
 * Shared CORS origin validator for Express and Socket.IO
 */
export const corsOriginHandler = (origin, callback) => {
  if (!origin) return callback(null, true);
  if (isAllowedOrigin(origin)) {
    return callback(null, true);
  }
  const err = new Error(`Origin ${origin} not allowed by CORS`);
  err.statusCode = 403;
  return callback(err, false);
};

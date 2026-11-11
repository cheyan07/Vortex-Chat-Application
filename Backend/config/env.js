import dotenv from "dotenv";
import { z } from "zod";

dotenv.config({ quiet: true });

const envSchema = z.object({
  PORT: z.coerce.number().default(5000),
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  MONGO_URI: z.string().min(1, "MONGO_URI is required"),
  JWT_SECRET_KEY: z.string().min(8, "JWT_SECRET_KEY must be at least 8 characters"),
  CLIENT_URL: z.string().default("http://localhost:3000"),
  CLOUDINARY_CLOUD_NAME: z.string().optional().default(""),
  CLOUDINARY_API_KEY: z.string().optional().default(""),
  CLOUDINARY_API_SECRET: z.string().optional().default(""),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  if (process.env.NODE_ENV === "test") {
    process.env.JWT_SECRET_KEY = process.env.JWT_SECRET_KEY || "test_super_secret_jwt_key_123456";
    process.env.PORT = process.env.PORT || "5001";
    process.env.CLIENT_URL = process.env.CLIENT_URL || "http://localhost:3000";
  } else {
    console.error("❌ Invalid environment variables:", parsed.error.issues);
    if (!process.env.JWT_SECRET_KEY || !process.env.MONGO_URI) {
      console.warn("⚠️ Warning: Critical environment variables (JWT_SECRET_KEY or MONGO_URI) missing.");
    }
  }
}

export const env = {
  PORT: Number(process.env.PORT) || 5000,
  NODE_ENV: process.env.NODE_ENV || "development",
  MONGO_URI: process.env.MONGO_URI || "mongodb://127.0.0.1:27017/vortex",
  JWT_SECRET_KEY: process.env.JWT_SECRET_KEY || "vortex_super_secret_jwt_key_change_in_production",
  CLIENT_URL: process.env.CLIENT_URL || "http://localhost:3000",
  CLOUDINARY_CLOUD_NAME: process.env.CLOUDINARY_CLOUD_NAME || "",
  CLOUDINARY_API_KEY: process.env.CLOUDINARY_API_KEY || "",
  CLOUDINARY_API_SECRET: process.env.CLOUDINARY_API_SECRET || "",
  isProduction: process.env.NODE_ENV === "production",
};

const configuredOrigins = env.CLIENT_URL.split(",")
  .map((o) => o.trim().replace(/\/+$/, ""))
  .filter(Boolean);

const devOrigins = [
  "http://localhost:3000",
  "http://localhost:5173",
  "http://127.0.0.1:3000",
];

/**
 * Shared CORS origin validator for Express and Socket.IO
 */
export const corsOriginHandler = (origin, callback) => {
  if (!origin) return callback(null, true);
  const normalized = origin.replace(/\/+$/, "");
  if (configuredOrigins.includes(normalized)) {
    return callback(null, true);
  }
  if (!env.isProduction && devOrigins.includes(normalized)) {
    return callback(null, true);
  }
  const err = new Error(`Origin ${origin} not allowed by CORS`);
  err.statusCode = 403;
  return callback(err, false);
};

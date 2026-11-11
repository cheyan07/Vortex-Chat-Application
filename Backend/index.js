import express from "express";
import cookieParser from "cookie-parser";
import cors from "cors";
import helmet from "helmet";

import { env, corsOriginHandler } from "./config/env.js";
import connectDB, { isDatabaseConnected, getDatabaseState } from "./config/database.js";
import userRoute from "./routes/userRoute.js";
import messageRoute from "./routes/messageRoute.js";
import groupRoute from "./routes/groupRoute.js";
import { app, server } from "./socket/socket.js";
import { apiLimiter } from "./middleware/rateLimiter.js";

// Trust reverse proxy headers (required for Render, Vercel, etc. and rate limiting)
app.set("trust proxy", 1);

// Security headers
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" },
  })
);

app.use(express.urlencoded({ extended: true, limit: "10mb" }));
app.use(express.json({ limit: "10mb" }));
app.use(cookieParser());

const corsOptions = {
  origin: corsOriginHandler,
  credentials: true,
  methods: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization", "X-Requested-With"],
};

app.use(cors(corsOptions));

// Apply general API rate limiter
app.use("/api", apiLimiter);

// Health check endpoint
app.get("/api/health", (req, res) => {
  const dbReady = isDatabaseConnected();
  res.status(200).json({
    status: dbReady ? "ok" : "degraded",
    database: dbReady ? "connected" : "disconnected",
    dbState: getDatabaseState(),
    timestamp: new Date().toISOString(),
  });
});

// Fail fast with 503 if database is disconnected instead of hanging on Mongoose buffering
app.use("/api/v1", (req, res, next) => {
  if (!isDatabaseConnected()) {
    return res.status(503).json({
      success: false,
      message:
        "Database is temporarily unavailable. Check MongoDB connection and Atlas IP whitelist.",
    });
  }
  next();
});

// Routes
app.use("/api/v1/user", userRoute);
app.use("/api/v1/message", messageRoute);
app.use("/api/v1/group", groupRoute);

// Centralized 404 handler for unknown routes
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `API route not found: ${req.method} ${req.originalUrl}`,
  });
});

// Centralized error handling middleware
app.use((err, req, res, next) => {
  if (err.name === "MulterError") {
    const message =
      err.code === "LIMIT_FILE_SIZE"
        ? "File is too large. Maximum allowed size is 8MB."
        : err.message;
    return res.status(400).json({ success: false, message });
  }

  if (
    typeof err.message === "string" &&
    (err.message.startsWith("Multipart:") || err.message === "Unexpected end of form")
  ) {
    return res.status(400).json({
      success: false,
      message: "Invalid multipart upload request. Please reselect the image and try again.",
    });
  }

  if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
    return res.status(400).json({
      success: false,
      message: "Invalid JSON payload",
    });
  }

  if (err.name === "CastError") {
    return res.status(400).json({
      success: false,
      message: `Invalid ${err.path || "identifier"} format`,
    });
  }

  if (err.name === "ValidationError") {
    return res.status(400).json({
      success: false,
      message: err.message || "Database validation failed",
    });
  }

  const statusCode = err.statusCode || 500;
  if (statusCode >= 500) {
    console.error("Unhandled Application Error:", err);
  }
  res.status(statusCode).json({
    success: false,
    message: err.message || "Internal server error",
  });
});

const PORT = env.PORT;

const DB_RETRY_INTERVAL_MS = 15000;

const startServer = async () => {
  try {
    await connectDB();
  } catch {
    console.warn(
      `⚠️ Starting server in degraded mode; retrying database connection every ${
        DB_RETRY_INTERVAL_MS / 1000
      }s...`
    );
    const retryTimer = setInterval(async () => {
      if (isDatabaseConnected()) {
        clearInterval(retryTimer);
        return;
      }
      try {
        await connectDB();
        clearInterval(retryTimer);
      } catch {
        // Error details already logged in connectDB
      }
    }, DB_RETRY_INTERVAL_MS);
    retryTimer.unref?.();
  }

  server.listen(PORT, () => {
    console.log(`🚀 Vortex Server listening at port ${PORT} [${env.NODE_ENV}]`);
  });
};

if (process.env.NODE_ENV !== "test") {
  startServer();
}

export default app;

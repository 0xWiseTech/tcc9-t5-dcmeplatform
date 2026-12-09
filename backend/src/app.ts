import express, { type ErrorRequestHandler } from "express";
import helmet from "helmet";
import cors from "cors";
import rateLimit from "express-rate-limit";

import { prisma } from "./database/prisma.js";
import { verifyBlockchainConnection } from "./blockchain/provider.js";

import blockchainRoutes from "./modules/blockchain/blockchain.routes.js";
import campaignRoutes from "./modules/campaigns/campaign.routes.js";
import mediaRoutes from "./modules/media/media.routes.js";

const app = express();

// Security configuration
const defaultOrigins =
  process.env.NODE_ENV === "production"
    ? []
    : ["http://localhost:3000", "http://127.0.0.1:3000"];

const allowedOrigins = new Set(
  (process.env.CORS_ORIGINS ?? defaultOrigins.join(","))
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean)
);

const rateWindowMs = Number(
  process.env.API_RATE_LIMIT_WINDOW_MS ?? 15 * 60 * 1000
);

const rateLimitMax = Number(
  process.env.API_RATE_LIMIT_MAX ?? 120
);

if (!Number.isSafeInteger(rateWindowMs) || rateWindowMs < 1000) {
  throw new Error("Invalid API_RATE_LIMIT_WINDOW_MS");
}

if (!Number.isSafeInteger(rateLimitMax) || rateLimitMax < 1) {
  throw new Error("Invalid API_RATE_LIMIT_MAX");
}

const apiLimiter = rateLimit({
  windowMs: rateWindowMs,
  limit: rateLimitMax,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => {
    return res.status(429).json({
      error: "Too many requests. Please try again later."
    });
  }
});

const appErrorHandler: ErrorRequestHandler = (
  error,
  _req,
  res,
  next
) => {
  if (res.headersSent) {
    return next(error);
  }

  const errorType =
    typeof error === "object" &&
    error !== null &&
    "type" in error &&
    typeof error.type === "string"
      ? error.type
      : undefined;

  if (errorType === "entity.too.large") {
    return res.status(413).json({
      error: "Request body too large. Maximum size is 1MB."
    });
  }

  if (errorType === "entity.parse.failed") {
    return res.status(400).json({
      error: "Invalid JSON request body."
    });
  }

  console.error("Unhandled application error:", error);

  return res.status(500).json({
    error: "Internal server error"
  });
};

const appInstance = express();

// Trust Render's single reverse-proxy hop so rate limiting
// can identify individual visitors correctly.
appInstance.set("trust proxy", 1);

appInstance.disable("x-powered-by");

// 1. Security headers
appInstance.use(helmet());

// 2. CORS restrictions
appInstance.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) {
        return callback(null, false);
      }

      return callback(null, allowedOrigins.has(origin));
    },
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
    maxAge: 600
  })
);

// 3. Request body parsing
appInstance.use(express.json({ limit: "1mb" }));

// 4. Health checks
appInstance.get("/health/live", (_req, res) => {
  return res.status(200).json({
    status: "ok",
    service: "tcc9-t5-dcmeplatform-backend"
  });
});

appInstance.get("/health/ready", async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;

    return res.status(200).json({
      status: "ready",
      checks: {
        database: "connected"
      }
    });
  } catch {
    return res.status(503).json({
      status: "not_ready",
      checks: {
        database: "unavailable"
      }
    });
  }
});

appInstance.get("/health/blockchain", async (_req, res) => {
  try {
    const blockchain = await verifyBlockchainConnection();

    return res.status(200).json({
      status: "connected",
      blockchain
    });
  } catch {
    return res.status(503).json({
      status: "unavailable"
    });
  }
});

// 5. Rate limit API requests
appInstance.use("/api", apiLimiter);

// 6. API routes
appInstance.use("/api/v1/blockchain", blockchainRoutes);
appInstance.use("/api/v1/campaigns", campaignRoutes);
appInstance.use("/api/v1/media", mediaRoutes);

// 7. JSON 404 response
appInstance.use((_req, res) => {
  return res.status(404).json({
    error: "Route not found"
  });
});

// 8. Generic error handler
appInstance.use(appErrorHandler);

export default appInstance;

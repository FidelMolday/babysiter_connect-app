// Minimal production server - no vite imports at all
import "dotenv/config";
import express from "express";
import helmet from "helmet";
import { createServer } from "http";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { registerOAuthRoutes } from "./oauth";
import { registerIntaSendRoutes } from "./intasend";
import { registerIntasendPayoutWebhook } from "./intasend_payouts";
import { registerMpesaStatusRoutes } from "./mpesaStatus";
import { appRouter } from "../routers";
import { createContext } from "./context";
import { getDb } from "../db";
import { getUploadsDir, storageGetSignedUrl } from "../storage";
import { setupSocketIO } from "./socket";
import fs from "fs";
import path from "path";
import { startPayoutProcessor } from "./payoutProcessor";
import { startReminderProcessor } from "./reminderProcessor";
import { startOnboardingReminderProcessor } from "./onboardingReminderProcessor";
import { validateEnv } from "./env";
import { registerWebhookRoutes } from "./webhooks";
import "./logger";

function timeoutMiddleware(timeoutMs: number) {
  return (
    req: express.Request,
    res: express.Response,
    next: express.NextFunction
  ) => {
    const timeout = setTimeout(() => {
      if (!res.headersSent) {
        console.error(
          `[Timeout] Request to ${req.path} timed out after ${timeoutMs}ms`
        );
        res.status(504).json({ error: "Request timeout" });
      }
    }, timeoutMs);
    res.on("finish", () => clearTimeout(timeout));
    res.on("close", () => clearTimeout(timeout));
    next();
  };
}

function uploadsContentTypeMiddleware(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
) {
  const filePath = path.join(
    getUploadsDir(),
    req.path.replace(/^\/uploads\//, "")
  );

  if (!fs.existsSync(filePath)) {
    return next();
  }

  const buffer = Buffer.alloc(12);
  try {
    const fd = fs.openSync(filePath, "r");
    fs.readSync(fd, buffer, 0, 12, 0);
    fs.closeSync(fd);

    let contentType = "application/octet-stream";
    if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
      contentType = "image/jpeg";
    } else if (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    ) {
      contentType = "image/png";
    } else if (
      buffer[0] === 0x47 &&
      buffer[1] === 0x49 &&
      buffer[2] === 0x46 &&
      buffer[3] === 0x38
    ) {
      contentType = "image/gif";
    } else if (
      buffer.slice(0, 4).toString("ascii") === "RIFF" &&
      buffer.slice(8, 12).toString("ascii") === "WEBP"
    ) {
      contentType = "image/webp";
    } else if (
      buffer[0] === 0x25 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x44 &&
      buffer[3] === 0x46
    ) {
      contentType = "application/pdf";
    }

    res.setHeader("Content-Type", contentType);
  } catch (e) {
    // Ignore errors
  }

  next();
}

async function startServer() {
  // Validate critical environment variables at startup
  const envCheck = validateEnv();
  if (!envCheck.ok) {
    process.exit(1);
  }

  // Initialize rate limit store
  globalThis.__rateLimitStore = new Map();

  const app = express();
  const server = createServer(app);

  const io = setupSocketIO(server);

  // Security headers
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: "cross-origin" },
      contentSecurityPolicy: false,
    })
  );
  app.use((_req, res, next) => {
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval' https://js.stripe.com https://cdn.jsdelivr.net https://maps.googleapis.com https://unpkg.com https://www.googletagmanager.com https://storage.googleapis.com https://www.gstatic.com; worker-src 'self' https://storage.googleapis.com https://www.gstatic.com; style-src 'self' 'unsafe-inline' https://unpkg.com https://fonts.googleapis.com; img-src 'self' data: blob: https://*.tile.openstreetmap.org https://server.arcgisonline.com https://maps.googleapis.com https://maps.gstatic.com https://*.s3.amazonaws.com https://*.s3.us-east-1.amazonaws.com https://*.s3.us-east-2.amazonaws.com https://i.pravatar.cc; connect-src 'self' https: https://maps.googleapis.com https://api.geoapify.com; font-src 'self' data: https://fonts.gstatic.com; frame-src https://js.stripe.com;"
    );
    res.setHeader(
      "Permissions-Policy",
      "camera=(self), microphone=(), geolocation=(self)"
    );
    next();
  });

  // Register Stripe webhooks BEFORE body parsers (needs raw body)
  registerWebhookRoutes(app);

  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));
  app.use(
    "/uploads",
    uploadsContentTypeMiddleware,
    express.static(getUploadsDir()),
    (_req, res) => {
      res.status(404).json({ error: "File not found" });
    }
  );
  registerOAuthRoutes(app);
  registerIntaSendRoutes(app);
  registerMpesaStatusRoutes(app);
  registerIntasendPayoutWebhook(app);

  app.use(
    "/api/trpc",
    timeoutMiddleware(60000),
    createExpressMiddleware({
      router: appRouter,
      createContext,
    })
  );

  // S3 image proxy — redirects to presigned S3 URL (avoids CORS/ORB when used in fetch/XHR)
  app.get("/api/s3/:key(*)", async (req, res) => {
    try {
      const key = req.params.key;
      const url = await storageGetSignedUrl(key);
      res.redirect(307, url);
    } catch (err) {
      console.error("[S3 Proxy] Error:", err);
      res.status(502).send("S3 proxy error");
    }
  });

  // Health check — must be defined before the SPA catch-all
  app.get("/api/health", async (_req, res) => {
    try {
      const db = await getDb();
      const healthy = db !== null;
      res.status(healthy ? 200 : 503).json({
        ok: healthy,
        timestamp: Date.now(),
        uptime: process.uptime(),
      });
    } catch {
      res.status(503).json({ ok: false, timestamp: Date.now() });
    }
  });

  // Serve static files in production
  const distPath = path.resolve(__dirname, "..", "dist", "public");
  if (!fs.existsSync(distPath)) {
    console.error(`Could not find the build directory: ${distPath}`);
  } else {
    // Prevent caching of the SPA entry point and service worker
    app.use((req, res, next) => {
      if (
        req.path === "/" ||
        req.path === "/index.html" ||
        req.path === "/sw.js"
      ) {
        res.setHeader("Cache-Control", "no-cache, must-revalidate");
      }
      next();
    });
    app.use(express.static(distPath));
    app.use("*", (_req, res) => {
      res.sendFile(path.resolve(distPath, "index.html"));
    });
  }

  const port = parseInt(process.env.PORT || "3000");

  const intervals: NodeJS.Timeout[] = [];
  server.on("error", (err: NodeJS.ErrnoException) => {
    console.error(`[Server] Failed to listen on port ${port}:`, err.message);
    process.exit(1);
  });
  server.listen(port, () => {
    console.log(`Server running on http://localhost:${port}/`);
    const payoutIntervals = startPayoutProcessor(15 * 60 * 1000);
    intervals.push(...payoutIntervals);
    const reminderInterval = startReminderProcessor(10 * 60 * 1000);
    if (reminderInterval) intervals.push(reminderInterval);
    const onboardingInterval = startOnboardingReminderProcessor(60 * 60 * 1000);
    if (onboardingInterval) intervals.push(onboardingInterval);
  });

  // Graceful shutdown
  const shutdown = () => {
    console.log("[Server] Shutting down gracefully...");
    for (const interval of intervals) clearInterval(interval);
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(1), 10000);
  };
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}

startServer().catch(console.error);

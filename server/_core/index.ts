import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import { createServer } from "http";
import net from "net";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { registerOAuthRoutes } from "./oauth";
import { appRouter } from "../routers";
import { createContext } from "./context";
import { getUploadsDir, storageGetSignedUrl } from "../storage";
import { setupSocketIO } from "./socket";
import fs from "fs";
import path from "path";
import { startPayoutProcessor } from "./payoutProcessor";
import { startReminderProcessor } from "./reminderProcessor";
import { startOnboardingReminderProcessor } from "./onboardingReminderProcessor";
import { logToFile, default as LOG_PATH } from "./logger";
import { validateEnv } from "./env";

// Ensure logs are written to file
console.log(`[Server] Logging to: ${LOG_PATH}`);

// No static imports of vite - loaded dynamically below

function isPortAvailable(port: number): Promise<boolean> {
  return new Promise(resolve => {
    const server = net.createServer();
    server.listen(port, () => {
      server.close(() => resolve(true));
    });
    server.on("error", () => resolve(false));
  });
}

async function findAvailablePort(startPort: number = 3000): Promise<number> {
  for (let port = startPort; port < startPort + 20; port++) {
    if (await isPortAvailable(port)) {
      return port;
    }
  }
  throw new Error(`No available port found starting from ${startPort}`);
}

// Security headers middleware (augments helmet defaults)
function securityHeadersMiddleware(
  _req: express.Request,
  res: express.Response,
  next: express.NextFunction
) {
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval' https://js.stripe.com https://cdn.jsdelivr.net https://maps.googleapis.com https://unpkg.com https://www.googletagmanager.com https://storage.googleapis.com https://www.gstatic.com; worker-src 'self' https://storage.googleapis.com https://www.gstatic.com; style-src 'self' 'unsafe-inline' https://unpkg.com https://fonts.googleapis.com; img-src 'self' data: blob: https://*.tile.openstreetmap.org https://server.arcgisonline.com https://maps.googleapis.com https://maps.gstatic.com https://*.s3.amazonaws.com https://*.s3.us-east-1.amazonaws.com https://*.s3.us-east-2.amazonaws.com https://i.pravatar.cc; connect-src 'self' https: https://maps.googleapis.com https://api.geoapify.com; font-src 'self' data: https://fonts.gstatic.com; frame-src https://js.stripe.com;"
  );
  res.setHeader(
    "Permissions-Policy",
    "camera=(self), microphone=(), geolocation=(self)"
  );
  next();
}

// Timeout middleware for tRPC requests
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

// Middleware to set correct Content-Type for uploaded files
function uploadsContentTypeMiddleware(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
) {
  // When mounted at /uploads, req.path is already relative to the uploads directory
  // Example: req to /uploads/abc.png results in req.path = /abc.png
  const relativePath = req.path.startsWith("/") ? req.path.slice(1) : req.path;

  // Prevent path traversal attacks
  if (
    relativePath.includes("..") ||
    path.isAbsolute(relativePath) ||
    relativePath.includes("~")
  ) {
    return next();
  }

  const filePath = path.join(getUploadsDir(), relativePath);

  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    return next();
  }

  // Read first few bytes to detect file type
  const buffer = Buffer.alloc(12);
  try {
    const fd = fs.openSync(filePath, "r");
    try {
      fs.readSync(fd, buffer, 0, 12, 0);
    } finally {
      fs.closeSync(fd);
    }

    // Detect MIME type from magic bytes
    let contentType: string | null = null;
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

    if (contentType) {
      res.setHeader("Content-Type", contentType);
      // Also set cache control for performance
      res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    }
  } catch (e) {
    // Ignore errors, let express.static handle it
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

  // Initialize Socket.io for real-time chat
  const io = setupSocketIO(server);

  // CORS for Express HTTP routes (Socket.io has its own CORS config above)
  app.use(
    cors({
      origin: process.env.FRONTEND_URL || "http://localhost:3000",
      credentials: true,
      methods: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization", "X-Requested-With"],
    })
  );

  // Security headers
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: "cross-origin" },
      contentSecurityPolicy: false,
      referrerPolicy: { policy: "strict-origin-when-cross-origin" },
    })
  );
  app.use(securityHeadersMiddleware);

  // SEO routes (before SPA catch-all)
  app.get("/robots.txt", (_req, res) => {
    res.type("text/plain");
    res.send(
      `User-agent: *\nAllow: /\nSitemap: ${process.env.FRONTEND_URL || "https://babysitterconnect.tech"}/sitemap.xml\n`
    );
  });

  app.get("/sitemap.xml", async (_req, res) => {
    const baseUrl =
      process.env.FRONTEND_URL || "https://babysitterconnect.tech";
    const today = new Date().toISOString().split("T")[0];
    const staticPages = [
      { path: "/", priority: "1.0", changefreq: "weekly", lastmod: today },
      { path: "/search", priority: "0.8", changefreq: "daily", lastmod: today },
      {
        path: "/support",
        priority: "0.5",
        changefreq: "monthly",
        lastmod: today,
      },
      {
        path: "/about",
        priority: "0.5",
        changefreq: "monthly",
        lastmod: today,
      },
    ];
    const profilePages: Array<{
      path: string;
      priority: string;
      changefreq: string;
      lastmod: string;
    }> = [];
    try {
      const { getDb } = await import("../db");
      const { babysitterProfiles, users } = await import(
        "../../drizzle/schema"
      );
      const { eq, and } = await import("drizzle-orm");
      const db = await getDb();
      if (db) {
        const sitters = await db
          .select({ userId: users.id, updatedAt: babysitterProfiles.updatedAt })
          .from(babysitterProfiles)
          .innerJoin(users, eq(babysitterProfiles.userId, users.id))
          .where(
            and(
              eq(babysitterProfiles.verificationStatus, "verified"),
              eq(users.isSuspended, false)
            )
          );
        for (const s of sitters) {
          profilePages.push({
            path: `/babysitter/${s.userId}`,
            priority: "0.6",
            changefreq: "weekly",
            lastmod: s.updatedAt
              ? new Date(s.updatedAt).toISOString().split("T")[0]
              : today,
          });
        }
      }
    } catch (e) {
      console.error("[Sitemap] Failed to fetch babysitter profiles:", e);
    }
    const allPages = [...staticPages, ...profilePages];
    const urls = allPages
      .map(
        p => `
      <url>
        <loc>${baseUrl}${p.path}</loc>
        <lastmod>${p.lastmod}</lastmod>
        <priority>${p.priority}</priority>
        <changefreq>${p.changefreq}</changefreq>
      </url>`
      )
      .join("");
    res.type("application/xml");
    res.send(`<?xml version="1.0" encoding="UTF-8"?>
      <urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}
      </urlset>`);
  });

  // Register Stripe webhooks BEFORE body parsers (needs raw body)
  const { registerWebhookRoutes } = await import("./webhooks");
  registerWebhookRoutes(app);

  // Configure body parser with size limits
  // Use 20MB for JSON API (accommodates base64 file uploads up to ~10MB)
  // Use 50MB for form-encoded data (file uploads may need this)
  app.use(express.json({ limit: "20mb" }));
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

  // M-Pesa / Intasend routes
  const { registerIntaSendRoutes } = await import("./intasend");
  registerIntaSendRoutes(app);
  const { registerIntasendPayoutWebhook } = await import("./intasend_payouts");
  registerIntasendPayoutWebhook(app);
  const { registerMpesaStatusRoutes } = await import("./mpesaStatus");
  registerMpesaStatusRoutes(app);

  // tRPC API with timeout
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

  // IP geolocation proxy — bypasses Cloudflare (ipapi.co blocks browser requests)
  app.get("/api/geo/ip", async (req, res) => {
    try {
      const forwarded = (req.headers["x-forwarded-for"] as string)?.split(",")[0]?.trim();
      const ip = forwarded || req.headers["x-real-ip"] as string || req.socket.remoteAddress || "";
      // Only pass public IPs to the upstream API
      const isPrivate = !ip || ip === "::1" || ip === "127.0.0.1" || ip.startsWith("10.") || ip.startsWith("192.168.") || ip.startsWith("172.16.");
      const url = isPrivate
        ? "https://ipapi.co/json/"
        : `https://ipapi.co/${ip}/json/`;
      const r = await fetch(url, {
        headers: { "User-Agent": "BabySitterConnect/1.0" },
        signal: AbortSignal.timeout(5000),
      });
      if (!r.ok) return res.status(r.status).json({ error: "upstream failed" });
      const data = await r.json();
      res.json({ country: data.country || data.country_code || null });
    } catch (e) {
      res.status(502).json({ error: "geo proxy error" });
    }
  });

  // development mode uses Vite, production mode uses static files
  if (process.env.NODE_ENV === "development") {
    const { setupVite } = await import("./vite");
    await setupVite(app, server);
  } else {
    const { serveStatic } = await import("./static");
    serveStatic(app);
  }

  const preferredPort = parseInt(process.env.PORT || "3000");
  const port = await findAvailablePort(preferredPort);

  if (port !== preferredPort) {
    console.log(`Port ${preferredPort} is busy, using port ${port} instead`);
  }

  const intervals: NodeJS.Timeout[] = [];

  server.listen(port, () => {
    console.log(`Server running on http://localhost:${port}/`);
    // Start background processors
    const payoutIntervals = startPayoutProcessor(15 * 60 * 1000); // 15 min fallback, 30s fast scheduler
    intervals.push(...payoutIntervals);
    const reminderInterval = startReminderProcessor(10 * 60 * 1000); // Check every 10 minutes
    if (reminderInterval) intervals.push(reminderInterval);
    const onboardingInterval = startOnboardingReminderProcessor(60 * 60 * 1000); // Check every hour
    if (onboardingInterval) intervals.push(onboardingInterval);
  });

  // Graceful shutdown
  const shutdown = async () => {
    console.log("[Server] Shutting down gracefully...");
    for (const interval of intervals) clearInterval(interval);
    const { closePool } = await import("../db/connection");
    await closePool();
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(1), 10000); // Force exit after 10s
  };
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}

startServer().catch(console.error);

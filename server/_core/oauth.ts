import { randomBytes } from "crypto";
import bcrypt from "bcryptjs";
import { SignJWT } from "jose";
import type { Express, Request, Response } from "express";
import * as db from "../db";
import { getSessionCookieOptions } from "./cookies";
import { COOKIE_NAME } from "@shared/const";
import { ENV } from "./env";
import { verifyCaptcha } from "./verifyCaptcha";

const SESSION_DURATION_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const JWT_EXPIRY = "7d";

async function signToken(userId: number): Promise<string> {
  const jwtSecret = process.env.JWT_SECRET;
  if (!jwtSecret) {
    throw new Error(
      "CRITICAL: JWT_SECRET environment variable is not configured"
    );
  }
  const secret = new TextEncoder().encode(jwtSecret);
  return new SignJWT({ userId })
    .setProtectedHeader({ alg: "HS256" })
    .setExpirationTime(JWT_EXPIRY)
    .sign(secret);
}

// Simple in-memory IP-based rate limiter for auth routes
const authRateLimitStore = new Map<
  string,
  { count: number; resetAt: number }
>();

function checkAuthRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number
): boolean {
  const now = Date.now();
  const entry = authRateLimitStore.get(key);
  if (!entry || now > entry.resetAt) {
    authRateLimitStore.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  entry.count++;
  return entry.count <= maxRequests;
}

function getClientIp(req: Request): string {
  const forwarded = req.headers["x-forwarded-for"];
  if (forwarded) {
    const ip = (
      Array.isArray(forwarded) ? forwarded[0] : forwarded.split(",")[0]
    ).trim();
    if (ip) return ip;
  }
  return req.ip || req.socket.remoteAddress || "unknown";
}

// Clean up stale rate limit entries every 5 minutes
setInterval(
  () => {
    const now = Date.now();
    authRateLimitStore.forEach((entry, key) => {
      if (now > entry.resetAt) authRateLimitStore.delete(key);
    });
  },
  5 * 60 * 1000
).unref();

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function registerOAuthRoutes(app: Express) {
  // Register with email + password
  app.post("/api/auth/register", async (req: Request, res: Response) => {
    try {
      const ip = getClientIp(req);
      if (!checkAuthRateLimit(`register:${ip}`, 3, 60 * 1000)) {
        res.status(429).json({
          error: "Too many registration attempts. Please try again later.",
        });
        return;
      }

      const { email, password, name, appRole, captchaToken } = req.body;
      if (captchaToken) {
        await verifyCaptcha(captchaToken).catch(() => {});
      }
      if (!email || !password || !name) {
        res
          .status(400)
          .json({ error: "email, password and name are required" });
        return;
      }

      if (!isValidEmail(email)) {
        res.status(400).json({ error: "Invalid email format" });
        return;
      }

      if (password.length < 8) {
        res
          .status(400)
          .json({ error: "Password must be at least 8 characters" });
        return;
      }

      const passwordHash = await bcrypt.hash(password, 12);

      const verificationToken = randomBytes(32).toString("hex");
      const verificationTokenExpires = new Date(
        Date.now() + 24 * 60 * 60 * 1000
      ); // 24 hours

      const user = await db.createLocalUser({
        email,
        name,
        passwordHash,
        appRole: appRole ?? "parent",
      });

      // Update user with verification token
      await db.updateUser(user.id, {
        verificationToken,
        verificationTokenExpires: verificationTokenExpires
          .toISOString()
          .slice(0, 19)
          .replace("T", " "),
      });

      // Send verification email to user
      try {
        const { sendEmailVerificationEmail } = await import("./email");
        const verificationLink = `${process.env.FRONTEND_URL}/verify-email?token=${verificationToken}`;
        await sendEmailVerificationEmail(email, verificationLink);
        console.log(`[Auth] Verification email sent to ${email}`);
      } catch (emailErr) {
        console.error("[Auth] Failed to send verification email:", emailErr);
      }

      // Notify admin of new registration
      if (process.env.ADMIN_EMAIL) {
        const { sendAdminAlertEmail } = await import("./email");
        sendAdminAlertEmail(
          "New User Registration",
          `A new user has registered: ${name} (${email}). Role: ${appRole ?? "parent"}`
        ).catch(err => console.error("[Auth] Admin notification failed:", err));
      }

      res.json({ success: true, needsVerification: true });
    } catch (error: any) {
      if (error?.message === "Email already registered") {
        // Return generic success to avoid user enumeration
        res.json({ success: true, needsVerification: true });
        return;
      }
      console.error("[Auth] Register failed", error);
      res.status(500).json({ error: "Registration failed" });
    }
  });

  // Login with email + password
  app.post("/api/auth/login", async (req: Request, res: Response) => {
    try {
      const ip = getClientIp(req);
      if (!checkAuthRateLimit(`login:${ip}`, 5, 60 * 1000)) {
        res
          .status(429)
          .json({ error: "Too many login attempts. Please try again later." });
        return;
      }

      const { email, password, captchaToken } = req.body;
      if (captchaToken) {
        await verifyCaptcha(captchaToken).catch(() => {});
      }
      if (!email || !password) {
        res.status(400).json({ error: "email and password are required" });
        return;
      }

      const user = await db.getUserByEmail(email);
      if (!user || !user.passwordHash) {
        res.status(401).json({ error: "Invalid email or password" });
        return;
      }
      const valid = await bcrypt.compare(password, user.passwordHash);
      if (!valid) {
        res.status(401).json({ error: "Invalid email or password" });
        return;
      }

      if (!user.isEmailVerified && user.role !== "admin") {
        res.status(403).json({
          error:
            "Please verify your email before logging in. Check your inbox for the verification link.",
        });
        return;
      }

      // Reject admin logins on the public user endpoint
      // Admins must use the dedicated /portal login page
      if (user.role === "admin") {
        res.status(401).json({ error: "Invalid email or password" });
        return;
      }

      const token = await signToken(user.id);
      const cookieOptions = getSessionCookieOptions(req);
      res.cookie(COOKIE_NAME, token, {
        ...cookieOptions,
        maxAge: SESSION_DURATION_MS,
      });

      // Mark babysitter as online immediately on login (socket also does this but may be delayed)
      if (user.appRole === "babysitter") {
        db.updateSitterActivity(user.id).catch(e =>
          console.error("[Auth] Failed to update sitter activity on login:", e)
        );
      }

      res.json({
        success: true,
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          appRole: user.appRole,
          role: user.role,
        },
      });
    } catch (error) {
      console.error("[Auth] Login failed", error);
      res.status(500).json({ error: "Login failed" });
    }
  });

  // Admin-only login endpoint (used by /portal)
  app.post("/api/auth/admin-login", async (req: Request, res: Response) => {
    try {
      const ip = getClientIp(req);
      if (!checkAuthRateLimit(`admin-login:${ip}`, 3, 15 * 60 * 1000)) {
        res
          .status(429)
          .json({ error: "Too many attempts. Please try again later." });
        return;
      }

      const { email, password } = req.body;
      if (!email || !password) {
        res.status(400).json({ error: "email and password are required" });
        return;
      }

      const user = await db.getUserByEmail(email);
      if (!user || !user.passwordHash) {
        res.status(401).json({ error: "Invalid email or password" });
        return;
      }
      const valid = await bcrypt.compare(password, user.passwordHash);
      if (!valid) {
        res.status(401).json({ error: "Invalid email or password" });
        return;
      }

      if (user.role !== "admin") {
        res.status(401).json({ error: "Invalid email or password" });
        return;
      }

      const token = await signToken(user.id);
      const cookieOptions = getSessionCookieOptions(req);
      res.cookie(COOKIE_NAME, token, {
        ...cookieOptions,
        maxAge: SESSION_DURATION_MS,
      });
      res.json({
        success: true,
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          appRole: user.appRole,
          role: user.role,
        },
      });
    } catch (error) {
      console.error("[Auth] Admin login failed", error);
      res.status(500).json({ error: "Login failed" });
    }
  });
}

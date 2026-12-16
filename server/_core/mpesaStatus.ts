import type { Express, Request, Response, NextFunction } from "express";
import { getBabysitterProfile, upsertBabysitterProfile } from "../db";
import { ENV } from "./env";
import { parse as parseCookieHeader } from "cookie";
import { jwtVerify } from "jose";
import { COOKIE_NAME } from "@shared/const";

const INTASEND_BASE = "https://api.intasend.com/api/v1";

async function requireAuth(req: Request, res: Response, next: NextFunction) {
  try {
    const cookies = parseCookieHeader(req.headers.cookie ?? "");
    const sessionCookie = cookies[COOKIE_NAME];
    if (!sessionCookie) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    const jwtSecret = process.env.JWT_SECRET;
    if (!jwtSecret) {
      res.status(500).json({ error: "Server configuration error" });
      return;
    }
    const secret = new TextEncoder().encode(jwtSecret);
    await jwtVerify(sessionCookie, secret);
    next();
  } catch {
    res.status(401).json({ error: "Unauthorized" });
  }
}

async function checkIntasendInvoice(
  invoiceId: string
): Promise<"COMPLETE" | "FAILED" | "PENDING"> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);

    const res = await fetch(`${INTASEND_BASE}/payment/status/`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${ENV.intasendApiSecret}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ invoice_id: invoiceId }),
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (!res.ok) {
      const text = await res.text();
      console.error(
        `[IntaSend] Invoice status check failed (${res.status}): ${text}`
      );
      return "PENDING";
    }

    const data = await res.json();
    const state: string = data.invoice?.state || "";

    if (state === "COMPLETE") return "COMPLETE";
    if (state === "FAILED" || state === "CANCELED") return "FAILED";
    return "PENDING";
  } catch (err) {
    console.error("[IntaSend] Invoice status check threw:", err);
    return "PENDING";
  }
}

export function registerMpesaStatusRoutes(app: Express) {
  app.get(
    "/api/mpesa/verification-status",
    requireAuth,
    async (req: Request, res: Response) => {
      try {
        const babysitterId = req.query.babysitterId as string;
        if (!babysitterId) {
          res.status(400).json({ error: "babysitterId is required" });
          return;
        }

        const profile = await getBabysitterProfile(Number(babysitterId));
        if (!profile) {
          res.status(404).json({ error: "Babysitter profile not found" });
          return;
        }

        if (profile.mpesaVerified) {
          res.json({
            status: "verified",
            phone: profile.mpesaPhone,
            verifiedAt: profile.mpesaVerifiedAt,
          });
          return;
        }

        if (profile.mpesaVerificationRef) {
          const result = await checkIntasendInvoice(
            profile.mpesaVerificationRef
          );

          if (result === "COMPLETE") {
            await upsertBabysitterProfile(Number(babysitterId), {
              mpesaVerified: true,
              mpesaVerifiedAt: new Date()
                .toISOString()
                .slice(0, 19)
                .replace("T", " "),
            });

            res.json({
              status: "verified",
              phone: profile.mpesaPhone,
            });
            return;
          }

          if (result === "FAILED") {
            res.json({
              status: "failed",
              phone: profile.mpesaPhone,
            });
            return;
          }
        }

        res.json({
          status: "pending",
          phone: profile.mpesaPhone,
        });
      } catch (error) {
        console.error("[M-Pesa] Status check error:", error);
        res.status(500).json({ error: "Failed to check verification status" });
      }
    }
  );
}

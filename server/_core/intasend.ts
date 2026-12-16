import type { Express, Request, Response, NextFunction } from "express";
import { ENV } from "./env";
import { upsertBabysitterProfile } from "../db";
import { parse as parseCookieHeader } from "cookie";
import { jwtVerify } from "jose";
import { COOKIE_NAME } from "@shared/const";
import { createHmac } from "crypto";

const INTASEND_BASE = "https://api.intasend.com/api/v1";

interface StkPushResponse {
  invoice?: {
    invoice_id?: string;
    state?: string;
    api_ref?: string;
  };
  failed?: boolean;
  reason?: string;
}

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

function verifyIntasendSignature(payload: any, signature: string): boolean {
  try {
    const expected = createHmac("sha256", ENV.intasendApiSecret)
      .update(JSON.stringify(payload))
      .digest("hex");
    return signature === expected;
  } catch {
    return false;
  }
}

export function registerIntaSendRoutes(app: Express) {
  app.post(
    "/api/intasend/verify-phone",
    requireAuth,
    async (req: Request, res: Response) => {
      try {
        const { babysitterId, phone } = req.body;

        if (!babysitterId || !phone) {
          res
            .status(400)
            .json({ error: "babysitterId and phone are required" });
          return;
        }

        const { formatPhoneKE } = await import("./phoneUtils");
        const formatted = formatPhoneKE(phone);
        if (!formatted) {
          res.status(400).json({
            error:
              "Invalid Kenyan phone number. Must be a Safaricom number (07XX, 011XX).",
          });
          return;
        }

        const apiRef = `BSC-VERIFY-${babysitterId}-${Date.now()}`;

        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 60000);

        try {
          const body: Record<string, string> = {
            amount: "1",
            phone_number: formatted,
            api_ref: apiRef,
          };

          if (ENV.serverUrl) {
            body.callback_url = `${ENV.serverUrl}/api/intasend/callback`;
          }

          const stkRes = await fetch(
            `${INTASEND_BASE}/payment/mpesa-stk-push/`,
            {
              method: "POST",
              headers: {
                Authorization: `Bearer ${ENV.intasendApiSecret}`,
                "Content-Type": "application/json",
              },
              body: JSON.stringify(body),
              signal: controller.signal,
            }
          );
          clearTimeout(timeout);

          if (!stkRes.ok) {
            const text = await stkRes.text();
            throw new Error(
              `Intasend STK Push failed (${stkRes.status}): ${text}`
            );
          }

          const data: StkPushResponse = await stkRes.json();

          if (data.failed || !data.invoice?.invoice_id) {
            throw new Error(data.reason || "Intasend returned no invoice ID");
          }

          const invoiceId = data.invoice.invoice_id;

          await upsertBabysitterProfile(Number(babysitterId), {
            mpesaPhone: formatted,
            mpesaVerificationRef: invoiceId,
            mpesaVerified: false,
          });

          res.json({ status: "pending", invoiceId });
        } catch (fetchError: any) {
          clearTimeout(timeout);
          if (fetchError.name === "AbortError") {
            throw new Error("Intasend STK Push timed out after 60 seconds");
          }
          throw fetchError;
        }
      } catch (error: any) {
        console.error("[IntaSend] Verify phone error:", error);
        res
          .status(500)
          .json({ error: error.message || "Failed to send verification" });
      }
    }
  );

  app.post("/api/intasend/callback", async (req: Request, res: Response) => {
    try {
      const payload = req.body;

      // Verify HMAC signature
      const sig = req.headers["x-intasend-signature"] as string;
      if (!sig || !verifyIntasendSignature(payload, sig)) {
        console.error("[IntaSend] Callback signature verification failed");
        return res.status(401).json({ error: "Invalid signature" });
      }

      const invoice = payload.invoice || payload;
      const invoiceId = invoice.invoice_id;
      const state = invoice.state;
      const apiRef = invoice.api_ref || "";

      if (!invoiceId) {
        return res.status(400).json({ error: "Missing invoice_id" });
      }

      const babysitterMatch = apiRef.match(/^BSC-VERIFY-(\d+)/);
      if (!babysitterMatch) {
        return res.json({ received: true });
      }

      const babysitterId = Number(babysitterMatch[1]);

      if (state === "COMPLETE") {
        await upsertBabysitterProfile(babysitterId, {
          mpesaVerified: true,
          mpesaVerifiedAt: new Date()
            .toISOString()
            .slice(0, 19)
            .replace("T", " "),
          mpesaVerificationRef: invoiceId,
        });
        console.log(`[IntaSend] Phone verified for babysitter ${babysitterId}`);
      } else if (state === "FAILED") {
        await upsertBabysitterProfile(babysitterId, {
          mpesaVerificationRef: invoiceId,
          mpesaVerified: false,
        });
        console.log(
          `[IntaSend] Verification failed for babysitter ${babysitterId}`
        );
      }

      return res.json({ received: true });
    } catch (error: any) {
      console.error("[IntaSend] Callback error:", error);
      res.status(500).json({ error: "Callback processing failed" });
    }
  });
}

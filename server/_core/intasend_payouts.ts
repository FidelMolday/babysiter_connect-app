import type { Express, Request, Response } from "express";
import { ENV } from "./env";
import {
  updatePayoutQueue,
  updateBooking,
  createNotification,
  getPayoutQueueByBookingId,
  getBookingById,
} from "../db";
import { createHmac } from "crypto";
import { emitPayoutStatus } from "./socket";

const INTASEND_BASE = "https://api.intasend.com/api/v1";

interface B2CTransaction {
  request_reference_id?: string;
  name?: string;
  account: string;
  amount: string;
  narrative?: string;
  status?: string;
  status_code?: string;
  status_description?: string;
}

interface B2CInitiateResponse {
  tracking_id?: string;
  nonce?: string;
  status?: string;
  transactions?: B2CTransaction[];
  file_id?: string;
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

export async function sendB2CPayout(
  amountKes: number,
  phone: string,
  apiRef: string
): Promise<{ payoutId: string }> {
  const body = {
    currency: "KES",
    provider: "MPESA-B2C",
    requires_approval: "NO",
    callback_url: `${ENV.serverUrl}/api/intasend/b2c-callback`,
    transactions: [
      {
        name: "Babysitter Payout",
        account: phone,
        amount: amountKes.toString(),
        narrative: `Payout ref: ${apiRef}`,
      },
    ],
  };

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000);

  try {
    const res = await fetch(`${INTASEND_BASE}/send-money/initiate/`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${ENV.intasendApiSecret}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Intasend B2C payout failed (${res.status}): ${text}`);
    }

    const data: B2CInitiateResponse = await res.json();

    const tx = data.transactions?.[0];
    const payoutId = tx?.request_reference_id || data.tracking_id;
    if (!payoutId) {
      throw new Error(
        `Intasend B2C returned no request_reference_id: ${JSON.stringify(data)}`
      );
    }

    return { payoutId };
  } catch (fetchError: any) {
    if (fetchError.name === "AbortError") {
      throw new Error("Intasend B2C payout timed out after 30 seconds");
    }
    throw fetchError;
  } finally {
    clearTimeout(timeout);
  }
}

export function registerIntasendPayoutWebhook(app: Express) {
  app.post(
    "/api/intasend/b2c-callback",
    async (req: Request, res: Response) => {
      try {
        const payload = req.body;

        // Verify HMAC signature
        const sig = req.headers["x-intasend-signature"] as string;
        if (!sig || !verifyIntasendSignature(payload, sig)) {
          console.error(
            "[Intasend] B2C callback signature verification failed"
          );
          return res.status(401).json({ error: "Invalid signature" });
        }

        const tx = payload.transactions?.[0] || payload;
        const payoutId =
          tx.request_reference_id || tx.transaction_id || payload.tracking_id;

        if (!payoutId) {
          return res
            .status(400)
            .json({ error: "Missing transaction reference" });
        }

        const narrative: string = tx.narrative || "";
        const refMatch = narrative.match(/Payout ref: BSC-PAY-(\d+)-(\d+)/);
        if (!refMatch) {
          return res.json({ received: true });
        }

        const babysitterId = Number(refMatch[1]);
        const bookingId = Number(refMatch[2]);
        const queueEntry = await getPayoutQueueByBookingId(bookingId);

        if (!queueEntry) {
          return res.json({ received: true });
        }

        const booking = await getBookingById(bookingId);
        if (!booking) {
          return res.json({ received: true });
        }

        if (tx.status === "Successful") {
          const now = new Date().toISOString().slice(0, 19).replace("T", " ");

          await updatePayoutQueue(queueEntry.id, {
            status: "completed",
            paidAt: now,
            providerRef: payoutId,
          });

          await updateBooking(bookingId, {
            payoutReleasedAt: now,
            payoutStatus: "completed",
          });

          await createNotification({
            userId: babysitterId,
            type: "payout_processed",
            title: "Payment Sent to M-Pesa",
            message: `Your payment of KES ${queueEntry.amountKes || ""} has been sent to your M-Pesa ${queueEntry.mpesaPhone || "phone"}.`,
            relatedId: bookingId,
          });

          emitPayoutStatus(
            bookingId,
            booking.parentId,
            booking.babysitterId,
            "completed",
            `KES ${queueEntry.amountKes} sent to M-Pesa`
          );

          console.log(
            `[Intasend] B2C payout completed for booking ${bookingId}`
          );
        } else if (tx.status === "Failed") {
          await updatePayoutQueue(queueEntry.id, {
            status: "failed",
            failureReason:
              tx.status_description || "Intasend B2C transfer failed",
          });

          await updateBooking(bookingId, {
            payoutStatus: "failed",
          });

          emitPayoutStatus(
            bookingId,
            booking.parentId,
            booking.babysitterId,
            "failed",
            tx.status_description || "Payout failed"
          );

          console.error(
            `[Intasend] B2C payout failed for booking ${bookingId}: ${tx.status_description}`
          );
        }

        return res.json({ received: true });
      } catch (error: any) {
        console.error("[Intasend] B2C webhook error:", error);
        res.status(500).json({ error: "B2C callback processing failed" });
      }
    }
  );
}

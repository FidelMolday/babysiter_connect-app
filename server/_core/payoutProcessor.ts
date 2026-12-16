import {
  getDb,
  getUserById,
  getPayoutQueueByBookingId,
  getDuePayoutQueueEntries,
  updateBookingPayoutStatus,
} from "../db";
import { bookings, payoutQueue } from "../../drizzle/schema";
import { eq, and, isNull, lt, sql } from "drizzle-orm";
import { getBabysitterProfile } from "../db";
import {
  createTransfer,
  capturePaymentIntent,
  getPaymentIntent,
} from "./stripe";
import { createNotification, updatePayoutQueue } from "../db";
import { usdToKes } from "./forex";
import { emitPayoutStatus } from "./socket";

let isProcessing = false;

/**
 * Auto-completes finished bookings that parents forgot to mark complete.
 * Runs 24 hours after the session end time.
 */
export async function autoCompleteFinishedBookings(): Promise<{
  processed: number;
  errors: number;
}> {
  const db = await getDb();
  if (!db) return { processed: 0, errors: 0 };

  let processed = 0;
  let errors = 0;

  try {
    const now = new Date();
    const candidates = await db
      .select()
      .from(bookings)
      .where(eq(bookings.status, "confirmed"));

    for (const booking of candidates) {
      try {
        let sessionEnd: Date;
        const bookingType = booking.bookingType ?? "hourly";

        const parseSessionDate = (dateStr: string, h: number, m: number) => {
          const [y, mon, d] = dateStr.split("-").map(Number);
          return new Date(y, mon - 1, d, h, m, 0, 0);
        };

        if (bookingType === "hourly" && booking.endTime) {
          const [hours, minutes] = booking.endTime.split(":").map(Number);
          sessionEnd = parseSessionDate(booking.sessionDate, hours, minutes);
        } else if (bookingType === "daily") {
          sessionEnd = parseSessionDate(booking.sessionDate, 23, 59);
        } else {
          const endDate = booking.endDate || booking.sessionDate;
          sessionEnd = parseSessionDate(endDate, 23, 59);
        }

        const autoCompleteThreshold = new Date(
          sessionEnd.getTime() + 24 * 60 * 60 * 1000
        );

        if (now > autoCompleteThreshold) {
          console.log(
            `[PayoutProcessor] Auto-completing booking ${booking.id}`
          );

          if (booking.stripePaymentIntentId) {
            try {
              const { getPaymentIntent } = await import("./stripe");
              const intent = await getPaymentIntent(
                booking.stripePaymentIntentId
              );

              if (bookingType === "hourly") {
                if (intent.status === "requires_capture") {
                  await capturePaymentIntent(booking.stripePaymentIntentId);
                } else if (
                  intent.status === "requires_payment_method" ||
                  intent.status === "canceled"
                ) {
                  console.log(
                    `[PayoutProcessor] Payment for booking ${booking.id} was never authorized. Marking as cancelled.`
                  );
                  await db
                    .update(bookings)
                    .set({
                      status: "cancelled",
                      cancellationReason: "Payment never authorized",
                      cancelledBy: "system",
                    })
                    .where(eq(bookings.id, booking.id));
                  continue;
                } else if (intent.status === "succeeded") {
                  console.log(
                    `[PayoutProcessor] Payment for booking ${booking.id} already succeeded.`
                  );
                } else {
                  console.log(
                    `[PayoutProcessor] Payment for booking ${booking.id} is in state ${intent.status}, skipping.`
                  );
                  continue;
                }
              } else {
                if (intent.status !== "succeeded") {
                  console.log(
                    `[PayoutProcessor] Payment for ${bookingType} booking ${booking.id} is in state ${intent.status}, expected 'succeeded'. Proceeding anyway.`
                  );
                }
              }
            } catch (stripeError: any) {
              if (
                stripeError?.code === "resource_missing" ||
                stripeError?.statusCode === 404
              ) {
                console.log(
                  `[PayoutProcessor] PaymentIntent for booking ${booking.id} no longer exists in Stripe, marking as cancelled.`
                );
                await db
                  .update(bookings)
                  .set({
                    status: "cancelled",
                    cancellationReason: "Payment intent no longer exists",
                    cancelledBy: "system",
                  })
                  .where(eq(bookings.id, booking.id));
                continue;
              }
              console.error(
                `[PayoutProcessor] Error checking/capturing Stripe for booking ${booking.id}:`,
                stripeError.message
              );
              errors++;
              continue;
            }
          }

          await db
            .update(bookings)
            .set({
              status: "completed",
              completedAt: new Date()
                .toISOString()
                .slice(0, 19)
                .replace("T", " "),
            })
            .where(eq(bookings.id, booking.id));

          await createNotification({
            userId: booking.parentId,
            type: "system_alert",
            title: "Booking Auto-Completed",
            message: `Your ${bookingType} booking for ${booking.sessionDate} was auto-completed.`,
            relatedId: booking.id,
          });

          await createNotification({
            userId: booking.babysitterId,
            type: "payout_processed",
            title: "Session Completed",
            message: `The system auto-completed your ${bookingType} booking for ${booking.sessionDate}. Your payment will be processed shortly.`,
            relatedId: booking.id,
          });

          processed++;
        }
      } catch (err) {
        console.error(
          `[PayoutProcessor] Failed to auto-complete booking ${booking.id}:`,
          err
        );
        errors++;
      }
    }
  } catch (error) {
    console.error("[PayoutProcessor] Error in auto-completion loop:", error);
  }

  return { processed, errors };
}

/**
 * Retry an async operation on transient DB errors (connection resets, timeouts, etc.)
 */
async function withRetry<T>(
  fn: () => Promise<T>,
  attempts: number
): Promise<T> {
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (err: any) {
      const isRetryable =
        err?.cause?.code === "ECONNRESET" ||
        err?.cause?.code === "EPIPE" ||
        err?.cause?.code === "ETIMEDOUT" ||
        err?.cause?.code === "ECONNREFUSED" ||
        err?.code === "ECONNRESET" ||
        err?.code === "EPIPE" ||
        err?.code === "ETIMEDOUT" ||
        err?.code === "ECONNREFUSED" ||
        err?.cause?.message?.includes("Connection terminated unexpectedly") ||
        err?.cause?.message?.includes("remaining connection slots");
      if (!isRetryable || i === attempts - 1) throw err;
      console.warn(
        `[PayoutProcessor] Transient DB error, retrying (${i + 1}/${attempts}):`,
        err.message
      );
      await new Promise(r => setTimeout(r, 1000 * (i + 1)));
    }
  }
  throw new Error("Unreachable");
}

/**
 * Finds and fixes stuck payout queue entries:
 * 1. "processing" entries with NULL providerRef stuck >5 min → reset to "pending"
 * 2. "completed" queue entries where booking payoutReleasedAt is NULL → update booking
 */
async function resurrectStuckPayouts(): Promise<void> {
  const db = await getDb();
  if (!db) return;

  const stuckProcessing = await db
    .select()
    .from(payoutQueue)
    .where(
      and(
        eq(payoutQueue.status, "processing"),
        isNull(payoutQueue.providerRef),
        sql`${payoutQueue.processAfter} < NOW() - INTERVAL '5 minutes'`
      )
    );

  for (const entry of stuckProcessing) {
    console.log(
      `[PayoutProcessor] Resurrecting stuck processing entry ${entry.id} for booking ${entry.bookingId}`
    );
    await updatePayoutQueue(entry.id, {
      status: "pending",
      lastError: "Reset from stuck processing state",
    });
  }

  const staleCompleted = await db
    .select()
    .from(payoutQueue)
    .innerJoin(bookings, eq(payoutQueue.bookingId, bookings.id))
    .where(
      and(
        eq(payoutQueue.status, "completed"),
        isNull(bookings.payoutReleasedAt)
      )
    );

  for (const { payout_queue: entry, bookings: booking } of staleCompleted) {
    console.log(
      `[PayoutProcessor] Fixing completed queue entry ${entry.id} for booking ${entry.bookingId} — missing payoutReleasedAt`
    );
    const dbNow = new Date().toISOString().slice(0, 19).replace("T", " ");
    await db
      .update(bookings)
      .set({ payoutStatus: "completed", payoutReleasedAt: dbNow })
      .where(eq(bookings.id, entry.bookingId));
  }
}

/**
 * Process due payout queue entries — those past the 1-hour hold/dispute window.
 * Runs frequently (every 30s) and uses a mutex to prevent overlap.
 * Each entry is verified against booking.status = 'completed' to handle disputes.
 */
export async function processDuePayouts(): Promise<{
  processed: number;
  errors: number;
}> {
  if (isProcessing) {
    console.log("[PayoutProcessor] Previous run still in progress, skipping");
    return { processed: 0, errors: 0 };
  }

  isProcessing = true;
  let processed = 0;
  let errors = 0;

  try {
    await resurrectStuckPayouts();
    const dueEntries = await withRetry(() => getDuePayoutQueueEntries(), 2);
    if (dueEntries.length === 0) return { processed: 0, errors: 0 };

    console.log(
      `[PayoutProcessor] Processing ${dueEntries.length} due payout queue entries`
    );

    for (const row of dueEntries) {
      const entry = row.payout_queue;
      const booking = row.bookings;

      try {
        // Double-check booking is still completed (not disputed/cancelled during the hold)
        if (booking.status !== "completed") {
          console.log(
            `[PayoutProcessor] Booking ${entry.bookingId} status changed to ${booking.status}, skipping payout`
          );
          await updatePayoutQueue(entry.id, {
            status: "cancelled",
            failureReason: `Booking status changed to ${booking.status} during hold period`,
          });
          await updateBookingPayoutStatus(entry.bookingId, "none");
          continue;
        }

        const profile = await getBabysitterProfile(entry.babysitterId);
        if (!profile) {
          console.log(
            `[PayoutProcessor] No profile for babysitter ${entry.babysitterId}, skipping`
          );
          await updatePayoutQueue(entry.id, {
            status: "failed",
            failureReason: "Babysitter profile not found",
          });
          await updateBookingPayoutStatus(entry.bookingId, "failed");
          errors++;
          continue;
        }

        if (entry.payoutMethod === "stripe") {
          // ── Stripe Connect payout ──
          if (!profile.stripeConnectAccountId) {
            await updatePayoutQueue(entry.id, {
              status: "failed",
              failureReason:
                "No payment method configured. Please set up Stripe Connect in payout settings.",
            });
            await updateBookingPayoutStatus(entry.bookingId, "failed");
            await createNotification({
              userId: entry.babysitterId,
              type: "payout_processed",
              title: "Payment Method Required",
              message:
                "Please connect a Stripe account in your payout settings to receive your payment for booking #" +
                entry.bookingId +
                ".",
              relatedId: entry.bookingId,
            });
            errors++;
            continue;
          }

          await updatePayoutQueue(entry.id, { status: "processing" });
          await updateBookingPayoutStatus(entry.bookingId, "processing");
          emitPayoutStatus(
            entry.bookingId,
            booking.parentId,
            booking.babysitterId,
            "processing",
            "Processing Stripe transfer..."
          );

          let chargeId = entry.stripeChargeId;
          if (!chargeId && booking.stripePaymentIntentId) {
            try {
              const intent = await getPaymentIntent(
                booking.stripePaymentIntentId
              );
              chargeId =
                typeof intent.latest_charge === "string"
                  ? intent.latest_charge
                  : intent.latest_charge?.id;
            } catch (e) {
              console.error(
                `[PayoutProcessor] Failed to get charge for booking ${entry.bookingId}:`,
                e
              );
            }
          }
          if (!chargeId) {
            throw new Error("No charge ID available for Stripe transfer");
          }

          const transfer = await createTransfer(
            Number(entry.amountKes),
            (entry.currency || "usd").toLowerCase(),
            profile.stripeConnectAccountId,
            chargeId
          );

          await updatePayoutQueue(entry.id, {
            status: "completed",
            providerRef: transfer.id,
            paidAt: new Date().toISOString().slice(0, 19).replace("T", " "),
          });
          const dbNow = new Date().toISOString().slice(0, 19).replace("T", " ");
          const payoutDb = await getDb();
          if (payoutDb) {
            await payoutDb
              .update(bookings)
              .set({ payoutStatus: "completed", payoutReleasedAt: dbNow })
              .where(eq(bookings.id, entry.bookingId));
          }
          emitPayoutStatus(
            entry.bookingId,
            booking.parentId,
            booking.babysitterId,
            "completed",
            "Transfer complete"
          );

          await createNotification({
            userId: entry.babysitterId,
            type: "payout_processed",
            title: "Payment Sent!",
            message: `$${Number(entry.amountKes).toFixed(2)} has been transferred to your connected account.`,
            relatedId: entry.bookingId,
          });

          console.log(
            `[PayoutProcessor] Stripe transfer completed for booking ${entry.bookingId}: $${entry.amountKes}`
          );
          processed++;
        } else {
          // ── M-Pesa / IntaSend B2C payout ──
          if (!profile.mpesaPhone) {
            await updatePayoutQueue(entry.id, {
              status: "failed",
              failureReason:
                "No M-Pesa number configured. Please add your M-Pesa number in payout settings.",
            });
            await updateBookingPayoutStatus(entry.bookingId, "failed");
            await createNotification({
              userId: entry.babysitterId,
              type: "payout_processed",
              title: "Payment Method Required",
              message:
                "Please add an M-Pesa number in your payout settings to receive your KES " +
                entry.amountKes +
                " payment for booking #" +
                entry.bookingId +
                ".",
              relatedId: entry.bookingId,
            });
            errors++;
            continue;
          }

          await updatePayoutQueue(entry.id, { status: "processing" });
          await updateBookingPayoutStatus(entry.bookingId, "processing");
          emitPayoutStatus(
            entry.bookingId,
            booking.parentId,
            booking.babysitterId,
            "processing",
            "Sending to M-Pesa..."
          );

          const { sendB2CPayout } = await import("./intasend_payouts");
          const reference = `BSC-PAY-${entry.babysitterId}-${entry.bookingId}`;
          const result = await sendB2CPayout(
            Number(entry.amountKes),
            profile.mpesaPhone,
            reference
          );

          await updatePayoutQueue(entry.id, {
            status: "processing",
            providerRef: result.payoutId,
          });

          console.log(
            `[PayoutProcessor] Intasend B2C payout initiated for booking ${entry.bookingId}: KES ${entry.amountKes}`
          );
          processed++;
        }
      } catch (error: any) {
        errors++;
        const retryCount = (entry.retryCount ?? 0) + 1;
        const maxRetries = 3;

        console.error(
          `[PayoutProcessor] B2C failed for booking ${entry.bookingId} (attempt ${retryCount}/${maxRetries}):`,
          error.message
        );

        if (retryCount >= maxRetries) {
          await updatePayoutQueue(entry.id, {
            status: "failed",
            retryCount,
            lastError: error.message,
            failureReason: error.message,
          });
          await updateBookingPayoutStatus(entry.bookingId, "failed");
          emitPayoutStatus(
            entry.bookingId,
            booking.parentId,
            booking.babysitterId,
            "failed",
            error.message
          );
          await createNotification({
            userId: entry.babysitterId,
            type: "payout_processed",
            title: "Payment Failed",
            message: `Your payment of KES ${entry.amountKes} could not be processed after ${maxRetries} attempts. Please contact support.`,
            relatedId: entry.bookingId,
          });
        } else {
          const backoffMs = 5 * 60 * 1000 * Math.pow(2, retryCount - 1); // 5min, 10min, 20min
          const nextRetryAt = new Date(Date.now() + backoffMs);
          await updatePayoutQueue(entry.id, {
            status: "pending",
            retryCount,
            lastError: error.message,
            nextRetryAt: nextRetryAt
              .toISOString()
              .slice(0, 19)
              .replace("T", " "),
          });
          console.log(
            `[PayoutProcessor] Will retry booking ${entry.bookingId} after ${backoffMs / 1000}s`
          );
        }
      }
    }
  } catch (error) {
    console.error("[PayoutProcessor] Error in processDuePayouts:", error);
  } finally {
    isProcessing = false;
  }

  return { processed, errors };
}

/**
 * Fallback: process completed bookings that don't have a payout queue entry yet.
 * This catches bookings that were completed before this feature was deployed.
 */
export async function processPendingPayouts(): Promise<{
  processed: number;
  errors: number;
}> {
  const db = await getDb();
  if (!db) {
    console.error("[PayoutProcessor] Database not available");
    return { processed: 0, errors: 0 };
  }

  let processed = 0;
  let errors = 0;

  try {
    const pendingPayouts = await db
      .select()
      .from(bookings)
      .where(
        and(
          eq(bookings.status, "completed"),
          eq(bookings.payoutStatus, "none"),
          isNull(bookings.payoutReleasedAt)
        )
      );

    console.log(
      `[PayoutProcessor] Found ${pendingPayouts.length} completed bookings without payout queue entry`
    );

    for (const booking of pendingPayouts) {
      try {
        const profile = await getBabysitterProfile(booking.babysitterId);
        if (!profile) continue;

        if (profile.payoutMethod === "mpesa" && profile.country === "Kenya") {
          const existingQueue = await getPayoutQueueByBookingId(booking.id);
          if (existingQueue) {
            await updateBookingPayoutStatus(
              booking.id,
              existingQueue.status as any
            );
            continue;
          }

          if (!profile.mpesaVerified || !profile.mpesaPhone) {
            await createNotification({
              userId: booking.babysitterId,
              type: "payout_processed",
              title: "M-Pesa Verification Required",
              message:
                "Please verify your M-Pesa number to receive your payment. Go to Payout Settings.",
              relatedId: booking.id,
            });
            continue;
          }

          let amountKes: number;
          let fxRate: number;
          if ((booking.currency || "USD") === "KES") {
            amountKes = Number(booking.babysitterPayout);
            fxRate = 1;
          } else {
            const result = await usdToKes(Number(booking.babysitterPayout));
            amountKes = result.kesAmount;
            fxRate = result.rate;
          }

          const processAfter = new Date(Date.now())
            .toISOString()
            .slice(0, 19)
            .replace("T", " ");
          await db.insert(payoutQueue).values({
            bookingId: booking.id,
            babysitterId: booking.babysitterId,
            amountKes: String(amountKes),
            mpesaPhone: profile.mpesaPhone,
            fxRateUsed: String(fxRate),
            status: "pending",
            processAfter,
          });

          await updateBookingPayoutStatus(booking.id, "queued");
          console.log(
            `[PayoutProcessor] Created payout queue entry for legacy booking ${booking.id}: KES ${amountKes}`
          );
          processed++;
        }

        if (["stripe_connect"].includes(profile.payoutMethod)) {
          if (!profile.stripeConnectAccountId || !booking.stripePaymentIntentId)
            continue;

          let chargeId: string | undefined;
          try {
            const { getPaymentIntent } = await import("./stripe");
            const intent = await getPaymentIntent(
              booking.stripePaymentIntentId!
            );
            chargeId =
              typeof intent.latest_charge === "string"
                ? intent.latest_charge
                : intent.latest_charge?.id;
          } catch (stripeError: any) {
            if (
              stripeError?.code === "resource_missing" ||
              stripeError?.statusCode === 404
            ) {
              await db
                .update(bookings)
                .set({
                  payoutReleasedAt: new Date(),
                  payoutStatus: "completed",
                })
                .where(eq(bookings.id, booking.id));
              continue;
            }
            throw stripeError;
          }

          if (!chargeId) continue;

          await createTransfer(
            Number(booking.babysitterPayout),
            (booking.currency || "usd").toLowerCase(),
            profile.stripeConnectAccountId,
            chargeId
          );

          await db
            .update(bookings)
            .set({ payoutReleasedAt: new Date(), payoutStatus: "completed" })
            .where(eq(bookings.id, booking.id));

          await createNotification({
            userId: booking.babysitterId,
            type: "payout_processed",
            title: "Payout Sent!",
            message: `$${Number(booking.babysitterPayout).toFixed(2)} has been transferred to your connected account.`,
            relatedId: booking.id,
          });

          processed++;
        }
      } catch (error) {
        errors++;
        console.error(
          `[PayoutProcessor] Failed to process legacy payout for booking ${booking.id}:`,
          error
        );
      }
    }
  } catch (error) {
    console.error("[PayoutProcessor] Error in processPendingPayouts:", error);
  }

  return { processed, errors };
}

/**
 * Start background payout processors:
 * - Fast scheduler: processes due payout queue entries every 30 seconds
 * - Slow scheduler: auto-completes stale bookings every hour
 * - Legacy fallback: catches old bookings every 15 minutes
 */
export function startPayoutProcessor(
  intervalMs: number = 60 * 60 * 1000
): NodeJS.Timeout[] {
  console.log("[PayoutProcessor] Starting payout processors...");
  const intervals: NodeJS.Timeout[] = [];

  // Fast scheduler: process due payouts every 30 seconds
  const fastInterval = setInterval(() => {
    processDuePayouts().catch(err =>
      console.error("[PayoutProcessor] Fast run failed:", err)
    );
  }, 30000);
  fastInterval.unref();
  intervals.push(fastInterval);

  // Run fast scheduler once immediately
  processDuePayouts().catch(err =>
    console.error("[PayoutProcessor] Initial fast run failed:", err)
  );

  // Slow scheduler: auto-complete stale bookings
  const autoCompleteInterval = setInterval(async () => {
    try {
      const results = await autoCompleteFinishedBookings();
      if (results.processed > 0 || results.errors > 0) {
        console.log(
          `[PayoutProcessor] Auto-complete: ${results.processed} processed, ${results.errors} errors`
        );
      }
      // Also run legacy fallback for old bookings without queue entries
      const legacyResults = await processPendingPayouts();
      if (legacyResults.processed > 0 || legacyResults.errors > 0) {
        console.log(
          `[PayoutProcessor] Legacy fallback: ${legacyResults.processed} processed, ${legacyResults.errors} errors`
        );
      }
    } catch (err) {
      console.error("[PayoutProcessor] Slow run failed:", err);
    }
  }, intervalMs);
  autoCompleteInterval.unref();
  intervals.push(autoCompleteInterval);

  return intervals;
}

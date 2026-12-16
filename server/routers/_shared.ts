import { TRPCError } from "@trpc/server";
import { randomBytes } from "crypto";
import { getAdminUsers, createNotification } from "../db";
import type { BookingType } from "../../drizzle/schema";

// ─── Input sanitization ───────────────────────────────────────────────────────
function sanitize(str: string | null | undefined): string {
  if (!str) return "";
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#x27;");
}

// ─── In-memory rate limiter ───────────────────────────────────────────────────
const rateLimitStore = new Map<string, { count: number; resetAt: number }>();
function rateLimit(key: string, maxRequests: number, windowMs: number): void {
  const now = Date.now();
  const entry = rateLimitStore.get(key);
  if (!entry || now > entry.resetAt) {
    rateLimitStore.set(key, { count: 1, resetAt: now + windowMs });
    return;
  }
  entry.count++;
  if (entry.count > maxRequests) {
    throw new TRPCError({
      code: "TOO_MANY_REQUESTS",
      message: "Too many requests. Please try again later.",
    });
  }
}
// Clean up stale entries every 5 minutes
setInterval(
  () => {
    const now = Date.now();
    rateLimitStore.forEach((entry, key) => {
      if (now > entry.resetAt) rateLimitStore.delete(key);
    });
  },
  5 * 60 * 1000
).unref();

// ─── Config ───────────────────────────────────────────────────────────────────
const KES_RATE = Number(process.env.KES_RATE) || 130;

// ─── Helpers ──────────────────────────────────────────────────────────────────
interface RateProfile {
  hourlyRate?: string | number | null;
  dailyRate?: string | number | null;
  monthlyRate?: string | number | null;
}

function calcBookingAmounts(
  bookingType: BookingType,
  profile: RateProfile,
  params: { hours?: number; numberOfDays?: number },
  currency?: string,
  isEmergency?: boolean
) {
  const hourlyRate = Number(profile.hourlyRate ?? 0);
  const dailyRate = Number(profile.dailyRate ?? 0);
  const monthlyRate = Number(profile.monthlyRate ?? 0);

  let grossAmount: number;

  switch (bookingType) {
    case "hourly": {
      const hours = params.hours ?? 0;
      if (hours <= 0)
        throw new TRPCError({ code: "BAD_REQUEST", message: "Invalid hours" });
      grossAmount = hourlyRate * hours;
      break;
    }
    case "daily": {
      if (dailyRate <= 0)
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Babysitter has not set a daily rate",
        });
      grossAmount = dailyRate;
      break;
    }
    case "monthly": {
      if (monthlyRate <= 0)
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Babysitter has not set a monthly rate",
        });
      const days = params.numberOfDays ?? 30;
      grossAmount = (monthlyRate / 30) * days;
      break;
    }
  }

  const babysitterPayout = grossAmount;
  const emergencySurcharge = isEmergency ? grossAmount * 0.25 : 0;
  const platformFee = grossAmount * 0.15 + emergencySurcharge;
  const totalAmount = grossAmount + platformFee;
  return {
    grossAmount,
    platformFee,
    totalAmount,
    babysitterPayout,
    currency: currency || "USD",
  };
}

function calcHours(startTime: string, endTime: string): number {
  const [sh, sm] = startTime.split(":").map(Number);
  const [eh, em] = endTime.split(":").map(Number);

  if (
    sh === undefined ||
    sm === undefined ||
    eh === undefined ||
    em === undefined
  )
    return 0;

  const startMinutes = sh * 60 + sm;
  let endMinutes = eh * 60 + em;

  // Handle overnight sessions (e.g., 22:00 to 02:00)
  if (endMinutes < startMinutes) {
    endMinutes += 24 * 60;
  }

  return (endMinutes - startMinutes) / 60;
}

function generateSecureToken(): string {
  return randomBytes(32).toString("hex");
}

// Helper to handle email errors with proper logging and admin notification
async function handleEmailError(
  error: Error,
  emailType: string,
  recipient: string,
  bookingId?: number
): Promise<void> {
  console.error(`[Email] Failed to send ${emailType} to ${recipient}:`, error);
  // Create internal admin notification about email failure
  try {
    const adminUsers = await getAdminUsers();
    for (const admin of adminUsers) {
      await createNotification({
        userId: admin.id,
        type: "system_error",
        title: "Email Delivery Failed",
        message: `Failed to send ${emailType} to ${recipient}. Please check email service.${bookingId ? ` Booking: #${bookingId}` : ""}`,
        relatedId: bookingId,
      });
    }
  } catch (notifyError) {
    console.error(
      "[Email][Critical] Failed to notify admins about email failure:",
      notifyError
    );
  }
}

// ─── App Router ───────────────────────────────────────────────────────────────
declare global {
  var __rateLimitStore: Map<string, number[]> | undefined;
}

export {
  sanitize,
  rateLimit,
  calcBookingAmounts,
  calcHours,
  generateSecureToken,
  handleEmailError,
  KES_RATE,
};
export type { RateProfile };

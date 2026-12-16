import {
  getDb,
  updateUser,
  getBabysitterProfile,
  getProfileCompleteness,
} from "../db";
import {
  createNotification,
  getNotificationByType,
} from "../db/notifications.db";
import { users } from "../../drizzle/schema";
import { eq, and, lte } from "drizzle-orm";
import { randomBytes } from "crypto";
import {
  sendEmailVerificationReminderEmail,
  sendOnboardingReminderEmail,
  sendProfileCompletionReminderEmail,
} from "./email";
import { ENV } from "./env";

const FRONTEND_URL = ENV.frontendUrl || "https://babysitterconnect.tech";

async function processEmailVerificationReminders() {
  const db = await getDb();
  if (!db) return 0;

  const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 19)
    .replace("T", " ");

  const candidates = await db
    .select()
    .from(users)
    .where(
      and(
        eq(users.isEmailVerified, false),
        lte(users.createdAt, cutoff)
      )
    );

  let sent = 0;
  for (const user of candidates) {
    try {
      const existing = await getNotificationByType(
        user.id,
        "reminder_verify_email"
      );
      if (existing) continue;

      const token = randomBytes(32).toString("hex");
      const expires = new Date(Date.now() + 24 * 60 * 60 * 1000)
        .toISOString()
        .slice(0, 19)
        .replace("T", " ");

      await updateUser(user.id, {
        verificationToken: token,
        verificationTokenExpires: expires,
      });

      const verificationLink = `${FRONTEND_URL}/verify-email?token=${token}`;
      await sendEmailVerificationReminderEmail(
        user.email!,
        user.name ?? "there",
        verificationLink
      );

      await createNotification({
        userId: user.id,
        type: "reminder_verify_email",
        title: "Verify your email",
        message:
          "You haven't verified your email yet. Check your inbox for a new verification link.",
      });

      sent++;
      console.log(
        `[OnboardingReminder] Sent email verification reminder to user ${user.id} (${user.email})`
      );
    } catch (err) {
      console.error(
        `[OnboardingReminder] Error processing email verification for user ${user.id}:`,
        err
      );
    }
  }
  return sent;
}

async function processOnboardingStepReminders() {
  const db = await getDb();
  if (!db) return 0;

  const cutoff = new Date(Date.now() - 48 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 19)
    .replace("T", " ");

  const candidates = await db
    .select()
    .from(users)
    .where(
      and(
        eq(users.appRole, "babysitter"),
        eq(users.onboardingCompleted, false),
        lte(users.createdAt, cutoff)
      )
    );

  let sent = 0;
  for (const user of candidates) {
    try {
      const existing = await getNotificationByType(
        user.id,
        "reminder_onboarding"
      );
      if (existing) continue;

      const onboardingLink = `${FRONTEND_URL}/onboarding/babysitter`;
      await sendOnboardingReminderEmail(
        user.email!,
        user.name ?? "there",
        onboardingLink
      );

      await createNotification({
        userId: user.id,
        type: "reminder_onboarding",
        title: "Finish your babysitter profile",
        message:
          "Complete your profile setup so families can find and book you.",
      });

      sent++;
      console.log(
        `[OnboardingReminder] Sent onboarding reminder to user ${user.id} (${user.email})`
      );
    } catch (err) {
      console.error(
        `[OnboardingReminder] Error processing onboarding for user ${user.id}:`,
        err
      );
    }
  }
  return sent;
}

async function processProfileCompletionReminders() {
  const db = await getDb();
  if (!db) return 0;

  const cutoff = new Date(Date.now() - 72 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 19)
    .replace("T", " ");

  const candidates = await db
    .select()
    .from(users)
    .where(
      and(
        eq(users.appRole, "babysitter"),
        eq(users.onboardingCompleted, true),
        lte(users.createdAt, cutoff)
      )
    );

  let sent = 0;
  for (const user of candidates) {
    try {
      const existing = await getNotificationByType(
        user.id,
        "reminder_profile"
      );
      if (existing) continue;

      const profile = await getBabysitterProfile(user.id);
      if (!profile) continue;

      const completeness = getProfileCompleteness(profile);
      if (completeness.complete) continue;

      const displayNames: Record<string, string> = {
        hourlyRate: "Hourly rate",
        dailyRate: "Daily rate",
        monthlyRate: "Monthly rate",
        city: "Location (city)",
        languages: "Languages spoken",
        bio: "Bio / About you",
        yearsExperience: "Years of experience",
      };

      const missingLabels = completeness.missing.map(
        (f: string) => displayNames[f] || f
      );

      const editLink = `${FRONTEND_URL}/babysitter-dashboard/edit`;
      await sendProfileCompletionReminderEmail(
        user.email!,
        user.name ?? "there",
        missingLabels,
        editLink
      );

      await createNotification({
        userId: user.id,
        type: "reminder_profile",
        title: "Your profile needs attention",
        message: `Missing: ${missingLabels.join(", ")}. Update your profile to appear in search results.`,
      });

      sent++;
      console.log(
        `[OnboardingReminder] Sent profile completion reminder to user ${user.id} (${user.email}): missing ${missingLabels.join(", ")}`
      );
    } catch (err) {
      console.error(
        `[OnboardingReminder] Error processing profile for user ${user.id}:`,
        err
      );
    }
  }
  return sent;
}

export async function processOnboardingReminders() {
  const verifySent = await processEmailVerificationReminders();
  const onboardingSent = await processOnboardingStepReminders();
  const profileSent = await processProfileCompletionReminders();
  return { verifySent, onboardingSent, profileSent };
}

export function startOnboardingReminderProcessor(intervalMs = 60 * 60 * 1000) {
  console.log("[OnboardingReminder] Starting onboarding reminder processor...");

  const interval = setInterval(async () => {
    try {
      const result = await processOnboardingReminders();
      const total =
        result.verifySent + result.onboardingSent + result.profileSent;
      if (total > 0) {
        console.log(
          `[OnboardingReminder] Sent ${total} reminders (verify: ${result.verifySent}, onboarding: ${result.onboardingSent}, profile: ${result.profileSent})`
        );
      }
    } catch (err) {
      console.error("[OnboardingReminder] Periodic run failed:", err);
    }
  }, intervalMs);

  interval.unref();
  return interval;
}

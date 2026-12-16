import { getDb, getUserById } from "../db";
import { bookings } from "../../drizzle/schema";
import { eq, and, sql, gte, lte } from "drizzle-orm";
import { sendSessionReminderEmail } from "./email";
import { sendSmsSafe, sendSmsToBoth } from "./sms";

/**
 * Finds confirmed bookings starting in approximately 1 hour and sends reminder emails
 */
export async function processSessionReminders() {
  const db = await getDb();
  if (!db) return { processed: 0, errors: 0 };

  let processed = 0;
  let errors = 0;

  try {
    // Find bookings that start in 55-65 minutes and haven't been reminded
    // For simplicity, we'll check bookings for today and verify time
    const now = new Date();
    const oneHourFromNow = new Date(now.getTime() + 60 * 60 * 1000);

    // Format date for MySQL
    const todayStr = now.toISOString().split("T")[0];

    // This is a simplified check. In a production app, you'd track 'reminderSent' status
    // to avoid duplicate emails if the processor runs multiple times.
    // For this MVP, we'll assume it runs every 10 mins and target a small window.

    const upcomingBookings = await db
      .select()
      .from(bookings)
      .where(
        and(
          eq(bookings.status, "confirmed"),
          eq(bookings.sessionDate, todayStr),
          eq(bookings.reminderSent, false)
        )
      );

    for (const booking of upcomingBookings) {
      try {
        // Skip non-hourly bookings (daily/monthly handled separately)
        const bookingType = booking.bookingType ?? "hourly";
        if (bookingType !== "hourly") continue;

        if (!booking.startTime) continue;
        const [hours, minutes] = booking.startTime.split(":").map(Number);
        const bookingTime = new Date(booking.sessionDate);
        bookingTime.setHours(hours, minutes, 0, 0);

        const diffMs = bookingTime.getTime() - now.getTime();
        const diffMins = diffMs / (1000 * 60);

        // Send reminder if less than 70 minutes away
        if (diffMins <= 70 && diffMins > 0) {
          const parent = await getUserById(booking.parentId);
          const babysitter = await getUserById(booking.babysitterId);

          if (parent?.email) {
            await sendSessionReminderEmail({
              email: parent.email,
              name: parent.name ?? "Parent",
              babysitterName: babysitter?.name ?? "Babysitter",
              sessionDate: todayStr,
              startTime: booking.startTime,
            });
          }

          if (babysitter?.email) {
            await sendSessionReminderEmail({
              email: babysitter.email,
              name: babysitter.name ?? "Babysitter",
              babysitterName: "Your upcoming session",
              sessionDate: todayStr,
              startTime: booking.startTime,
            });
          }

          await sendSmsToBoth(
            parent?.phone,
            babysitter?.phone,
            `BabySitter Connect: Reminder - your session with ${babysitter?.name ?? "your babysitter"} starts at ${booking.startTime} today.`,
            `BabySitter Connect: Reminder - your session starts at ${booking.startTime} today.`,
            "session reminder"
          );

          // Mark as sent
          await db
            .update(bookings)
            .set({ reminderSent: true })
            .where(eq(bookings.id, booking.id));
          processed++;
        }
      } catch (err) {
        console.error(
          `[ReminderProcessor] Error processing booking ${booking.id}:`,
          err
        );
        errors++;
      }
    }
  } catch (error) {
    console.error("[ReminderProcessor] Critical error:", error);
  }

  return { processed, errors };
}

export function startReminderProcessor(intervalMs = 10 * 60 * 1000) {
  console.log("[ReminderProcessor] Starting reminder processor...");

  const interval = setInterval(async () => {
    try {
      const { processed, errors } = await processSessionReminders();
      if (processed > 0 || errors > 0) {
        console.log(
          `[ReminderProcessor] Periodic run: ${processed} reminded, ${errors} errors`
        );
      }
    } catch (err) {
      console.error("[ReminderProcessor] Periodic run failed:", err);
    }
  }, intervalMs);

  interval.unref();
  return interval;
}

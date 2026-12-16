import { and, desc, eq, gte, lte, sql } from "drizzle-orm";
import { bookings, gpsTrail, sessionEvents } from "../../drizzle/schema";
import { getDb } from "./connection";

export async function createBooking(data: typeof bookings.$inferInsert) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  const result = await db.insert(bookings).values(data);
  return result[0];
}

export async function createRecurringChildBookings(
  parentBookingId: number,
  sessionDate: string,
  startTime: string | null | undefined,
  endTime: string | null | undefined,
  endDate: string | null | undefined,
  repeatFrequency: string,
  repeatInterval: number,
  repeatEnd: string,
  parentId: number,
  babysitterId: number,
  bookingType: string,
  grossAmount: number,
  platformFee: number,
  totalAmount: number,
  babysitterPayout: number,
  numberOfDays: number | null,
  currency: string
) {
  const db = await getDb();
  if (!db) return;

  const occurrences: Array<{ date: string; endDate: string | null }> = [];
  const nextDate = new Date(sessionDate);
  const end = new Date(repeatEnd);
  let intervalDays: number;

  switch (repeatFrequency) {
    case "weekly":
      intervalDays = 7 * repeatInterval;
      break;
    case "biweekly":
      intervalDays = 14 * repeatInterval;
      break;
    case "monthly":
      intervalDays = 30 * repeatInterval;
      break;
    default:
      return;
  }

  while (true) {
    nextDate.setDate(nextDate.getDate() + intervalDays);
    if (nextDate > end) break;

    const dateStr = nextDate.toISOString().split("T")[0];
    let childEndDate: string | null = null;
    if (endDate) {
      const ed = new Date(endDate);
      ed.setDate(ed.getDate() + intervalDays * (occurrences.length + 1));
      childEndDate = ed.toISOString().split("T")[0];
    }

    occurrences.push({ date: dateStr, endDate: childEndDate });
    if (occurrences.length >= 52) break; // safety limit
  }

  for (const occ of occurrences) {
    await db.insert(bookings).values({
      parentId,
      babysitterId,
      sessionDate: occ.date,
      bookingType: bookingType as any,
      endDate: occ.endDate ?? endDate,
      startTime: startTime ?? null,
      endTime: endTime ?? null,
      numberOfDays,
      grossAmount: String(grossAmount),
      platformFee: String(platformFee),
      totalAmount: String(totalAmount),
      babysitterPayout: String(babysitterPayout),
      status: "pending",
      currency,
      parentBookingId,
      repeatFrequency,
      repeatInterval,
      repeatEndDate: repeatEnd,
    });
  }
}

export async function getBookingById(id: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db
    .select()
    .from(bookings)
    .where(eq(bookings.id, id))
    .limit(1);
  return result[0];
}

export async function getBookingsForUser(
  userId: number,
  role: "parent" | "babysitter",
  dateRange?: { startDate?: string; endDate?: string }
) {
  const db = await getDb();
  if (!db) return [];
  const conditions: any[] = [
    role === "parent"
      ? eq(bookings.parentId, userId)
      : eq(bookings.babysitterId, userId),
  ];
  if (dateRange?.startDate)
    conditions.push(gte(bookings.sessionDate, dateRange.startDate));
  if (dateRange?.endDate)
    conditions.push(lte(bookings.sessionDate, dateRange.endDate));
  return db
    .select()
    .from(bookings)
    .where(and(...conditions))
    .orderBy(desc(bookings.createdAt));
}

export async function updateBooking(
  id: number,
  data: Partial<typeof bookings.$inferInsert>
) {
  const db = await getDb();
  if (!db) return;
  await db.update(bookings).set(data).where(eq(bookings.id, id));
}

export async function getAllBookings(limit = 50, offset = 0) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(bookings)
    .orderBy(desc(bookings.createdAt))
    .limit(limit)
    .offset(offset);
}

// ─── Session Check-In/Out ────────────────────────────────────────────────────

export async function createSessionEvent(
  data: typeof sessionEvents.$inferInsert
) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  const result = await db.insert(sessionEvents).values(data);
  return result[0] ?? null;
}

export async function getSessionEvents(bookingId: number) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(sessionEvents)
    .where(eq(sessionEvents.bookingId, bookingId))
    .orderBy(sessionEvents.timestamp);
}

export async function getAllSessionEvents() {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(sessionEvents)
    .orderBy(desc(sessionEvents.timestamp))
    .limit(200);
}

// ─── GPS Trail ────────────────────────────────────────────────────────────────

export async function insertGpsPoint(data: typeof gpsTrail.$inferInsert) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  const result = await db.insert(gpsTrail).values(data);
  return result[0] ?? null;
}

export async function insertGpsPoints(data: (typeof gpsTrail.$inferInsert)[]) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  if (data.length === 0) return [];
  const result = await db.insert(gpsTrail).values(data);
  return result;
}

export async function getGpsTrail(bookingId: number) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(gpsTrail)
    .where(eq(gpsTrail.bookingId, bookingId))
    .orderBy(gpsTrail.timestamp);
}

// ─── Session Queries ─────────────────────────────────────────────────────────

export async function getCompletedBookingCount(babysitterId: number) {
  const db = await getDb();
  if (!db) return 0;
  const result = await db
    .select({ count: sql<number>`COUNT(*)` })
    .from(bookings)
    .where(
      and(
        eq(bookings.babysitterId, babysitterId),
        eq(bookings.status, "completed")
      )
    )
    .execute();
  return Number(result[0]?.count ?? 0);
}

export async function getActiveSessionForBabysitter(babysitterId: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db
    .select()
    .from(bookings)
    .where(
      and(
        eq(bookings.babysitterId, babysitterId),
        eq(bookings.sessionStatus, "active")
      )
    )
    .limit(1);
  return result[0] ?? null;
}

export async function getActiveSessionForParent(parentId: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db
    .select()
    .from(bookings)
    .where(
      and(eq(bookings.parentId, parentId), eq(bookings.sessionStatus, "active"))
    )
    .limit(1);
  return result[0] ?? null;
}

export async function getSessionsAwaitingCheckIn(babysitterId: number) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(bookings)
    .where(
      and(
        eq(bookings.babysitterId, babysitterId),
        eq(bookings.status, "confirmed"),
        eq(bookings.sessionStatus, "scheduled")
      )
    )
    .orderBy(bookings.sessionDate);
}

export async function getCompletedSessionsForUser(
  userId: number,
  role: "parent" | "babysitter"
) {
  const db = await getDb();
  if (!db) return [];
  const condition =
    role === "parent"
      ? eq(bookings.parentId, userId)
      : eq(bookings.babysitterId, userId);
  return db
    .select()
    .from(bookings)
    .where(and(condition, eq(bookings.sessionStatus, "completed")))
    .orderBy(desc(bookings.checkedOutAt));
}

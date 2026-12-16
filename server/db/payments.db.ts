import { and, desc, eq, sql } from "drizzle-orm";
import { bookings, payoutQueue } from "../../drizzle/schema";
import { getDb } from "./connection";

export async function createPayoutQueueEntry(
  data: typeof payoutQueue.$inferInsert
) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  const [inserted] = await db
    .insert(payoutQueue)
    .values(data)
    .returning({ id: payoutQueue.id });
  return inserted;
}

export async function updatePayoutQueue(
  id: number,
  data: Partial<typeof payoutQueue.$inferInsert>
) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  await db.update(payoutQueue).set(data).where(eq(payoutQueue.id, id));
}

export async function getPayoutQueueByBookingId(bookingId: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db
    .select()
    .from(payoutQueue)
    .where(eq(payoutQueue.bookingId, bookingId))
    .limit(1);
  return result[0];
}

export async function getPayoutQueueById(id: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db
    .select()
    .from(payoutQueue)
    .where(eq(payoutQueue.id, id))
    .limit(1);
  return result[0];
}

export async function getPayoutQueueByStatus(
  status: "pending" | "processing" | "completed" | "failed" | "cancelled"
) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(payoutQueue)
    .where(eq(payoutQueue.status, status))
    .orderBy(desc(payoutQueue.createdAt));
}

export async function getAllPayoutQueue() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(payoutQueue).orderBy(desc(payoutQueue.createdAt));
}

export async function getDuePayoutQueueEntries() {
  const db = await getDb();
  if (!db) return [];
  const result = await db
    .select()
    .from(payoutQueue)
    .innerJoin(bookings, eq(payoutQueue.bookingId, bookings.id))
    .where(
      and(
        eq(payoutQueue.status, "pending"),
        sql`(${payoutQueue.processAfter} IS NULL OR ${payoutQueue.processAfter} <= NOW())`,
        sql`(${payoutQueue.nextRetryAt} IS NULL OR ${payoutQueue.nextRetryAt} <= NOW())`,
        eq(bookings.status, "completed")
      )
    )
    .orderBy(payoutQueue.processAfter)
    .limit(10);
  return result;
}

export async function updateBookingPayoutStatus(
  bookingId: number,
  payoutStatus: "none" | "queued" | "processing" | "completed" | "failed"
) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  await db
    .update(bookings)
    .set({ payoutStatus })
    .where(eq(bookings.id, bookingId));
}

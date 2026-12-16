import { and, desc, eq, sql } from "drizzle-orm";
import { supportTickets, ticketMessages } from "../../drizzle/schema";
import { getDb } from "./connection";

export async function createSupportTicket(
  data: typeof supportTickets.$inferInsert
) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  const [inserted] = await db
    .insert(supportTickets)
    .values(data)
    .returning({ id: supportTickets.id });
  return inserted;
}

export async function getSupportTickets(userId?: number) {
  const db = await getDb();
  if (!db) return [];
  if (userId) {
    return db
      .select()
      .from(supportTickets)
      .where(eq(supportTickets.userId, userId))
      .orderBy(desc(supportTickets.createdAt));
  }
  return db
    .select()
    .from(supportTickets)
    .orderBy(desc(supportTickets.createdAt))
    .limit(100);
}

export async function getSupportTicketById(id: number) {
  const db = await getDb();
  if (!db) return null;
  const result = await db
    .select()
    .from(supportTickets)
    .where(eq(supportTickets.id, id))
    .limit(1);
  return result[0] ?? null;
}

export async function updateSupportTicket(
  id: number,
  data: Partial<typeof supportTickets.$inferInsert>
) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  await db.update(supportTickets).set(data).where(eq(supportTickets.id, id));
}

// ─── Ticket Messages ─────────────────────────────────────────────────────────

export async function getTicketMessages(ticketId: number) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(ticketMessages)
    .where(eq(ticketMessages.ticketId, ticketId))
    .orderBy(ticketMessages.createdAt, ticketMessages.id);
}

export async function createTicketMessage(
  data: typeof ticketMessages.$inferInsert
) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  const [inserted] = await db
    .insert(ticketMessages)
    .values(data)
    .returning({ id: ticketMessages.id });
  return { ...data, id: inserted.id, createdAt: new Date().toISOString() };
}

export async function markTicketMessagesRead(ticketId: number, userId: number) {
  const db = await getDb();
  if (!db) return;
  await db
    .update(ticketMessages)
    .set({ isRead: true })
    .where(
      and(
        eq(ticketMessages.ticketId, ticketId),
        sql`${ticketMessages.senderId} != ${userId}`
      )
    );
}

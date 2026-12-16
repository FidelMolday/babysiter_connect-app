import { and, eq, sql } from "drizzle-orm";
import { messages } from "../../drizzle/schema";
import { getDb } from "./connection";

export async function getMessages(bookingId: number) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(messages)
    .where(eq(messages.bookingId, bookingId))
    .orderBy(messages.sentAt);
}

export async function createMessage(data: {
  bookingId: number;
  senderId: number;
  content: string;
  sentAt: Date;
}) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  console.log(
    `[DB] Inserting message: bookingId=${data.bookingId}, senderId=${data.senderId}, content length=${data.content?.length}`
  );

  // Ensure content is not undefined
  if (!data.content) {
    throw new Error("Message content is required");
  }

  const [inserted] = await db
    .insert(messages)
    .values({
      bookingId: data.bookingId,
      senderId: data.senderId,
      content: String(data.content),
      sentAt: data.sentAt,
    })
    .returning({ id: messages.id });

  console.log(`[DB] Message inserted with ID: ${inserted.id}`);
  return { ...data, id: inserted.id };
}

export async function markMessagesRead(bookingId: number, userId: number) {
  const db = await getDb();
  if (!db) return;
  await db
    .update(messages)
    .set({ isRead: true })
    .where(
      and(
        eq(messages.bookingId, bookingId),
        sql`${messages.senderId} != ${userId}`
      )
    );
}

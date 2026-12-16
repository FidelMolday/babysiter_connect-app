import { and, desc, eq, sql } from "drizzle-orm";
import { deviceTokens, notifications } from "../../drizzle/schema";
import { getDb } from "./connection";

export async function createNotification(
  data: typeof notifications.$inferInsert
) {
  const db = await getDb();
  if (!db) return null;
  const [inserted] = await db.insert(notifications).values(data).returning();
  try {
    const { sendPushNotification } = await import("../_core/fcm");
    sendPushNotification(data.userId, data.title, data.message, {
      type: data.type,
      relatedId: String(data.relatedId ?? ""),
    });
  } catch (e) {
    /* push is best-effort */
  }
  return inserted ?? null;
}

export async function createNotifications(
  data: (typeof notifications.$inferInsert)[]
) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  if (data.length === 0) return;

  // MySQL has a limit on the number of placeholders, so we might need to chunk if data is very large
  const chunkSize = 100;
  for (let i = 0; i < data.length; i += chunkSize) {
    const chunk = data.slice(i, i + chunkSize);
    await db.insert(notifications).values(chunk);
  }
}

export async function getNotifications(userId: number) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(notifications)
    .where(eq(notifications.userId, userId))
    .orderBy(desc(notifications.createdAt))
    .limit(50);
}

export async function getNotificationByType(userId: number, type: string) {
  const db = await getDb();
  if (!db) return null;
  const [row] = await db
    .select()
    .from(notifications)
    .where(
      and(eq(notifications.userId, userId), eq(notifications.type, type))
    )
    .limit(1);
  return row ?? null;
}

export async function markNotificationRead(id: number, userId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  await db
    .update(notifications)
    .set({ isRead: true })
    .where(and(eq(notifications.id, id), eq(notifications.userId, userId)));
}

export async function markAllNotificationsRead(userId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  await db
    .update(notifications)
    .set({ isRead: true })
    .where(eq(notifications.userId, userId));
}

// ─── Device Tokens (FCM Push) ──────────────────────────────────────────────────

export async function upsertDeviceToken(
  userId: number,
  token: string,
  platform: string = "web"
) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  const existing = await db
    .select()
    .from(deviceTokens)
    .where(and(eq(deviceTokens.userId, userId), eq(deviceTokens.token, token)))
    .limit(1);
  if (existing.length > 0) {
    await db
      .update(deviceTokens)
      .set({ updatedAt: sql`(now())` })
      .where(eq(deviceTokens.id, existing[0].id));
  } else {
    await db.insert(deviceTokens).values({ userId, token, platform });
  }
}

export async function getDeviceTokens(userId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(deviceTokens).where(eq(deviceTokens.userId, userId));
}

import { desc, eq, sql } from "drizzle-orm";
import { newsletterSubscribers } from "../../drizzle/schema";
import { getDb } from "./connection";

export async function subscribeToNewsletter(email: string) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  const existing = await db
    .select()
    .from(newsletterSubscribers)
    .where(eq(newsletterSubscribers.email, email))
    .limit(1);
  if (existing.length > 0) {
    if (existing[0].unsubscribedAt) {
      await db
        .update(newsletterSubscribers)
        .set({ unsubscribedAt: null })
        .where(eq(newsletterSubscribers.id, existing[0].id));
      return { subscribed: true, wasResubscribed: true };
    }
    return { subscribed: true, wasExisting: true };
  }
  await db.insert(newsletterSubscribers).values({ email });
  return { subscribed: true, wasExisting: false };
}

export async function unsubscribeFromNewsletter(email: string) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  await db
    .update(newsletterSubscribers)
    .set({ unsubscribedAt: sql`(now())` })
    .where(eq(newsletterSubscribers.email, email));
}

export async function getNewsletterSubscribers() {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(newsletterSubscribers)
    .orderBy(desc(newsletterSubscribers.subscribedAt))
    .limit(500);
}

import { and, eq } from "drizzle-orm";
import { favorites } from "../../drizzle/schema";
import { getDb } from "./connection";

export async function addFavorite(parentId: number, babysitterId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  // Avoid duplicates
  const existing = await db
    .select()
    .from(favorites)
    .where(
      and(
        eq(favorites.parentId, parentId),
        eq(favorites.babysitterId, babysitterId)
      )
    )
    .limit(1);
  if (existing.length === 0) {
    await db.insert(favorites).values({ parentId, babysitterId });
  }
}

export async function removeFavorite(parentId: number, babysitterId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  await db
    .delete(favorites)
    .where(
      and(
        eq(favorites.parentId, parentId),
        eq(favorites.babysitterId, babysitterId)
      )
    );
}

export async function getFavorites(parentId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(favorites).where(eq(favorites.parentId, parentId));
}

export async function isFavorite(parentId: number, babysitterId: number) {
  const db = await getDb();
  if (!db) return false;
  const result = await db
    .select()
    .from(favorites)
    .where(
      and(
        eq(favorites.parentId, parentId),
        eq(favorites.babysitterId, babysitterId)
      )
    )
    .limit(1);
  return result.length > 0;
}

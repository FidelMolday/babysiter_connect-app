import { and, desc, eq, sql } from "drizzle-orm";
import {
  babysitterProfiles,
  bookings,
  platformReviews,
  reviews,
  users,
} from "../../drizzle/schema";
import { getDb } from "./connection";
import { getBabysitterProfile } from "./babysitters.db";

export async function createReview(data: typeof reviews.$inferInsert) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  await db.insert(reviews).values(data);
}

export async function getReviewsForBabysitter(babysitterId: number) {
  const db = await getDb();
  if (!db) return [];
  // Get all bookings for this babysitter, then get public reviews
  const result = await db
    .select({
      review: reviews,
      reviewer: { name: users.name, profilePhotoUrl: users.profilePhotoUrl },
    })
    .from(reviews)
    .innerJoin(users, eq(reviews.reviewerId, users.id))
    .innerJoin(bookings, eq(reviews.bookingId, bookings.id))
    .where(
      and(eq(bookings.babysitterId, babysitterId), eq(reviews.isPublic, true))
    )
    .orderBy(desc(reviews.createdAt));
  return result;
}

export async function upsertPlatformReview(
  reviewerId: number,
  rating: number,
  comment?: string
) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  const now = new Date().toISOString().slice(0, 19).replace("T", " ");
  await db
    .insert(platformReviews)
    .values({ reviewerId, rating, comment: comment ?? null })
    .onConflictDoUpdate({
      target: platformReviews.reviewerId,
      set: { rating, comment: comment ?? null, updatedAt: now },
    });
}

export async function getPlatformReviewByReviewer(reviewerId: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db
    .select()
    .from(platformReviews)
    .where(eq(platformReviews.reviewerId, reviewerId))
    .limit(1);
  return result[0] ?? undefined;
}

export async function getPlatformReviews() {
  const db = await getDb();
  if (!db) return [];
  const result = await db
    .select({
      review: platformReviews,
      reviewer: { name: users.name, profilePhotoUrl: users.profilePhotoUrl },
    })
    .from(platformReviews)
    .innerJoin(users, eq(platformReviews.reviewerId, users.id))
    .orderBy(desc(platformReviews.createdAt));
  return result;
}

export async function getPublicStats() {
  const db = await getDb();
  if (!db)
    return {
      verifiedBabysitters: 0,
      happyFamilies: 0,
      averageRating: "0",
      satisfactionRate: "0%",
    };
  const babysitterCount = await db
    .select({ count: sql<number>`count(*)` })
    .from(babysitterProfiles)
    .where(eq(babysitterProfiles.verificationStatus, "verified"));
  const platformRatings = await db
    .select({ rating: platformReviews.rating })
    .from(platformReviews);
  const allRatings =
    platformRatings.length > 0
      ? platformRatings
      : await db
          .select({ rating: reviews.rating })
          .from(reviews)
          .where(eq(reviews.isPublic, true));
  const parentCount = await db
    .select({ count: sql<number>`count(distinct ${bookings.parentId})` })
    .from(bookings);
  const avgRating =
    allRatings.length > 0
      ? (
          allRatings.reduce(
            (sum: number, r: { rating: number }) => sum + r.rating,
            0
          ) / allRatings.length
        ).toFixed(1)
      : "0";
  const happyFamilies = parentCount[0]?.count ?? 0;
  const verifiedBabysitters = babysitterCount[0]?.count ?? 0;
  const satisfactionRate =
    allRatings.filter((r: { rating: number }) => r.rating >= 4).length > 0
      ? Math.round(
          (allRatings.filter((r: { rating: number }) => r.rating >= 4).length /
            allRatings.length) *
            100
        ) + "%"
      : "0%";
  return {
    verifiedBabysitters,
    happyFamilies,
    averageRating: avgRating,
    satisfactionRate,
  };
}

export async function updateBabysitterRating(babysitterId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  // Recalculate average rating
  const profile = await getBabysitterProfile(babysitterId);
  if (!profile) return;

  const allBookings = await db
    .select({ id: bookings.id })
    .from(bookings)
    .where(eq(bookings.babysitterId, babysitterId));

  if (allBookings.length === 0) return;

  const bookingIds = allBookings.map((b: any) => b.id);

  // Get reviews for these bookings
  const reviewsData = await db
    .select({ rating: reviews.rating })
    .from(reviews)
    .where(
      and(
        sql`${reviews.bookingId} IN ${bookingIds}`,
        eq(reviews.isPublic, true)
      )
    );

  if (reviewsData.length === 0) return;

  const avg =
    reviewsData.reduce((sum: number, r: any) => sum + r.rating, 0) /
    reviewsData.length;
  await db
    .update(babysitterProfiles)
    .set({
      averageRating: Number(avg.toFixed(2)),
      totalReviews: reviewsData.length,
    })
    .where(eq(babysitterProfiles.userId, babysitterId));
}

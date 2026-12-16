import { eq, sql } from "drizzle-orm";
import { babysitterProfiles, bookings, users } from "../../drizzle/schema";
import { getDb } from "./connection";

export async function getAnalytics() {
  const db = await getDb();
  if (!db) return null;

  const [totalUsers] = await db
    .select({ count: sql<number>`COUNT(*)` })
    .from(users);
  const [totalBabysitters] = await db
    .select({ count: sql<number>`COUNT(*)` })
    .from(users)
    .where(eq(users.appRole, "babysitter"));
  const [totalParents] = await db
    .select({ count: sql<number>`COUNT(*)` })
    .from(users)
    .where(eq(users.appRole, "parent"));
  const [totalBookings] = await db
    .select({ count: sql<number>`COUNT(*)` })
    .from(bookings);
  const [completedBookings] = await db
    .select({ count: sql<number>`COUNT(*)` })
    .from(bookings)
    .where(eq(bookings.status, "completed"));
  const [revenue] = await db
    .select({ total: sql<number>`COALESCE(SUM(${bookings.platformFee}), 0)` })
    .from(bookings)
    .where(eq(bookings.status, "completed"));
  const [pendingVerifications] = await db
    .select({ count: sql<number>`COUNT(*)` })
    .from(babysitterProfiles)
    .where(eq(babysitterProfiles.verificationStatus, "pending"));

  return {
    totalUsers: Number(totalUsers?.count ?? 0),
    totalBabysitters: Number(totalBabysitters?.count ?? 0),
    totalParents: Number(totalParents?.count ?? 0),
    totalBookings: Number(totalBookings?.count ?? 0),
    completedBookings: Number(completedBookings?.count ?? 0),
    totalRevenue: Number(revenue?.total ?? 0),
    pendingVerifications: Number(pendingVerifications?.count ?? 0),
  };
}

export async function getPendingVerifications(status?: string) {
  const db = await getDb();
  if (!db) return [];
  const dbStatus = status ?? "pending";
  return db
    .select({
      profile: babysitterProfiles,
      user: {
        id: users.id,
        name: users.name,
        email: users.email,
        profilePhotoUrl: users.profilePhotoUrl,
        profilePhotoKey: users.profilePhotoKey,
      },
    })
    .from(babysitterProfiles)
    .innerJoin(users, eq(babysitterProfiles.userId, users.id))
    .where(eq(babysitterProfiles.verificationStatus, dbStatus as any))
    .orderBy(babysitterProfiles.createdAt);
}

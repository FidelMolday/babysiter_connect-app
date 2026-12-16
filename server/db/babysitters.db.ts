import {
  and,
  desc,
  eq,
  gt,
  gte,
  isNull,
  lt,
  lte,
  or,
  sql,
  inArray,
} from "drizzle-orm";
import {
  availabilitySlots,
  babysitterProfiles,
  blockedDates,
  bookings,
  certifications,
  favorites,
  messages,
  users,
} from "../../drizzle/schema";
import { getDb } from "./connection";

export async function getBabysitterProfile(userId: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db
    .select()
    .from(babysitterProfiles)
    .where(eq(babysitterProfiles.userId, userId))
    .limit(1);
  return result[0];
}

export async function getBabysitterProfileById(id: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db
    .select()
    .from(babysitterProfiles)
    .where(eq(babysitterProfiles.id, id))
    .limit(1);
  return result[0];
}

export async function upsertBabysitterProfile(
  userId: number,
  data: Partial<typeof babysitterProfiles.$inferInsert>
) {
  const db = await getDb();
  if (!db) {
    throw new Error("Database connection unavailable");
  }
  const existing = await getBabysitterProfile(userId);
  if (existing) {
    await db
      .update(babysitterProfiles)
      .set(data)
      .where(eq(babysitterProfiles.userId, userId));
  } else {
    await db.insert(babysitterProfiles).values({ userId, ...data });
  }
}

export function getProfileCompleteness(
  profile: typeof babysitterProfiles.$inferSelect | null | undefined
): {
  complete: boolean;
  missing: string[];
  total: number;
  filled: number;
} {
  if (!profile)
    return { complete: false, missing: ["profile"], total: 1, filled: 0 };

  const isKenya = profile.country === "Kenya" || profile.country === "KE";

  const fields: Record<string, boolean> = {
    ...(isKenya
      ? {
          dailyOrMonthlyRate:
            (profile.dailyRate !== null && Number(profile.dailyRate) > 0) ||
            (profile.monthlyRate !== null && Number(profile.monthlyRate) > 0),
        }
      : {
          hourlyRate: profile.hourlyRate !== null && Number(profile.hourlyRate) > 0,
        }),
    city: !!profile.city,
    languages: !!profile.languages && profile.languages !== "[]",
    bio: !!profile.bio,
    yearsExperience: profile.yearsExperience !== null,
  };
  const missing = Object.entries(fields)
    .filter(([, v]) => !v)
    .map(([k]) => k);
  const filled = Object.values(fields).filter(Boolean).length;
  return {
    complete: missing.length === 0,
    missing,
    total: Object.keys(fields).length,
    filled,
  };
}

export async function searchBabysitters(filters: {
  city?: string;
  lat?: number;
  lng?: number;
  radiusKm?: number;
  minRate?: number;
  maxRate?: number;
  minRating?: number;
  certifications?: string[];
  languages?: string[];
  specialNeeds?: boolean;
  yearsExperience?: number;
  ageGroups?: string[];
  includeUnverified?: boolean;
  includeIncomplete?: boolean;
  country?: string;
  limit?: number;
  offset?: number;
  currentUserId?: number;
}) {
  const db = await getDb();
  if (!db) return [];

  // Define radii to try (in order) - start with requested radius, then expand
  const initialRadius = filters.radiusKm ?? 50;
  const radiiToTry = filters.country
    ? [initialRadius, 100, 500, 2000]
    : [initialRadius, 100, 500, 2000, 20000]; // Skip global expansion when country-filtered

  let profiles: any[] = [];
  let usedRadius = initialRadius;

  for (const radiusKm of radiiToTry) {
    const conditions: any[] = [];

    // Filter for verified babysitters unless includeUnverified is true
    if (!filters.includeUnverified) {
      conditions.push(eq(babysitterProfiles.verificationStatus, "verified"));
    }

    // Filter out suspended babysitters
    conditions.push(eq(users.isSuspended, false));
    conditions.push(
      or(
        isNull(users.suspendedUntil),
        lte(users.suspendedUntil, new Date().toISOString())
      )
    );

    // Filter out incomplete profiles unless includeIncomplete is true
    if (!filters.includeIncomplete) {
      const isKenya = filters.country === "KE" || filters.country === "Kenya";
      conditions.push(
        and(
          isKenya
            ? sql`(${babysitterProfiles.dailyRate} IS NOT NULL OR ${babysitterProfiles.monthlyRate} IS NOT NULL)`
            : sql`${babysitterProfiles.hourlyRate} IS NOT NULL`,
          sql`${babysitterProfiles.city} IS NOT NULL`,
          sql`${babysitterProfiles.languages} IS NOT NULL`,
          sql`${babysitterProfiles.languages} != '[]'`
        )
      );
    }

    // Country filter
    if (filters.country) {
      const countryVal = filters.country === "KE" ? "Kenya" : filters.country === "US" ? "US" : filters.country;
      conditions.push(sql`LOWER(${babysitterProfiles.country}) = LOWER(${countryVal})`);
    }

    // Radius search — when lat/lng provided, use bounding box + Haversine
    const hasCoords =
      filters.lat !== undefined &&
      filters.lng !== undefined &&
      radiusKm < 15000;
    const hasCity =
      filters.city !== undefined && filters.city.length > 0 && radiusKm < 500;

    if (hasCoords) {
      const slat = filters.lat!;
      const slng = filters.lng!;
      const latDelta = radiusKm / 111.0;
      const lngDelta = radiusKm / (111.0 * Math.cos((slat * Math.PI) / 180));
      const boundingBox = [
        sql`CAST(${babysitterProfiles.locationLat} AS DECIMAL(10,8)) >= ${slat - latDelta}`,
        sql`CAST(${babysitterProfiles.locationLat} AS DECIMAL(10,8)) <= ${slat + latDelta}`,
        sql`CAST(${babysitterProfiles.locationLng} AS DECIMAL(11,8)) >= ${slng - lngDelta}`,
        sql`CAST(${babysitterProfiles.locationLng} AS DECIMAL(11,8)) <= ${slng + lngDelta}`,
      ];
      if (hasCity) {
        conditions.push(
          or(
            and(...boundingBox),
            sql`LOWER(${babysitterProfiles.city}) LIKE LOWER(${"%" + filters.city + "%"})`,
            sql`LOWER(${filters.city}) LIKE LOWER(CONCAT('%', ${babysitterProfiles.city}, '%'))`
          )
        );
      } else {
        conditions.push(...boundingBox);
      }
    } else if (hasCity) {
      conditions.push(
        or(
          sql`LOWER(${babysitterProfiles.city}) LIKE LOWER(${"%" + filters.city + "%"})`,
          sql`LOWER(${filters.city}) LIKE LOWER(CONCAT('%', ${babysitterProfiles.city}, '%'))`
        )
      );
    }

    const isKenyaRate =
      filters.country === "KE" || filters.country === "Kenya";
    if (filters.minRate !== undefined) {
      conditions.push(
        isKenyaRate
          ? gte(babysitterProfiles.dailyRate, String(filters.minRate))
          : gte(babysitterProfiles.hourlyRate, String(filters.minRate))
      );
    }
    if (filters.maxRate !== undefined) {
      conditions.push(
        isKenyaRate
          ? lte(babysitterProfiles.dailyRate, String(filters.maxRate))
          : lte(babysitterProfiles.hourlyRate, String(filters.maxRate))
      );
    }
    if (filters.minRating !== undefined) {
      conditions.push(
        gte(babysitterProfiles.averageRating, String(filters.minRating))
      );
    }
    if (filters.specialNeeds) {
      conditions.push(eq(babysitterProfiles.specialNeedsExperience, true));
    }
    if (filters.yearsExperience !== undefined) {
      conditions.push(
        gte(babysitterProfiles.yearsExperience, filters.yearsExperience)
      );
    }
    if (filters.ageGroups && filters.ageGroups.length > 0) {
      const ageConditions = filters.ageGroups.map(
        group =>
          sql`LOWER(${babysitterProfiles.servicesOffered}) LIKE LOWER(${"%" + group + "%"})`
      );
      conditions.push(sql`( ${sql.join(ageConditions, " OR ")} )`);
    }

    profiles = await db
      .select({
        profile: babysitterProfiles,
        user: {
          id: users.id,
          name: users.name,
          profilePhotoUrl: users.profilePhotoUrl,
          email: users.email,
        },
        completedBookings: sql<number>`
          (SELECT COUNT(*) FROM ${bookings} WHERE ${bookings.babysitterId} = ${babysitterProfiles.userId} AND ${bookings.status} = 'completed')
        `,
        ...(filters.lat && filters.lng
          ? {
              distanceKm: sql<number>`
            ROUND(
              (ST_DistanceSphere(
                ST_SetSRID(ST_MakePoint(${filters.lng}, ${filters.lat}), 4326),
                ST_SetSRID(ST_MakePoint(${babysitterProfiles.locationLng}, ${babysitterProfiles.locationLat}), 4326)
              ) / 1000.0)::numeric, 1
            )
          `,
            }
          : {}),
      })
      .from(babysitterProfiles)
      .innerJoin(users, eq(babysitterProfiles.userId, users.id))
      .where(and(...conditions))
      .orderBy(
        filters.lat && filters.lng
          ? sql`distanceKm ASC`
          : desc(babysitterProfiles.averageRating)
      )
      .limit(filters.limit ?? 20)
      .offset(filters.offset ?? 0);

    if (profiles.length > 0) {
      usedRadius = radiusKm;
      break; // Found results, stop expanding
    }
  }

  // Add usedRadius, availability slots, and favorite status to each result
  const sitterIds = profiles.map(p => p.profile.userId);

  // Batch fetch availability slots
  const availabilityMap = new Map<number, any[]>();
  if (db && sitterIds.length > 0) {
    const slots = await db
      .select()
      .from(availabilitySlots)
      .where(inArray(availabilitySlots.babysitterId, sitterIds));
    for (const slot of slots) {
      const existing = availabilityMap.get(slot.babysitterId) ?? [];
      existing.push(slot);
      availabilityMap.set(slot.babysitterId, existing);
    }
  }

  // Batch fetch favorites
  const favSet = new Set<number>();
  if (db && filters.currentUserId && sitterIds.length > 0) {
    const favs = await db
      .select()
      .from(favorites)
      .where(
        and(
          eq(favorites.parentId, filters.currentUserId),
          inArray(favorites.babysitterId, sitterIds)
        )
      );
    for (const f of favs) favSet.add(f.babysitterId);
  }

  return profiles.map(p => ({
    ...p,
    searchRadius: usedRadius,
    availabilitySlots: availabilityMap.get(p.profile.userId) ?? [],
    isFavorite: favSet.has(p.profile.userId),
  }));
}

// ─── Availability ─────────────────────────────────────────────────────────────

export async function getAvailabilitySlots(babysitterId: number) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(availabilitySlots)
    .where(eq(availabilitySlots.babysitterId, babysitterId));
}

export async function setAvailabilitySlots(
  babysitterId: number,
  slots: Array<{
    dayOfWeek?: string | number;
    specificDate?: string;
    startTime: string;
    endTime: string;
    isRecurring?: boolean;
    isAvailable?: boolean;
  }>
) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  // Replace all slots for this babysitter
  await db
    .delete(availabilitySlots)
    .where(eq(availabilitySlots.babysitterId, babysitterId));
  if (slots.length > 0) {
    await db.insert(availabilitySlots).values(
      slots.map(s => ({
        babysitterId,
        dayOfWeek:
          typeof s.dayOfWeek === "string"
            ? [
                "Sunday",
                "Monday",
                "Tuesday",
                "Wednesday",
                "Thursday",
                "Friday",
                "Saturday",
              ].indexOf(s.dayOfWeek)
            : (s.dayOfWeek as number | undefined),
        specificDate: s.specificDate ?? null,
        startTime: s.startTime,
        endTime: s.endTime,
        isRecurring: s.isRecurring === false ? 0 : 1,
      }))
    );
  }
}

export async function getBlockedDates(babysitterId: number) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(blockedDates)
    .where(eq(blockedDates.babysitterId, babysitterId));
}

export async function addBlockedDate(
  babysitterId: number,
  blockedDate: string,
  reason?: string
) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  await db.insert(blockedDates).values({ babysitterId, blockedDate, reason });
}

export async function removeBlockedDate(id: number, babysitterId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  await db
    .delete(blockedDates)
    .where(
      and(eq(blockedDates.id, id), eq(blockedDates.babysitterId, babysitterId))
    );
}

function timeToMinutes(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}

/**
 * Safely increment a YYYY-MM-DD string by one day
 */
function nextDateStr(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(y, m - 1, d + 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
}

/**
 * Check if a babysitter is available for a given date/time based on booking type
 */
export async function isBabysitterAvailable(
  babysitterId: number,
  sessionDate: string,
  bookingType: "hourly" | "daily" | "monthly",
  options?: { startTime?: string; endTime?: string; endDate?: string },
  tx?: any
): Promise<boolean> {
  const db = tx || (await getDb());
  if (!db) return false;

  try {
    // Parse date in local timezone — sessionDate is already YYYY-MM-DD
    const [y, m, d] = sessionDate.split("-").map(Number);
    const dayOfWeek = new Date(y, m - 1, d).getDay();
    const dateStr = sessionDate;

    if (bookingType === "daily") {
      const blocked = await db
        .select()
        .from(blockedDates)
        .where(
          and(
            eq(blockedDates.babysitterId, babysitterId),
            eq(blockedDates.blockedDate, dateStr)
          )
        )
        .limit(1);
      if (blocked.length > 0) return false;

      const existing = await db
        .select()
        .from(bookings)
        .where(
          and(
            eq(bookings.babysitterId, babysitterId),
            eq(bookings.sessionDate, dateStr),
            or(eq(bookings.status, "pending"), eq(bookings.status, "confirmed"))
          )
        )
        .limit(1);
      if (existing.length > 0) return false;

      const slots = await db
        .select()
        .from(availabilitySlots)
        .where(
          and(
            eq(availabilitySlots.babysitterId, babysitterId),
            or(
              and(
                eq(availabilitySlots.dayOfWeek, dayOfWeek),
                eq(availabilitySlots.isRecurring, true)
              ),
              eq(availabilitySlots.specificDate, dateStr)
            )
          )
        )
        .limit(1);
      return slots.length > 0;
    }

    if (bookingType === "monthly") {
      const endDateStr = options?.endDate || sessionDate;
      const endIncStr = nextDateStr(endDateStr);

      const blocked = await db
        .select()
        .from(blockedDates)
        .where(
          and(
            eq(blockedDates.babysitterId, babysitterId),
            gte(blockedDates.blockedDate, dateStr),
            lte(blockedDates.blockedDate, endIncStr)
          )
        )
        .limit(1);
      if (blocked.length > 0) return false;

      const existing = await db
        .select()
        .from(bookings)
        .where(
          and(
            eq(bookings.babysitterId, babysitterId),
            or(
              eq(bookings.status, "pending"),
              eq(bookings.status, "confirmed")
            ),
            lte(bookings.sessionDate, endIncStr),
            gte(bookings.endDate || bookings.sessionDate, dateStr)
          )
        )
        .limit(1);
      if (existing.length > 0) return false;

      const slots = await db
        .select()
        .from(availabilitySlots)
        .where(eq(availabilitySlots.babysitterId, babysitterId))
        .limit(1);
      return slots.length > 0;
    }

    // Hourly
    const startTime = options?.startTime;
    const endTime = options?.endTime;
    if (!startTime || !endTime) return false;

    const startMin = timeToMinutes(startTime);
    const endMin = timeToMinutes(endTime);
    const isOvernight = endMin < startMin;

    const checkSingleDay = async (ds: string, start: string, end: string) => {
      const blocked = await db
        .select()
        .from(blockedDates)
        .where(
          and(
            eq(blockedDates.babysitterId, babysitterId),
            eq(blockedDates.blockedDate, ds)
          )
        )
        .limit(1);
      if (blocked.length > 0) return false;

      const overlapping = await db
        .select()
        .from(bookings)
        .where(
          and(
            eq(bookings.babysitterId, babysitterId),
            eq(bookings.sessionDate, ds),
            or(
              eq(bookings.status, "confirmed"),
              eq(bookings.status, "pending")
            ),
            or(
              and(lte(bookings.startTime, start), gt(bookings.endTime, start)),
              and(lt(bookings.startTime, end), gt(bookings.endTime, end)),
              and(gte(bookings.startTime, start), lte(bookings.endTime, end))
            )
          )
        )
        .limit(1);
      if (overlapping.length > 0) return false;

      const [y2, m2, d2] = ds.split("-").map(Number);
      const dow = new Date(y2, m2 - 1, d2).getDay();
      const prevDow = (dow + 6) % 7;
      const rawSlots = await db
        .select()
        .from(availabilitySlots)
        .where(
          and(
            eq(availabilitySlots.babysitterId, babysitterId),
            or(
              and(
                eq(availabilitySlots.dayOfWeek, dow),
                eq(availabilitySlots.isRecurring, true)
              ),
              and(
                eq(availabilitySlots.dayOfWeek, prevDow),
                eq(availabilitySlots.isRecurring, true)
              ),
              eq(availabilitySlots.specificDate, ds)
            )
          )
        );
      const endMinLocal2 = timeToMinutes(end);
      const bookingEnd2 = endMinLocal2 === 0 ? 1440 : endMinLocal2;
      const slots = rawSlots.filter((s: any) => {
        if (s.dayOfWeek !== prevDow) return true;
        const eMin2 = timeToMinutes(s.endTime.slice(0, 5));
        const sMin2 = timeToMinutes(s.startTime.slice(0, 5));
        return eMin2 < sMin2 && bookingEnd2 <= eMin2;
      });
      if (slots.length === 0) return false;
      const endMinLocal = timeToMinutes(end);
      for (const slot of slots) {
        const sMin = timeToMinutes(slot.startTime.slice(0, 5));
        const eMin = timeToMinutes(slot.endTime.slice(0, 5));
        const bookingStart = timeToMinutes(start);
        const bookingEnd = endMinLocal === 0 ? 1440 : endMinLocal;
        if (eMin < sMin) {
          if (bookingStart >= sMin && bookingStart <= 1440) return true;
          if (bookingStart < sMin && bookingEnd <= eMin) return true;
        } else {
          const slotEnd = eMin === 0 ? 1440 : eMin;
          if (sMin <= bookingStart && slotEnd >= bookingEnd) return true;
        }
      }
      return false;
    };

    if (!isOvernight) {
      return await checkSingleDay(dateStr, startTime, endTime);
    } else {
      const day1Ok = await checkSingleDay(dateStr, startTime, "23:59");
      if (!day1Ok) return false;
      return await checkSingleDay(nextDateStr(dateStr), "00:00", endTime);
    }
  } catch (error) {
    console.error(`[Availability] Error checking availability:`, error);
    return false;
  }
}

// ─── Activity Tracking ───────────────────────────────────────────────────────

export async function updateSitterActivity(userId: number) {
  const db = await getDb();
  if (!db) return;
  await db
    .update(babysitterProfiles)
    .set({
      lastActiveAt: new Date().toISOString().slice(0, 19).replace("T", " "),
    })
    .where(eq(babysitterProfiles.userId, userId));
}

export async function clearSitterActivity(userId: number) {
  const db = await getDb();
  if (!db) return;
  await db
    .update(babysitterProfiles)
    .set({ lastActiveAt: null })
    .where(eq(babysitterProfiles.userId, userId));
}

export async function computeSitterResponseTime(
  bookingId: number,
  sitterId: number
) {
  const db = await getDb();
  if (!db) return;
  const booking = await db
    .select()
    .from(bookings)
    .where(eq(bookings.id, bookingId))
    .limit(1)
    .then((r: any[]) => r[0] ?? null);
  if (!booking) return;

  const firstParentMsg = await db
    .select()
    .from(messages)
    .where(
      and(
        eq(messages.bookingId, bookingId),
        eq(messages.senderId, booking.parentId)
      )
    )
    .orderBy(messages.sentAt)
    .limit(1)
    .then((r: any[]) => r[0] ?? null);
  if (!firstParentMsg) return;

  const firstSitterReply = await db
    .select()
    .from(messages)
    .where(
      and(eq(messages.bookingId, bookingId), eq(messages.senderId, sitterId))
    )
    .orderBy(messages.sentAt)
    .limit(1)
    .then((r: any[]) => r[0] ?? null);
  if (!firstSitterReply) return;

  // Only compute if this is the sitter's actual first reply
  const existingReplies = await db
    .select({ count: sql<number>`COUNT(*)` })
    .from(messages)
    .where(
      and(eq(messages.bookingId, bookingId), eq(messages.senderId, sitterId))
    );
  const replyCount = Number(existingReplies[0]?.count ?? 0);
  if (replyCount > 1) return;

  const deltaMs =
    new Date(firstSitterReply.sentAt).getTime() -
    new Date(firstParentMsg.sentAt).getTime();
  const deltaMinutes = Math.round(deltaMs / 60000);
  if (deltaMinutes < 1) return;

  const profile = await db
    .select()
    .from(babysitterProfiles)
    .where(eq(babysitterProfiles.userId, sitterId))
    .limit(1)
    .then((r: any[]) => r[0] ?? null);
  if (!profile) return;
  const currentAvg = profile.averageResponseMinutes ?? 0;
  const newAvg =
    currentAvg > 0 ? Math.round((currentAvg + deltaMinutes) / 2) : deltaMinutes;

  await db
    .update(babysitterProfiles)
    .set({ averageResponseMinutes: newAvg })
    .where(eq(babysitterProfiles.userId, sitterId));
}

// ─── Certifications ───────────────────────────────────────────────────────────

export async function getCertifications(babysitterId: number) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(certifications)
    .where(eq(certifications.babysitterId, babysitterId));
}

export async function addCertification(
  data: typeof certifications.$inferInsert
) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  await db.insert(certifications).values(data);
}

export async function removeCertification(id: number, babysitterId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  await db
    .delete(certifications)
    .where(
      and(
        eq(certifications.id, id),
        eq(certifications.babysitterId, babysitterId)
      )
    );
}

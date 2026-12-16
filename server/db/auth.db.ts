import { randomBytes } from "crypto";
import { and, desc, eq, inArray, or, sql } from "drizzle-orm";
import { InsertUser, users } from "../../drizzle/schema";
import { ENV } from "../_core/env";
import { getDb } from "./connection";

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) throw new Error("User openId is required for upsert");
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");

  const values: InsertUser = { openId: user.openId };
  const updateSet: Record<string, unknown> = {};

  const textFields = ["name", "email", "loginMethod"] as const;
  for (const field of textFields) {
    const value = user[field];
    if (value === undefined) continue;
    const normalized = value ?? null;
    values[field] = normalized;
    updateSet[field] = normalized;
  }

  if (user.lastSignedIn !== undefined) {
    values.lastSignedIn = user.lastSignedIn;
    updateSet.lastSignedIn = user.lastSignedIn;
  }
  if (user.role !== undefined) {
    values.role = user.role;
    updateSet.role = user.role;
  } else if (user.openId === ENV.ownerOpenId) {
    values.role = "admin";
    updateSet.role = "admin";
  }
  if (!values.lastSignedIn)
    values.lastSignedIn = new Date()
      .toISOString()
      .slice(0, 19)
      .replace("T", " ");
  if (Object.keys(updateSet).length === 0)
    updateSet.lastSignedIn = new Date()
      .toISOString()
      .slice(0, 19)
      .replace("T", " ");

  await db.insert(users).values(values).onConflictDoUpdate({
    target: users.openId,
    set: updateSet,
  });
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db
    .select()
    .from(users)
    .where(eq(users.openId, openId))
    .limit(1);
  return result[0];
}

export async function getUserById(id: number) {
  const db = await getDb();
  if (!db) return null;
  const result = await db.select().from(users).where(eq(users.id, id)).limit(1);
  return result[0] ?? null;
}

export async function getUserByEmail(email: string) {
  const db = await getDb();
  if (!db) return null;
  const results = await db
    .select()
    .from(users)
    .where(eq(users.email, email))
    .limit(1);
  return results[0] ?? null;
}

export async function createLocalUser(data: {
  email: string;
  name: string;
  passwordHash: string;
  appRole: "parent" | "babysitter" | "admin";
}) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  const openId = `local_${Date.now()}_${randomBytes(16).toString("hex")}`;
  let insertResult: any;
  try {
    insertResult = await db
      .insert(users)
      .values({
        openId,
        email: data.email,
        name: data.name,
        passwordHash: data.passwordHash,
        appRole: data.appRole,
        role: data.appRole === "admin" ? "admin" : "user",
        loginMethod: "email",
        lastSignedIn: new Date(),
      })
      .returning({ id: users.id });
  } catch (err: any) {
    const code = err?.code ?? err?.cause?.code;
    if (code === "23505") {
      throw new Error("Email already registered");
    }
    throw err;
  }
  const insertedId = insertResult[0]?.id;
  if (!insertedId) {
    throw new Error("Failed to get insert ID after user creation");
  }
  const user = await getUserById(insertedId);
  if (!user) throw new Error("User not found after creation");
  return user;
}

export async function updateUser(id: number, data: Partial<InsertUser>) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  await db.update(users).set(data).where(eq(users.id, id));
}

export async function promoteToAdmin(email: string) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  const result = await db
    .update(users)
    .set({
      role: "admin" as const,
      appRole: "admin" as const,
    })
    .where(eq(users.email, email));
  return getUserByEmail(email);
}

export async function getAdminUsers() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(users).where(eq(users.role, "admin"));
}

export async function getAllUsers(
  limit = 50,
  offset = 0,
  search?: string,
  role?: string
) {
  const db = await getDb();
  if (!db) return [];

  let query = db.select().from(users);
  const conditions = [];

  if (search) {
    const s = `%${search}%`;
    conditions.push(
      or(
        sql`LOWER(${users.name}) LIKE LOWER(${s})`,
        sql`LOWER(${users.email}) LIKE LOWER(${s})`
      )
    );
  }

  if (role && role !== "all") {
    conditions.push(eq(users.appRole, role as any));
  }

  if (conditions.length > 0) {
    query = query.where(and(...conditions));
  }

  return query.limit(limit).offset(offset).orderBy(desc(users.createdAt));
}

export async function getUsersByIds(ids: number[]) {
  if (ids.length === 0) return [];
  const db = await getDb();
  if (!db) return [];
  return db.select().from(users).where(inArray(users.id, ids));
}

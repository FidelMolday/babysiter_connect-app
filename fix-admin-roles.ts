import { drizzle } from "drizzle-orm/node-postgres";
import { eq, or } from "drizzle-orm";
import { users } from "./drizzle/schema";
import "dotenv/config";

async function fixRoles() {
  if (!process.env.DATABASE_URL) {
    console.error("DATABASE_URL not found");
    return;
  }
  const db = drizzle(process.env.DATABASE_URL);

  // Find users who are admins in 'role' but not 'appRole'
  const result = await db
    .update(users)
    .set({ appRole: "admin" as const })
    .where(eq(users.role, "admin"));

  console.log("Updated inconsistent admin roles");
}

fixRoles().catch(console.error);

// Quick script to promote a user to admin
// Usage: npx tsx promote-admin.ts user@example.com

import { drizzle } from "drizzle-orm/node-postgres";
import { eq } from "drizzle-orm";
import { users } from "./drizzle/schema";

const email = process.argv[2];

if (!email) {
  console.error("Usage: npx tsx promote-admin.ts <email>");
  process.exit(1);
}

async function promote() {
  const db = drizzle(process.env.DATABASE_URL!);

  const result = await db
    .update(users)
    .set({
      role: "admin" as const,
      appRole: "admin" as const,
    })
    .where(eq(users.email, email));

  console.log(`Promoted ${email} to admin`);

  const [user] = await db.select().from(users).where(eq(users.email, email));
  console.log("User:", user);
}

promote().catch(console.error);

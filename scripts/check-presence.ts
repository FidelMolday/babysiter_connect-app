import { getDb } from "../server/db";
import { babysitterProfiles, users } from "../drizzle/schema";
import { eq } from "drizzle-orm";

async function main() {
  const db = await getDb();
  if (!db) {
    console.error("Database not available");
    process.exit(1);
  }

  const sitters = await db
    .select({
      id: users.id,
      name: users.name,
      role: users.role,
      appRole: users.appRole,
      lastActiveAt: babysitterProfiles.lastActiveAt,
    })
    .from(babysitterProfiles)
    .innerJoin(users, eq(babysitterProfiles.userId, users.id));

  console.log("Current system time (Date):", new Date());
  console.log("Current system time (ISO):", new Date().toISOString());
  console.log("Babysitters in database:");
  console.log(JSON.stringify(sitters, null, 2));
  process.exit(0);
}

main().catch(e => {
  console.error(e);
  process.exit(1);
});

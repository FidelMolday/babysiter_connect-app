import { getDb } from "../server/db";
import { users } from "../drizzle/schema";
import { eq } from "drizzle-orm";
import dotenv from "dotenv";

dotenv.config();

async function main() {
  const db = await getDb();
  if (!db) {
    console.error("No database connection");
    process.exit(1);
  }

  console.log("Updating existing users to verified...");

  const result = await db
    .update(users)
    .set({ isEmailVerified: true })
    .where(eq(users.isEmailVerified, false));

  console.log("Successfully marked existing users as verified");
  process.exit(0);
}

main().catch(e => {
  console.error("Error:", e);
  process.exit(1);
});

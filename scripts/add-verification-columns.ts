import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import "dotenv/config";

async function main() {
  if (!process.env.DATABASE_URL) {
    console.error("DATABASE_URL not set");
    process.exit(1);
  }

  console.log("Connecting to database...");
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
  const db = drizzle(pool);

  const [columns]: any = await pool.query(
    "SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = CURRENT_SCHEMA() AND TABLE_NAME = 'babysitter_profiles'"
  );

  const existingColumns = new Set(columns.map((c: any) => c.column_name));
  console.log("Existing columns:", [...existingColumns].join(", "));

  const columnsToAdd = [
    { name: "faceMatchScore", definition: "numeric(3,2) DEFAULT NULL" },
    { name: "livenessScore", definition: "numeric(3,2) DEFAULT NULL" },
    {
      name: "verificationConfidence",
      definition: "verification_confidence DEFAULT NULL",
    },
  ];

  for (const col of columnsToAdd) {
    if (existingColumns.has(col.name)) {
      console.log(`Column ${col.name} already exists, skipping...`);
      continue;
    }

    try {
      const query = `ALTER TABLE babysitter_profiles ADD COLUMN ${col.name} ${col.definition}`;
      console.log(`Adding column ${col.name}...`);
      await pool.query(query);
      console.log(`Added ${col.name}`);
    } catch (error: any) {
      console.error(`Error adding ${col.name}:`, error.message);
    }
  }

  await pool.end();
  console.log("Migration complete!");
}

main().catch(console.error);

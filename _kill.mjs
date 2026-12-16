import pg from "pg";
const url =
  "postgres://avnadmin:AVNS_mydDZ3KDchazcpUNHdI@pg-26f668-babysitter-connect.b.aivencloud.com:26071/defaultdb?sslmode=require&uselibpqcompat=true";
let attempts = 0;
while (attempts < 10) {
  try {
    const c = new pg.Client({
      connectionString: url,
      ssl: { rejectUnauthorized: false },
      connectionTimeoutMillis: 8000,
    });
    await c.connect();
    const r = await c.query(
      `SELECT count(*)::int as cnt FROM pg_stat_activity WHERE datname = current_database()`
    );
    console.log("Active connections:", r.rows[0].cnt);
    await c.query(
      `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = current_database() AND pid <> pg_backend_pid() AND state IN ('idle','idle in transaction')`
    );
    const r2 = await c.query(
      `SELECT count(*)::int as cnt FROM pg_stat_activity WHERE datname = current_database()`
    );
    console.log("After kill:", r2.rows[0].cnt);
    await c.end();
    break;
  } catch (e) {
    console.log(`Attempt ${attempts + 1} failed:`, e.message?.slice(0, 80));
    attempts++;
    await new Promise(r => setTimeout(r, 3000));
  }
}

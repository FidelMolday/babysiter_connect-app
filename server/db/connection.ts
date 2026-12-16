import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";

let _db: any = null;
let _dbInitPromise: Promise<any> | null = null;
let _pool: pg.Pool | null = null;
let _keepAliveTimer: ReturnType<typeof setInterval> | null = null;

const POOL_MAX = Number(process.env.DATABASE_POOL_MAX) || 2;
const APP_KEEPALIVE_MS = 20_000;

// Aiven's HAProxy does NOT forward TCP-level keepalives, so we must send
// application-level queries to prevent the proxy from killing idle connections.
function startAppKeepAlive(pool: pg.Pool) {
  _keepAliveTimer = setInterval(() => {
    pool.query("SELECT 1").catch(() => {});
  }, APP_KEEPALIVE_MS);
  _keepAliveTimer.unref();
}

function stopAppKeepAlive() {
  if (_keepAliveTimer) {
    clearInterval(_keepAliveTimer);
    _keepAliveTimer = null;
  }
}

async function warmPool(pool: pg.Pool): Promise<void> {
  const client = await pool.connect();
  client.release();
}

export async function getDb() {
  if (_db) return _db;

  if (_dbInitPromise) return _dbInitPromise;

  _dbInitPromise = (async () => {
    const rawUrl = process.env.DATABASE_URL;
    if (!rawUrl) {
      console.warn("[Database] No DATABASE_URL provided");
      return null;
    }

    try {
      console.log("[Database] Connecting to PostgreSQL (max: " + POOL_MAX + ")...");
      const { Pool } = pg;
      // Aiven (and some hosted PG) uses self-signed certs and sets sslmode=require.
      // pg-connection-string treats require as verify-full, which breaks on self-signed chains.
      // Normalize to no-verify so our explicit ssl option is honored.
      const connectionString = rawUrl
        .replace(/([?&])sslmode=require(&|$)/, "$1sslmode=no-verify$2")
        .replace(/([?&])sslmode=verify-ca(&|$)/, "$1sslmode=no-verify$2")
        .replace(/([?&])sslmode=prefer(&|$)/, "$1sslmode=no-verify$2");
      const isLocal = /localhost|127\.0\.0\.1|::1/.test(connectionString);
      _pool = new Pool({
        connectionString,
        connectionTimeoutMillis: 15000,
        max: POOL_MAX,
        min: 1,
        idleTimeoutMillis: 120000,
        keepAlive: true,
        keepAliveInitialDelayMillis: 10000,
        ssl: isLocal ? undefined : { rejectUnauthorized: false },
      });
      _pool.on("error", err => {
        console.error("[Database] Pool error:", err.message);
      });

      await warmPool(_pool);
      startAppKeepAlive(_pool);

      const db = drizzle(_pool);
      _db = db;
      console.log("[Database] Connected successfully");
      return db;
    } catch (error) {
      console.error("[Database] Failed to connect:", error);
      _dbInitPromise = null;
      return null;
    }
  })();

  return _dbInitPromise;
}

export async function closePool() {
  stopAppKeepAlive();
  if (_pool) {
    await _pool.end();
    _pool = null;
    _db = null;
    _dbInitPromise = null;
  }
}

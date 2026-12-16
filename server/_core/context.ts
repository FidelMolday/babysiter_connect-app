import type { CreateExpressContextOptions } from "@trpc/server/adapters/express";
import type { User } from "../../drizzle/schema";
import { parse as parseCookieHeader } from "cookie";
import { jwtVerify } from "jose";
import { COOKIE_NAME } from "@shared/const";
import * as db from "../db";

export type TrpcContext = {
  req: CreateExpressContextOptions["req"];
  res: CreateExpressContextOptions["res"];
  user: User | null;
};

async function withRetry<T>(fn: () => Promise<T>, retries = 2): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await fn();
    } catch (e: any) {
      const isConnectionError =
        e?.code === "ECONNRESET" ||
        e?.cause?.code === "ECONNRESET" ||
        e?.cause?.message?.includes("Connection terminated unexpectedly") ||
        e?.cause?.message?.includes("remaining connection slots") ||
        e?.cause?.message?.includes("too many clients");
      if (i >= retries || !isConnectionError) throw e;
      await new Promise(r => setTimeout(r, 1000 * (i + 1)));
    }
  }
}

export async function createContext(
  opts: CreateExpressContextOptions
): Promise<TrpcContext> {
  let user: User | null = null;

  try {
    const cookies = parseCookieHeader(opts.req.headers.cookie ?? "");
    const sessionCookie = cookies[COOKIE_NAME];
    if (sessionCookie) {
      const jwtSecret = process.env.JWT_SECRET;
      if (!jwtSecret) {
        throw new Error(
          "CRITICAL: JWT_SECRET environment variable is not configured"
        );
      }
      const secret = new TextEncoder().encode(jwtSecret);
      const { payload } = await jwtVerify(sessionCookie, secret);
      const userId = payload.userId as number;
      if (userId) {
        const foundUser = await withRetry(() => db.getUserById(userId));
        user = foundUser ?? null;
      }
    }
  } catch (error) {
    console.error("[Context] Failed to verify session:", error);
    user = null;
  }

  return {
    req: opts.req,
    res: opts.res,
    user,
  };
}

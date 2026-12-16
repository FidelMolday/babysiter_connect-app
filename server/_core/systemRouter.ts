import { z } from "zod";
import { notifyOwner } from "./notification";
import { adminProcedure, publicProcedure, router } from "./trpc";

let cachedRate: { rate: number; timestamp: number } | null = null;
const CACHE_TTL = 60 * 60 * 1000; // 1 hour
const FALLBACK_RATE = 130;

async function fetchExchangeRate(): Promise<number> {
  if (cachedRate && Date.now() - cachedRate.timestamp < CACHE_TTL) {
    return cachedRate.rate;
  }
  try {
    const res = await fetch("https://open.er-api.com/v6/latest/USD", {
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const rate = Number(data?.rates?.KES);
    if (!rate || rate <= 0) throw new Error("Invalid KES rate");
    cachedRate = { rate, timestamp: Date.now() };
    return rate;
  } catch (err) {
    console.warn("[ExchangeRate] API failed, using fallback:", err);
    return FALLBACK_RATE;
  }
}

export const systemRouter = router({
  getExchangeRate: publicProcedure.query(async () => {
    const rate = await fetchExchangeRate();
    return { rate, source: cachedRate ? "live" : "fallback" };
  }),
  health: publicProcedure
    .input(
      z.object({
        timestamp: z.number().min(0, "timestamp cannot be negative"),
      })
    )
    .query(() => ({
      ok: true,
    })),

  notifyOwner: adminProcedure
    .input(
      z.object({
        title: z.string().min(1, "title is required"),
        content: z.string().min(1, "content is required"),
      })
    )
    .mutation(async ({ input }) => {
      const delivered = await notifyOwner(input);

      if (!delivered && process.env.ADMIN_EMAIL) {
        // Fallback to email if primary notification service fails
        try {
          const { sendAdminAlertEmail } = await import("./email");
          await sendAdminAlertEmail(
            `Notification from ${process.env.APP_NAME || "BabySitter Connect"}: ${input.title}`,
            input.content
          );
          return true;
        } catch (emailErr) {
          console.error("[Notification] Fallback email also failed:", emailErr);
          return false;
        }
      }

      return {
        success: delivered,
      } as const;
    }),
});

import { ENV } from "./env";

let cachedRate: number | null = null;
let cacheTimestamp: number = 0;
const CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour

/**
 * Fetch the current KES/USD exchange rate from Open Exchange Rates.
 * Results are cached in-memory for 1 hour.
 */
export async function getKesRate(): Promise<number> {
  if (cachedRate !== null && Date.now() - cacheTimestamp < CACHE_TTL_MS) {
    return cachedRate;
  }

  if (!ENV.openExchangeRatesApiKey) {
    console.warn(
      "[Forex] OPEN_EXCHANGE_RATES_API_KEY not configured, using fallback rate 130"
    );
    return 130;
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    const res = await fetch(
      `https://openexchangerates.org/api/latest.json?app_id=${ENV.openExchangeRatesApiKey}&symbols=KES`,
      { signal: controller.signal }
    );
    clearTimeout(timeout);

    if (!res.ok) {
      throw new Error(`Open Exchange Rates returned ${res.status}`);
    }

    const data: { rates?: { KES?: number } } = await res.json();
    const rate = data.rates?.KES;

    if (!rate || rate <= 0) {
      throw new Error("Invalid KES rate from Open Exchange Rates");
    }

    cachedRate = rate;
    cacheTimestamp = Date.now();
    return rate;
  } catch (error) {
    console.error("[Forex] Failed to fetch KES rate:", error);
    if (cachedRate !== null) {
      console.log("[Forex] Returning stale cached rate", cachedRate);
      return cachedRate;
    }
    return 130;
  }
}

/**
 * Convert USD amount to KES using the latest exchange rate.
 */
export async function usdToKes(
  usdAmount: number
): Promise<{ kesAmount: number; rate: number }> {
  const rate = await getKesRate();
  const kesAmount = Math.round(usdAmount * rate * 100) / 100;
  return { kesAmount, rate };
}

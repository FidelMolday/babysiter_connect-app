/**
 * Currency detection utilities
 * Automatically determines currency based on user location
 */

// Cache for user's currency to avoid repeated detection
let cachedCurrency: string | null = null;
let cacheExpiry: number = 0;
const CACHE_DURATION = 5 * 60 * 1000; // 5 minutes

// Cache for exchange rate
let cachedExchangeRate: number | null = null;
let cachedRateSource: string = "fallback";
let rateCacheExpiry: number = 0;
const RATE_CACHE_DURATION = 30 * 60 * 1000; // 30 minutes
const FALLBACK_RATE = 130;

/**
 * Fetches live USD/KES exchange rate from server
 */
export async function getExchangeRate(): Promise<number> {
  if (cachedExchangeRate && Date.now() < rateCacheExpiry) {
    return cachedExchangeRate;
  }
  try {
    const res = await fetch("/api/trpc/system.getExchangeRate", {
      credentials: "include",
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    // tRPC superjson response: { result: { data: { json: { rate, source }, meta } } }
    const payload = json?.result?.data;
    const raw = payload?.json ?? payload ?? json;
    cachedExchangeRate = Number(raw.rate) || FALLBACK_RATE;
    cachedRateSource = raw.source || "fallback";
    rateCacheExpiry = Date.now() + RATE_CACHE_DURATION;
    return cachedExchangeRate;
  } catch {
    cachedExchangeRate = FALLBACK_RATE;
    cachedRateSource = "fallback";
    rateCacheExpiry = Date.now() + RATE_CACHE_DURATION;
    return FALLBACK_RATE;
  }
}

/**
 * Detects if user is in Kenya based on IP/browser
 * Returns "KES" for Kenya, "USD" for others
 */
export async function detectUserCurrency(): Promise<string> {
  // Return cached value if still valid
  if (cachedCurrency && Date.now() < cacheExpiry) {
    return cachedCurrency;
  }

  // Method 1: Try IP geolocation via server proxy (avoids Cloudflare blocking)
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 3000);

    const response = await fetch("/api/geo/ip", {
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    if (response.ok) {
      const data = await response.json();
      if (data.country) {
        cachedCurrency = data.country === "KE" ? "KES" : "USD";
        cacheExpiry = Date.now() + CACHE_DURATION;
        return cachedCurrency;
      }
    }
  } catch {
    // IP API failed, continue to fallback methods
  }

  // Method 2: Check browser language/timezone for Kenya indicators
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const language = navigator.language || navigator.languages?.[0] || "";

  // Kenya timezone or Swahili language
  if (timezone === "Africa/Nairobi" || language.startsWith("sw")) {
    cachedCurrency = "KES";
    cacheExpiry = Date.now() + CACHE_DURATION;
    return "KES";
  }

  // Default to USD
  cachedCurrency = "USD";
  cacheExpiry = Date.now() + CACHE_DURATION;
  return "USD";
}

/**
 * Gets currency display symbol
 */
export function getCurrencySymbol(currency: string): string {
  switch (currency) {
    case "KES":
      return "Ksh";
    case "USD":
    default:
      return "$";
  }
}

/**
 * Detects user's country code based on IP/browser
 * Returns "KE" for Kenya, "US" for others (and most other countries)
 */
let cachedCountry: string | null = null;
let countryCacheExpiry: number = 0;
const COUNTRY_CACHE_DURATION = 10 * 60 * 1000; // 10 minutes

export async function detectUserCountry(): Promise<string> {
  if (cachedCountry && Date.now() < countryCacheExpiry) {
    return cachedCountry;
  }

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 3000);
    const response = await fetch("/api/geo/ip", {
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    if (response.ok) {
      const data = await response.json();
      if (data.country) {
        cachedCountry = data.country === "KE" ? "KE" : "US";
        countryCacheExpiry = Date.now() + COUNTRY_CACHE_DURATION;
        return cachedCountry;
      }
    }
  } catch {}

  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const language = navigator.language || navigator.languages?.[0] || "";

  if (timezone === "Africa/Nairobi" || language.startsWith("sw")) {
    cachedCountry = "KE";
    countryCacheExpiry = Date.now() + COUNTRY_CACHE_DURATION;
    return "KE";
  }

  cachedCountry = "US";
  countryCacheExpiry = Date.now() + COUNTRY_CACHE_DURATION;
  return "US";
}

/**
 * Formats amount for Stripe (converts to cents/subunits)
 */
export function toStripeAmount(amount: number, currency: string): number {
  // Both KES and USD use 100 subunits
  return Math.round(amount * 100);
}

/**
 * Parses amount from Stripe (converts from cents/subunits)
 */
export function fromStripeAmount(amount: number, currency: string): number {
  return amount / 100;
}

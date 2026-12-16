import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { detectUserCountry, detectUserCurrency } from "@/lib/currency";

type Region = "KE" | "US";
type Currency = "KES" | "USD";

interface RegionContextValue {
  region: Region;
  currency: Currency;
  country: string;
  loading: boolean;
}

const RegionContext = createContext<RegionContextValue>({
  region: "US",
  currency: "USD",
  country: "United States",
  loading: true,
});

const STORAGE_KEY = "babysitter-connect-region";
const CACHE_DURATION = 7 * 24 * 60 * 60 * 1000; // 7 days

interface CachedData {
  region: Region;
  currency: Currency;
  country: string;
  expiry: number;
}

function loadCache(): CachedData | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const data: CachedData = JSON.parse(raw);
    if (Date.now() > data.expiry) {
      localStorage.removeItem(STORAGE_KEY);
      return null;
    }
    return data;
  } catch {
    return null;
  }
}

function saveCache(region: Region, currency: Currency, country: string) {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ region, currency, country, expiry: Date.now() + CACHE_DURATION })
    );
  } catch { }
}

export function RegionProvider({ children }: { children: ReactNode }) {
  const [value, setValue] = useState<RegionContextValue>(() => {
    const cached = loadCache();
    if (cached) {
      return { ...cached, loading: false };
    }
    return { region: "US", currency: "USD", country: "United States", loading: true };
  });

  useEffect(() => {
    const cached = loadCache();
    if (cached) {
      setValue({ ...cached, loading: false });
      return;
    }

    (async () => {
      const [countryCode, curr] = await Promise.all([
        detectUserCountry(),
        detectUserCurrency(),
      ]);
      const region = countryCode === "KE" ? "KE" : "US";
      const currency = curr === "KES" ? "KES" : "USD";
      const country = region === "KE" ? "Kenya" : "United States";
      saveCache(region, currency, country);
      setValue({ region, currency, country, loading: false });
    })();
  }, []);

  return <RegionContext.Provider value={value}>{children}</RegionContext.Provider>;
}

export function useRegion() {
  return useContext(RegionContext);
}

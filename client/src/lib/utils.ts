import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Formats a price with currency conversion
 * Converts USD to KES if viewer is in Kenya
 * Shows native currency symbol based on viewer's location
 * Falls back to hardcoded 130 rate if exchange rate not available
 */
export function formatPrice(
  amount: number | string,
  viewerCurrency: string = "USD",
  convertFromUSD: boolean = true,
  exchangeRate?: number,
  sourceCurrency?: string
) {
  const numAmount = typeof amount === "string" ? parseFloat(amount) : amount;

  if (isNaN(numAmount)) return "Price Unavailable";

  let displayAmount = numAmount;
  let displayCurrency = sourceCurrency || viewerCurrency;

  // Only convert if source is USD and viewer is in a different currency
  if (viewerCurrency === "KES" && convertFromUSD && (!sourceCurrency || sourceCurrency === "USD")) {
    const rate = exchangeRate ?? 130;
    displayAmount = numAmount * rate;
    displayCurrency = "KES";
  }

  // Format with currency symbol
  const formatted = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: displayCurrency,
    currencyDisplay: "symbol",
    maximumFractionDigits: 0,
  }).format(displayAmount);

  return formatted;
}

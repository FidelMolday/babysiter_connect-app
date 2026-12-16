const SAFARICOM_PREFIXES = ["7", "11"];

/**
 * Format a Kenyan phone number to 254 international format.
 * Accepts: 07XX, 01XX, +2547XX, 2547XX, 011XX, etc.
 * Validates it's a Safaricom number (07X, 011).
 * Returns null for invalid or non-Safaricom numbers.
 */
export function formatPhoneKE(input: string): string | null {
  if (!input || typeof input !== "string") return null;

  let cleaned = input.replace(/[\s\-()]/g, "");

  if (cleaned.startsWith("+")) {
    cleaned = cleaned.slice(1);
  }

  if (cleaned.startsWith("0")) {
    cleaned = "254" + cleaned.slice(1);
  }

  if (!cleaned.startsWith("254")) {
    return null;
  }

  const afterCountryCode = cleaned.slice(3);
  if (afterCountryCode.length !== 9) {
    return null;
  }

  const valid = SAFARICOM_PREFIXES.some(p => afterCountryCode.startsWith(p));
  if (!valid) {
    return null;
  }

  return cleaned;
}

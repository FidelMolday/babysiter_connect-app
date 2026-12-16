import { describe, it, expect } from "vitest";
import {
  getCurrencySymbol,
  toStripeAmount,
  fromStripeAmount,
} from "./currency";

describe("getCurrencySymbol", () => {
  it("returns Ksh for KES", () => {
    expect(getCurrencySymbol("KES")).toBe("Ksh");
  });

  it("returns $ for USD", () => {
    expect(getCurrencySymbol("USD")).toBe("$");
  });

  it("returns $ for unknown currency", () => {
    expect(getCurrencySymbol("EUR")).toBe("$");
  });
});

describe("toStripeAmount", () => {
  it("converts dollars to cents", () => {
    expect(toStripeAmount(10, "USD")).toBe(1000);
  });

  it("rounds to nearest integer", () => {
    expect(toStripeAmount(10.456, "USD")).toBe(1046);
  });

  it("handles KES", () => {
    expect(toStripeAmount(100, "KES")).toBe(10000);
  });
});

describe("fromStripeAmount", () => {
  it("converts cents to dollars", () => {
    expect(fromStripeAmount(1000, "USD")).toBe(10);
  });

  it("handles KES subunits", () => {
    expect(fromStripeAmount(10000, "KES")).toBe(100);
  });
});

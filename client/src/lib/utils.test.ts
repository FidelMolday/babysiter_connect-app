import { describe, it, expect } from "vitest";
import { cn, formatPrice } from "./utils";

describe("cn", () => {
  it("merges class names", () => {
    expect(cn("foo", "bar")).toBe("foo bar");
  });

  it("handles conditional classes", () => {
    expect(cn("base", false && "hidden", "visible")).toBe("base visible");
  });

  it("merges tailwind conflicts", () => {
    expect(cn("px-4", "px-2")).toBe("px-2");
  });

  it("handles undefined and null", () => {
    expect(cn("a", undefined, null, "b")).toBe("a b");
  });
});

describe("formatPrice", () => {
  it("formats USD by default", () => {
    const result = formatPrice(50);
    expect(result).toContain("50");
  });

  it("converts USD to KES with default rate", () => {
    const result = formatPrice(50, "KES", true);
    expect(result).toContain("6,500");
    expect(result).toContain("KES");
  });

  it("converts USD to KES with custom rate", () => {
    const result = formatPrice(50, "KES", true, 140);
    expect(result).toContain("7,000");
    expect(result).toContain("KES");
  });

  it("returns Price Unavailable for NaN", () => {
    expect(formatPrice("not-a-number")).toBe("Price Unavailable");
  });

  it("handles string number input", () => {
    const result = formatPrice("25");
    expect(result).toContain("25");
  });
});

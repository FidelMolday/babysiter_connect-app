import { describe, it, expect } from "vitest";
import {
  getBookingTabGroup,
  groupBookingsByTab,
  STATUS_CONFIG,
  TAB_GROUPS,
} from "./bookingStatus";

describe("STATUS_CONFIG", () => {
  it("has all expected statuses", () => {
    expect(STATUS_CONFIG).toHaveProperty("pending");
    expect(STATUS_CONFIG).toHaveProperty("confirmed");
    expect(STATUS_CONFIG).toHaveProperty("completed");
    expect(STATUS_CONFIG).toHaveProperty("cancelled");
    expect(STATUS_CONFIG).toHaveProperty("disputed");
    expect(STATUS_CONFIG).toHaveProperty("refunded");
  });

  it("pending has correct label and color", () => {
    expect(STATUS_CONFIG.pending.label).toBe("Pending");
    expect(STATUS_CONFIG.pending.color).toContain("amber");
  });
});

describe("TAB_GROUPS", () => {
  it("has three tabs", () => {
    expect(TAB_GROUPS).toHaveLength(3);
  });

  it("includes active, past, cancelled", () => {
    const values = TAB_GROUPS.map(t => t.value);
    expect(values).toContain("active");
    expect(values).toContain("past");
    expect(values).toContain("cancelled");
  });
});

describe("getBookingTabGroup", () => {
  it("returns active for pending", () => {
    expect(getBookingTabGroup("pending")).toBe("active");
  });

  it("returns active for confirmed", () => {
    expect(getBookingTabGroup("confirmed")).toBe("active");
  });

  it("returns past for completed", () => {
    expect(getBookingTabGroup("completed")).toBe("past");
  });

  it("returns past for disputed", () => {
    expect(getBookingTabGroup("disputed")).toBe("past");
  });

  it("returns past for refunded", () => {
    expect(getBookingTabGroup("refunded")).toBe("past");
  });

  it("returns cancelled for cancelled", () => {
    expect(getBookingTabGroup("cancelled")).toBe("cancelled");
  });

  it("returns past for null", () => {
    expect(getBookingTabGroup(null)).toBe("past");
  });

  it("returns past for undefined", () => {
    expect(getBookingTabGroup(undefined)).toBe("past");
  });
});

describe("groupBookingsByTab", () => {
  const bookings = [
    { id: 1, status: "pending" },
    { id: 2, status: "confirmed" },
    { id: 3, status: "completed" },
    { id: 4, status: "cancelled" },
    { id: 5, status: "disputed" },
  ];

  it("groups bookings correctly", () => {
    const grouped = groupBookingsByTab(bookings);
    expect(grouped.active).toHaveLength(2);
    expect(grouped.past).toHaveLength(2);
    expect(grouped.cancelled).toHaveLength(1);
  });

  it("returns empty arrays for missing statuses", () => {
    const grouped = groupBookingsByTab([]);
    expect(grouped.active).toEqual([]);
    expect(grouped.past).toEqual([]);
    expect(grouped.cancelled).toEqual([]);
  });
});

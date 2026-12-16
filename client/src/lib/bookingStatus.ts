import { Clock, CheckCircle, X, AlertTriangle, Calendar } from "lucide-react";

export const STATUS_CONFIG: Record<
  string,
  { label: string; color: string; icon: any }
> = {
  pending: {
    label: "Pending",
    color: "bg-amber-100 text-amber-800",
    icon: Clock,
  },
  confirmed: {
    label: "Confirmed",
    color: "bg-emerald-100 text-emerald-800",
    icon: CheckCircle,
  },
  completed: {
    label: "Completed",
    color: "bg-blue-100 text-blue-800",
    icon: CheckCircle,
  },
  cancelled: { label: "Cancelled", color: "bg-red-100 text-red-800", icon: X },
  disputed: {
    label: "Disputed",
    color: "bg-purple-100 text-purple-800",
    icon: AlertTriangle,
  },
  refunded: {
    label: "Refunded",
    color: "bg-orange-100 text-orange-800",
    icon: X,
  },
};

export type TabGroup = "active" | "past" | "cancelled";

export const TAB_GROUPS: { value: TabGroup; label: string }[] = [
  { value: "active", label: "Active" },
  { value: "past", label: "Past" },
  { value: "cancelled", label: "Cancelled" },
];

export function getBookingTabGroup(
  status: string | null | undefined
): TabGroup {
  switch (status) {
    case "pending":
    case "confirmed":
      return "active";
    case "completed":
    case "disputed":
    case "refunded":
      return "past";
    case "cancelled":
      return "cancelled";
    default:
      return "past";
  }
}

export function groupBookingsByTab<T extends { status?: string | null }>(
  bookings: T[]
): Record<TabGroup, T[]> {
  return {
    active: bookings.filter(b => getBookingTabGroup(b.status) === "active"),
    past: bookings.filter(b => getBookingTabGroup(b.status) === "past"),
    cancelled: bookings.filter(
      b => getBookingTabGroup(b.status) === "cancelled"
    ),
  };
}

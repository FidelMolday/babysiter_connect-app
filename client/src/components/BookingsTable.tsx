import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Eye, Clock, CheckCircle, X, AlertTriangle } from "lucide-react";
import { STATUS_CONFIG } from "@/lib/bookingStatus";

const TYPE_STYLES: Record<string, string> = {
  hourly: "bg-sky-100 text-sky-700 dark:bg-sky-900/30 dark:text-sky-400",
  daily:
    "bg-violet-100 text-violet-700 dark:bg-violet-900/30 dark:text-violet-400",
  monthly: "bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-400",
};

interface Booking {
  id: number;
  status?: string | null;
  bookingType?: string | null;
  sessionDate?: string | null;
  startTime?: string | null;
  endTime?: string | null;
  totalAmount?: string | number | null;
  parent?: { id: number; name?: string | null; email?: string | null };
  babysitter?: { id: number; name?: string | null; email?: string | null };
}

interface BookingsTableProps {
  bookings: Booking[];
  onView: (booking: Booking) => void;
}

export default function BookingsTable({
  bookings,
  onView,
}: BookingsTableProps) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className="w-16">#</TableHead>
          <TableHead className="w-36">Parent</TableHead>
          <TableHead className="w-36">Sitter</TableHead>
          <TableHead className="w-28">Date</TableHead>
          <TableHead className="w-24">Type</TableHead>
          <TableHead className="w-24 text-right">Amount</TableHead>
          <TableHead className="w-28">Status</TableHead>
          <TableHead className="w-20 text-right">Action</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {bookings.map(booking => {
          const cfg = STATUS_CONFIG[booking.status ?? "pending"];
          const StatusIcon = cfg?.icon ?? Clock;
          return (
            <TableRow
              key={booking.id}
              className="cursor-pointer group"
              onClick={() => onView(booking)}
            >
              <TableCell className="text-muted-foreground font-mono text-xs">
                #{booking.id}
              </TableCell>
              <TableCell className="text-sm truncate max-w-[140px]">
                {booking.parent?.name ?? booking.parent?.email ?? "—"}
              </TableCell>
              <TableCell className="text-sm truncate max-w-[140px]">
                {booking.babysitter?.name ?? booking.babysitter?.email ?? "—"}
              </TableCell>
              <TableCell className="text-sm text-muted-foreground whitespace-nowrap">
                {booking.sessionDate
                  ? new Date(booking.sessionDate).toLocaleDateString()
                  : "—"}
              </TableCell>
              <TableCell>
                <Badge
                  className={`text-[10px] font-medium ${TYPE_STYLES[booking.bookingType ?? "hourly"] ?? "bg-gray-100 text-gray-800"}`}
                >
                  {booking.bookingType ?? "hourly"}
                </Badge>
              </TableCell>
              <TableCell className="text-right text-sm font-mono">
                ${Number(booking.totalAmount ?? 0).toFixed(2)}
              </TableCell>
              <TableCell>
                <Badge
                  className={`text-[11px] font-medium gap-1 ${cfg?.color ?? "bg-gray-100 text-gray-800"}`}
                >
                  <StatusIcon className="w-3 h-3" />
                  {cfg?.label ?? booking.status ?? "unknown"}
                </Badge>
              </TableCell>
              <TableCell className="text-right">
                <Button
                  size="sm"
                  variant="ghost"
                  className="gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity"
                  onClick={e => {
                    e.stopPropagation();
                    onView(booking);
                  }}
                >
                  <Eye className="w-3.5 h-3.5" />
                  View
                </Button>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}

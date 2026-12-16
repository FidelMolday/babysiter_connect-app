import { useState, useEffect } from "react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Spinner } from "@/components/ui/spinner";
import { trpc } from "@/lib/trpc";
import { STATUS_CONFIG } from "@/lib/bookingStatus";
import {
  Calendar,
  Clock,
  DollarSign,
  User,
  XCircle,
  CheckCircle,
  AlertTriangle,
  ExternalLink,
} from "lucide-react";
import { toast } from "sonner";
import { useLocation } from "wouter";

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
  endDate?: string | null;
  startTime?: string | null;
  endTime?: string | null;
  totalHours?: string | number | null;
  grossAmount?: string | number | null;
  platformFee?: string | number | null;
  totalAmount?: string | number | null;
  babysitterPayout?: string | number | null;
  sessionStatus?: string | null;
  cancellationReason?: string | null;
  cancelledBy?: string | null;
  parent?: { id: number; name?: string | null; email?: string | null };
  babysitter?: { id: number; name?: string | null; email?: string | null };
}

interface BookingDetailPanelProps {
  booking: Booking | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onStatusChange?: () => void;
}

export default function BookingDetailPanel({
  booking,
  open,
  onOpenChange,
  onStatusChange,
}: BookingDetailPanelProps) {
  const [, navigate] = useLocation();
  const [localStatus, setLocalStatus] = useState(booking?.status ?? "");

  useEffect(() => {
    setLocalStatus(booking?.status ?? "");
  }, [booking?.status]);

  const updateStatus = trpc.admin.updateBookingStatus.useMutation({
    onSuccess: () => {
      toast.success(`Booking marked as ${localStatus}`);
      onStatusChange?.();
    },
    onError: err => toast.error(err.message),
  });

  const handleCancel = () => {
    if (!booking) return;
    setLocalStatus("cancelled");
    updateStatus.mutate({ bookingId: booking.id, status: "cancelled" });
  };

  const handleComplete = () => {
    if (!booking) return;
    setLocalStatus("completed");
    updateStatus.mutate({ bookingId: booking.id, status: "completed" });
  };

  const isPending = updateStatus.isPending;
  if (!booking) return null;

  const cfg = STATUS_CONFIG[booking.status ?? "pending"];
  const isSessionActive = booking.sessionStatus === "active";

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="sm:max-w-[540px] p-0 flex flex-col">
        <SheetHeader className="p-5 pb-0">
          <div className="flex items-start justify-between gap-3">
            <div className="flex-1 min-w-0">
              <SheetTitle className="text-base flex items-center gap-2">
                <span>Booking #{booking.id}</span>
                {cfg && (
                  <Badge
                    className={`text-[10px] font-medium gap-1 ${cfg.color}`}
                  >
                    <cfg.icon className="w-3 h-3" />
                    {cfg.label}
                  </Badge>
                )}
                <Badge
                  className={`text-[10px] font-medium ${TYPE_STYLES[booking.bookingType ?? "hourly"]}`}
                >
                  {booking.bookingType ?? "hourly"}
                </Badge>
              </SheetTitle>
              <SheetDescription className="mt-2 space-y-1 text-xs">
                <div className="flex items-center gap-1">
                  <Calendar className="w-3 h-3" />
                  {booking.sessionDate
                    ? new Date(booking.sessionDate).toLocaleDateString()
                    : "—"}
                  {booking.endDate && (
                    <> – {new Date(booking.endDate).toLocaleDateString()}</>
                  )}
                </div>
                {booking.bookingType === "hourly" && booking.startTime && (
                  <div className="flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    {booking.startTime} – {booking.endTime}
                    {booking.totalHours && <> ({booking.totalHours}h)</>}
                  </div>
                )}
                {isSessionActive && (
                  <Badge className="bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400 text-[10px]">
                    Session Active
                  </Badge>
                )}
              </SheetDescription>
            </div>
          </div>
        </SheetHeader>

        <div className="px-5 py-3 grid grid-cols-2 gap-4 border-b">
          <div>
            <div className="text-[11px] text-muted-foreground uppercase tracking-wide mb-1">
              Parent
            </div>
            <div className="flex items-center gap-2">
              <User className="w-4 h-4 text-muted-foreground" />
              <span className="text-sm font-medium truncate">
                {booking.parent?.name ?? booking.parent?.email ?? "—"}
              </span>
            </div>
            {booking.parent?.email && (
              <div className="text-xs text-muted-foreground truncate mt-0.5">
                {booking.parent.email}
              </div>
            )}
          </div>
          <div>
            <div className="text-[11px] text-muted-foreground uppercase tracking-wide mb-1">
              Sitter
            </div>
            <div className="flex items-center gap-2">
              <User className="w-4 h-4 text-muted-foreground" />
              <span className="text-sm font-medium truncate">
                {booking.babysitter?.name ?? booking.babysitter?.email ?? "—"}
              </span>
            </div>
            {booking.babysitter?.email && (
              <div className="text-xs text-muted-foreground truncate mt-0.5">
                {booking.babysitter.email}
              </div>
            )}
          </div>
        </div>

        {(booking.grossAmount ||
          booking.platformFee ||
          booking.totalAmount ||
          booking.babysitterPayout) && (
          <div className="px-5 py-3 border-b space-y-2">
            <div className="text-[11px] text-muted-foreground uppercase tracking-wide">
              Payment
            </div>
            {booking.grossAmount != null && (
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Gross</span>
                <span>${Number(booking.grossAmount).toFixed(2)}</span>
              </div>
            )}
            {booking.platformFee != null && (
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Platform fee</span>
                <span className="text-destructive">
                  -${Number(booking.platformFee).toFixed(2)}
                </span>
              </div>
            )}
            {booking.totalAmount != null && (
              <div className="flex justify-between text-sm font-semibold border-t border-border/50 pt-1">
                <span>Total charged</span>
                <span>${Number(booking.totalAmount).toFixed(2)}</span>
              </div>
            )}
            {booking.babysitterPayout != null && (
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Sitter payout</span>
                <span className="text-emerald-600">
                  ${Number(booking.babysitterPayout).toFixed(2)}
                </span>
              </div>
            )}
          </div>
        )}

        {booking.cancellationReason && (
          <div className="px-5 py-3 border-b">
            <div className="text-[11px] text-muted-foreground uppercase tracking-wide mb-1">
              Cancellation reason
            </div>
            <p className="text-sm text-muted-foreground">
              {booking.cancellationReason}
            </p>
            {booking.cancelledBy && (
              <p className="text-xs text-muted-foreground mt-1">
                Cancelled by: {booking.cancelledBy}
              </p>
            )}
          </div>
        )}

        <div className="px-5 py-3 flex items-center gap-2 border-b">
          {(localStatus === "pending" || localStatus === "confirmed") && (
            <Button
              size="sm"
              variant="destructive"
              className="gap-1.5"
              onClick={handleCancel}
              disabled={isPending}
            >
              {isPending ? (
                <Spinner className="w-3.5 h-3.5" />
              ) : (
                <XCircle className="w-3.5 h-3.5" />
              )}
              Cancel Booking
            </Button>
          )}
          {localStatus === "confirmed" && (
            <Button
              size="sm"
              variant="default"
              className="gap-1.5"
              onClick={handleComplete}
              disabled={isPending}
            >
              {isPending ? (
                <Spinner className="w-3.5 h-3.5" />
              ) : (
                <CheckCircle className="w-3.5 h-3.5" />
              )}
              Mark Complete
            </Button>
          )}
          {localStatus === "disputed" && (
            <Button
              size="sm"
              variant="outline"
              className="gap-1.5"
              onClick={() => {
                navigate(`/admin/disputes/${booking.id}`);
              }}
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              Resolve Dispute
              <ExternalLink className="w-3 h-3" />
            </Button>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

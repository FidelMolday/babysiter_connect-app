import { Button } from "./ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Badge } from "./ui/badge";
import {
  DownloadIcon,
  MapPinIcon,
  ClockIcon,
  CheckCircle2Icon,
  XCircleIcon,
} from "lucide-react";
import { toast } from "sonner";
import { jsPDF } from "jspdf";

interface SessionSummaryProps {
  booking: {
    id: number;
    checkedInAt?: string | null;
    checkedOutAt?: string | null;
    durationMinutes?: number | null;
    locationConfirmed?: boolean | number | null;
    startLatitude?: string | number | null;
    startLongitude?: string | number | null;
    endLatitude?: string | number | null;
    endLongitude?: string | number | null;
    sessionDate?: string | null;
    startTime?: string | null;
    endTime?: string | null;
    bookingType?: string | null;
    totalAmount?: string | number | null;
    babysitterName?: string;
    parentName?: string;
  };
  showExport?: boolean;
}

export function SessionSummary({
  booking,
  showExport = true,
}: SessionSummaryProps) {
  const locationConfirmed =
    booking.locationConfirmed === true || booking.locationConfirmed === 1;
  const durationMinutes = booking.durationMinutes ?? 0;
  const hours = Math.floor(durationMinutes / 60);
  const mins = durationMinutes % 60;
  const durationStr = hours > 0 ? `${hours}h ${mins}m` : `${mins}m`;

  const formatTime = (dt?: string | null) => {
    if (!dt) return "--:--";
    const d = new Date(dt.includes("T") ? dt : dt + "Z");
    return d.toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });
  };

  const handleExportPDF = async () => {
    try {
      const pdf = new jsPDF("p", "mm", "a4");
      const pageWidth = pdf.internal.pageSize.getWidth();
      let y = 20;

      pdf.setFontSize(16);
      pdf.text("Session Summary", pageWidth / 2, y, { align: "center" });
      y += 10;

      pdf.setFontSize(10);
      pdf.text(`Date: ${booking.sessionDate ?? "--"}`, 14, y);
      y += 6;
      pdf.text(
        `Scheduled: ${booking.startTime ?? "--:--"} \u2013 ${booking.endTime ?? "--:--"}`,
        14,
        y
      );
      y += 10;

      pdf.setFontSize(11);
      pdf.text(`Start: ${formatTime(booking.checkedInAt)}`, 14, y);
      if (booking.startLatitude && booking.startLongitude) {
        pdf.setFontSize(8);
        pdf.text(
          `GPS: ${Number(booking.startLatitude).toFixed(4)}, ${Number(booking.startLongitude).toFixed(4)}`,
          30,
          y + 4
        );
        y += 8;
      } else {
        y += 6;
      }

      pdf.setFontSize(11);
      pdf.text(`End: ${formatTime(booking.checkedOutAt)}`, 14, y);
      if (booking.endLatitude && booking.endLongitude) {
        pdf.setFontSize(8);
        pdf.text(
          `GPS: ${Number(booking.endLatitude).toFixed(4)}, ${Number(booking.endLongitude).toFixed(4)}`,
          30,
          y + 4
        );
        y += 8;
      } else {
        y += 6;
      }

      y += 4;
      pdf.setFontSize(14);
      pdf.text(`Duration: ${durationStr}`, 14, y);
      y += 8;

      pdf.setFontSize(10);
      pdf.text(
        `Location: ${locationConfirmed ? "Confirmed" : "Mismatch"}`,
        14,
        y
      );
      y += 7;

      if (booking.babysitterName) {
        pdf.text(`Babysitter: ${booking.babysitterName}`, 14, y);
      }

      pdf.save(`session-summary-${booking.id}.pdf`);
    } catch (error) {
      console.error("Failed to export PDF:", error);
      toast.error("Failed to generate PDF. Please try again.");
    }
  };

  return (
    <div className="space-y-2">
      <Card className="bg-card">
        <CardHeader className="pb-2">
          <CardTitle className="text-base flex items-center justify-between">
            Session Summary
            {locationConfirmed ? (
              <Badge
                variant="outline"
                className="bg-emerald-50 text-emerald-700 border-emerald-200 gap-1"
              >
                <CheckCircle2Icon className="size-3" /> Location Confirmed
              </Badge>
            ) : (
              <Badge
                variant="outline"
                className="bg-amber-50 text-amber-700 border-amber-200 gap-1"
              >
                <XCircleIcon className="size-3" /> Location Mismatch
              </Badge>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <span className="text-muted-foreground flex items-center gap-1">
                <ClockIcon className="size-3" /> Start
              </span>
              <span className="font-medium">
                {formatTime(booking.checkedInAt)}
              </span>
              {booking.startLatitude && booking.startLongitude && (
                <span className="block text-xs text-muted-foreground">
                  <MapPinIcon className="size-3 inline mr-1" />
                  {Number(booking.startLatitude).toFixed(4)},{" "}
                  {Number(booking.startLongitude).toFixed(4)}
                </span>
              )}
            </div>
            <div className="space-y-1">
              <span className="text-muted-foreground flex items-center gap-1">
                <ClockIcon className="size-3" /> End
              </span>
              <span className="font-medium">
                {formatTime(booking.checkedOutAt)}
              </span>
              {booking.endLatitude && booking.endLongitude && (
                <span className="block text-xs text-muted-foreground">
                  <MapPinIcon className="size-3 inline mr-1" />
                  {Number(booking.endLatitude).toFixed(4)},{" "}
                  {Number(booking.endLongitude).toFixed(4)}
                </span>
              )}
            </div>
          </div>

          <div className="flex justify-between items-center pt-1 border-t">
            <span className="text-muted-foreground">Duration</span>
            <span className="font-bold text-lg font-mono">{durationStr}</span>
          </div>

          <div className="flex justify-between items-center text-xs text-muted-foreground pt-1 border-t">
            <span>Date: {booking.sessionDate ?? "--"}</span>
            <span>
              Scheduled: {booking.startTime ?? "--:--"} –{" "}
              {booking.endTime ?? "--:--"}
            </span>
          </div>

          {booking.babysitterName && (
            <div className="text-xs text-muted-foreground">
              Babysitter: {booking.babysitterName}
            </div>
          )}
        </CardContent>
      </Card>

      {showExport && (
        <Button
          variant="outline"
          size="sm"
          className="w-full gap-2"
          onClick={handleExportPDF}
        >
          <DownloadIcon className="size-4" />
          Download PDF
        </Button>
      )}
    </div>
  );
}

import AdminLayout from "@/components/AdminLayout";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  AlertTriangle,
  ArrowLeft,
  Banknote,
  Calendar,
  Clock,
  DollarSign,
  MapPin,
  Shield,
  User,
  CheckCircle,
  XCircle,
} from "lucide-react";
import { useRoute, useLocation } from "wouter";
import { toast } from "sonner";
import SEOHead from "@/components/SEOHead";

const STATUS_BADGE: Record<string, { label: string; color: string }> = {
  pending: { label: "Pending", color: "bg-amber-100 text-amber-800" },
  confirmed: { label: "Confirmed", color: "bg-emerald-100 text-emerald-800" },
  completed: { label: "Completed", color: "bg-blue-100 text-blue-800" },
  cancelled: { label: "Cancelled", color: "bg-red-100 text-red-800" },
  disputed: { label: "Disputed", color: "bg-purple-100 text-purple-800" },
  refunded: { label: "Refunded", color: "bg-orange-100 text-orange-800" },
};

function DetailRow({
  label,
  value,
}: {
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between py-2 border-b border-border/50 last:border-0">
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className="text-sm font-medium text-right">{value}</span>
    </div>
  );
}

function InfoCard({
  icon,
  title,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-medium flex items-center gap-2">
          {icon}
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-0">{children}</CardContent>
    </Card>
  );
}

export default function AdminDisputeDetail() {
  const [, params] = useRoute("/admin/disputes/:bookingId");
  const [, navigate] = useLocation();
  const bookingId = Number(params?.bookingId);

  const { data, isLoading, refetch } = trpc.admin.getDisputeDetail.useQuery(
    { bookingId },
    { enabled: !isNaN(bookingId) }
  );

  const resolveMutation = trpc.admin.resolveDispute.useMutation({
    onSuccess: res => {
      toast.success(
        res.resolution === "refund"
          ? "Dispute resolved — refund processed"
          : "Payout released successfully"
      );
      refetch();
    },
    onError: err => {
      toast.error(err.message);
    },
  });

  if (isNaN(bookingId)) {
    return (
      <AdminLayout>
        <SEOHead noindex />
        <div className="container py-8 text-center">
          <p className="text-muted-foreground">Invalid booking ID</p>
          <Button
            variant="outline"
            className="mt-4"
            onClick={() => navigate("/admin")}
          >
            Back to Dashboard
          </Button>
        </div>
      </AdminLayout>
    );
  }

  const hasResolved = data?.booking?.resolvedAt;

  return (
    <AdminLayout>
      <SEOHead noindex />
      <div className="container py-6 max-w-4xl">
        <button
          onClick={() => navigate("/admin")}
          className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-4 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Dashboard
        </button>

        {isLoading ? (
          <div className="space-y-4">
            {[1, 2, 3].map(i => (
              <div key={i} className="h-32 bg-muted rounded-xl animate-pulse" />
            ))}
          </div>
        ) : !data ? (
          <div className="text-center py-12">
            <p className="text-muted-foreground">Dispute not found</p>
          </div>
        ) : (
          <>
            {/* Header */}
            <div className="flex items-start justify-between mb-6">
              <div>
                <h1 className="text-2xl font-bold flex items-center gap-2">
                  <AlertTriangle className="w-6 h-6 text-purple-600" />
                  Dispute #{data.booking.id}
                </h1>
                <p className="text-sm text-muted-foreground mt-1">
                  Filed on{" "}
                  {new Date(data.booking.createdAt).toLocaleDateString()}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {STATUS_BADGE[data.booking.status] && (
                  <Badge className={STATUS_BADGE[data.booking.status].color}>
                    {STATUS_BADGE[data.booking.status].label}
                  </Badge>
                )}
                {data.booking.resolution && (
                  <Badge variant="outline" className="capitalize">
                    {data.booking.resolution === "refunded"
                      ? data.paymentCaptured
                        ? "Refunded"
                        : "Cancelled (Auth Released)"
                      : "Payout Released"}
                  </Badge>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-6">
              {/* Parent Info */}
              <InfoCard
                icon={<User className="w-4 h-4 text-blue-500" />}
                title="Parent"
              >
                <DetailRow
                  label="Name"
                  value={data.parent?.name ?? "Unknown"}
                />
                <DetailRow
                  label="Email"
                  value={data.parent?.email ?? "Unknown"}
                />
                <DetailRow label="ID" value={`#${data.booking.parentId}`} />
                <DetailRow
                  label="City"
                  value={data.parent?.city || data.parent?.county || "Not set"}
                />
                <DetailRow
                  label="Country"
                  value={data.parent?.country || "Not set"}
                />
                <DetailRow
                  label="Home GPS"
                  value={
                    data.parent?.locationLat ? (
                      <span className="text-xs font-mono">
                        {Number(data.parent.locationLat).toFixed(4)},{" "}
                        {Number(data.parent.locationLng).toFixed(4)}
                      </span>
                    ) : (
                      "Not set"
                    )
                  }
                />
              </InfoCard>

              {/* Babysitter Info */}
              <InfoCard
                icon={<Shield className="w-4 h-4 text-emerald-500" />}
                title="Babysitter"
              >
                <DetailRow
                  label="Name"
                  value={data.babysitter?.name ?? "Unknown"}
                />
                <DetailRow
                  label="Email"
                  value={data.babysitter?.email ?? "Unknown"}
                />
                <DetailRow label="ID" value={`#${data.booking.babysitterId}`} />
                <DetailRow
                  label="City"
                  value={
                    data.babysitter?.city ||
                    data.babysitter?.county ||
                    data.profile?.city ||
                    "Not set"
                  }
                />
                <DetailRow
                  label="Country"
                  value={data.babysitter?.country || "Not set"}
                />
                <DetailRow
                  label="Home GPS"
                  value={
                    data.babysitter?.locationLat ? (
                      <span className="text-xs font-mono">
                        {Number(data.babysitter.locationLat).toFixed(4)},{" "}
                        {Number(data.babysitter.locationLng).toFixed(4)}
                      </span>
                    ) : (
                      "Not set"
                    )
                  }
                />
              </InfoCard>
            </div>

            {/* Dispute Reason */}
            <Card className="mb-6 border-purple-200">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-medium flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-purple-600" />
                  Dispute Reason
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm">
                  {data.booking.cancellationReason || "No reason provided"}
                </p>
              </CardContent>
            </Card>

            {/* Booking Details */}
            <Card className="mb-6">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-medium flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-gray-500" />
                  Booking Details
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-0">
                <DetailRow
                  label="Session Date"
                  value={new Date(
                    data.booking.sessionDate
                  ).toLocaleDateString()}
                />
                <DetailRow
                  label="Type"
                  value={data.booking.bookingType ?? "hourly"}
                />
                {data.booking.startTime && (
                  <DetailRow
                    label="Time"
                    value={`${data.booking.startTime} – ${data.booking.endTime ?? ""}`}
                  />
                )}
                <DetailRow
                  label="Total Amount"
                  value={`$${Number(data.booking.totalAmount ?? 0).toFixed(2)}`}
                />
                <DetailRow
                  label="Babysitter Payout"
                  value={`$${Number(data.booking.babysitterPayout ?? 0).toFixed(2)}`}
                />
                <DetailRow
                  label="Stripe PaymentIntent"
                  value={
                    data.booking.stripePaymentIntentId ? (
                      <span className="text-xs font-mono truncate max-w-[200px] inline-block align-bottom">
                        {data.booking.stripePaymentIntentId}
                      </span>
                    ) : (
                      "N/A"
                    )
                  }
                />
                <DetailRow
                  label="Payment Captured"
                  value={
                    data.paymentCaptured ? (
                      <span className="text-emerald-600 flex items-center gap-1">
                        <CheckCircle className="w-3.5 h-3.5" /> Yes
                      </span>
                    ) : (
                      <span className="text-amber-600 flex items-center gap-1">
                        <XCircle className="w-3.5 h-3.5" /> No
                      </span>
                    )
                  }
                />
              </CardContent>
            </Card>

            {/* Session Evidence */}
            <Card className="mb-6">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-medium flex items-center gap-2">
                  <Clock className="w-4 h-4 text-gray-500" />
                  Session Evidence
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-0">
                <DetailRow
                  label="Checked In"
                  value={
                    data.booking.checkedInAt
                      ? new Date(
                          data.booking.checkedInAt + "Z"
                        ).toLocaleString()
                      : "Not checked in"
                  }
                />
                <DetailRow
                  label="Checked Out"
                  value={
                    data.booking.checkedOutAt
                      ? new Date(
                          data.booking.checkedOutAt + "Z"
                        ).toLocaleString()
                      : "Not checked out"
                  }
                />
                <DetailRow
                  label="Duration"
                  value={
                    data.booking.durationMinutes
                      ? `${data.booking.durationMinutes} min`
                      : "N/A"
                  }
                />
                <DetailRow
                  label="Location Confirmed"
                  value={
                    <div className="flex flex-col items-end gap-0.5">
                      {data.booking.locationConfirmed ? (
                        <span className="text-emerald-600">Yes</span>
                      ) : (
                        <>
                          <span className="text-amber-600 font-medium">
                            No — session GPS doesn't match parent's home address
                          </span>
                          <span className="text-xs text-muted-foreground">
                            Parent home: {data.parent?.city || "Not set"}
                            {data.parent?.locationLat
                              ? ` (${Number(data.parent.locationLat).toFixed(2)}, ${Number(data.parent.locationLng).toFixed(2)})`
                              : ""}
                            &nbsp;vs session:{" "}
                            {data.booking.startLatitude
                              ? `(${Number(data.booking.startLatitude).toFixed(2)}, ${Number(data.booking.startLongitude).toFixed(2)})`
                              : "N/A"}
                          </span>
                        </>
                      )}
                    </div>
                  }
                />
                {data.booking.startLatitude && (
                  <DetailRow
                    label="Check-in Location"
                    value={
                      <div className="text-right">
                        <span className="text-xs font-mono block">
                          {Number(data.booking.startLatitude).toFixed(6)},{" "}
                          {Number(data.booking.startLongitude).toFixed(6)}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          GPS at session start • captured via babysitter's phone
                        </span>
                      </div>
                    }
                  />
                )}
                {data.booking.endLatitude && (
                  <DetailRow
                    label="Check-out Location"
                    value={
                      <div className="text-right">
                        <span className="text-xs font-mono block">
                          {Number(data.booking.endLatitude).toFixed(6)},{" "}
                          {Number(data.booking.endLongitude).toFixed(6)}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          GPS at session end • captured via babysitter's phone
                        </span>
                      </div>
                    }
                  />
                )}
                <DetailRow
                  label="Failed PIN Attempts"
                  value={String(data.booking.failedPinAttempts ?? 0)}
                />
                {data.booking.lockedUntil && (
                  <DetailRow
                    label="PIN Locked Until"
                    value={new Date(
                      data.booking.lockedUntil + "Z"
                    ).toLocaleString()}
                  />
                )}
                <DetailRow
                  label="Session Status"
                  value={data.booking.sessionStatus ?? "N/A"}
                />
              </CardContent>
            </Card>

            {/* Session Events Timeline */}
            {data.sessionEvents && data.sessionEvents.length > 0 && (
              <Card className="mb-6">
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm font-medium flex items-center gap-2">
                    <Clock className="w-4 h-4 text-gray-500" />
                    Session Event Log
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2">
                    {data.sessionEvents.map((event: any, i: number) => (
                      <div
                        key={event.id ?? i}
                        className="flex items-start gap-3 text-sm py-1.5 border-b border-border/30 last:border-0"
                      >
                        <div className="w-2 h-2 mt-1.5 rounded-full bg-primary flex-shrink-0" />
                        <div className="flex-1">
                          <span className="font-medium capitalize">
                            {event.eventType.replace("_", " ")}
                          </span>
                          <span className="text-muted-foreground ml-2">
                            {new Date(event.timestamp + "Z").toLocaleString()}
                          </span>
                        </div>
                        {event.latitude && (
                          <span className="text-xs text-muted-foreground font-mono">
                            {Number(event.latitude).toFixed(4)},{" "}
                            {Number(event.longitude).toFixed(4)}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Resolution Actions */}
            {!hasResolved ? (
              <Card className="mb-6 border-purple-200 bg-purple-50/30">
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm font-medium flex items-center gap-2 text-purple-800">
                    <Shield className="w-4 h-4 text-purple-600" />
                    Resolve Dispute
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-muted-foreground mb-4">
                    Review the evidence above and choose how to resolve this
                    dispute.
                  </p>
                  <div className="flex flex-col sm:flex-row gap-3">
                    <Button
                      variant="destructive"
                      className="gap-2"
                      onClick={() => {
                        resolveMutation.mutate({
                          bookingId,
                          resolution: "refund",
                        });
                      }}
                      disabled={resolveMutation.isPending}
                    >
                      <Banknote className="w-4 h-4" />
                      Refund Parent
                    </Button>
                    <Button
                      variant="default"
                      className="gap-2 bg-emerald-600 hover:bg-emerald-700"
                      onClick={() => {
                        resolveMutation.mutate({
                          bookingId,
                          resolution: "release_payout",
                        });
                      }}
                      disabled={resolveMutation.isPending}
                    >
                      <DollarSign className="w-4 h-4" />
                      Release Payout to Babysitter
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ) : (
              <Card className="mb-6 border-green-200 bg-green-50/30">
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm font-medium flex items-center gap-2 text-green-800">
                    <CheckCircle className="w-4 h-4 text-green-600" />
                    Dispute Resolved
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-1">
                    <DetailRow
                      label="Resolution"
                      value={
                        <Badge variant="outline" className="capitalize">
                          {data.booking.resolution === "refunded"
                            ? data.paymentCaptured
                              ? "Refunded to Parent"
                              : "Cancelled — No Charge"
                            : "Payout Released to Babysitter"}
                        </Badge>
                      }
                    />
                    <DetailRow
                      label="Resolved At"
                      value={new Date(
                        data.booking.resolvedAt + "Z"
                      ).toLocaleString()}
                    />
                    <DetailRow
                      label="Resolved By"
                      value={`Admin #${data.booking.resolvedById}`}
                    />
                  </div>
                </CardContent>
              </Card>
            )}
          </>
        )}
      </div>
    </AdminLayout>
  );
}

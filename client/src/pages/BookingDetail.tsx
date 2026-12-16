import { useState, useEffect, useRef } from "react";
import { useParams, useLocation } from "wouter";
import DashboardLayout from "@/components/DashboardLayout";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { toast } from "sonner";
import {
  Calendar,
  CheckCircle,
  Clock,
  DollarSign,
  MessageCircle,
  Star,
  X,
  AlertTriangle,
  ShieldCheck,
  MapPin,
  Navigation,
  PlayCircleIcon,
  StopCircleIcon,
  AlertTriangleIcon,
} from "lucide-react";
import { loadStripe } from "@stripe/stripe-js";
import {
  Elements,
  PaymentElement,
  useStripe,
  useElements,
} from "@stripe/react-stripe-js";
import MapView from "@/components/Map";
import type { LocationCoordinates } from "@/lib/geoapify-maps";
import { calculateDistanceKm } from "@/lib/geoapify-maps";
import { formatPrice } from "@/lib/utils";
import { detectUserCurrency } from "@/lib/currency";
import { STATUS_CONFIG } from "@/lib/bookingStatus";
import { SessionSummary } from "@/components/SessionSummary";
import MPesaPaymentGuide from "@/components/MPesaPaymentGuide";
import {
  getSocket,
  joinBookingRoom,
  onSitterEnRoute,
  offSitterEnRoute,
  onSitterArrived,
  offSitterArrived,
  emitSitterLocation,
  onSitterLocationUpdate,
  offSitterLocationUpdate,
} from "@/lib/socket";
import SEOHead from "@/components/SEOHead";

const stripePromise = loadStripe(import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY);

// Payment form component
function PaymentForm({
  booking,
  onSuccess,
  viewerCurrency,
  clientSecret,
}: {
  booking: any;
  onSuccess: () => void;
  viewerCurrency: string;
  clientSecret: string;
}) {
  const stripe = useStripe();
  const elements = useElements();
  const [paying, setPaying] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [agreedToPolicy, setAgreedToPolicy] = useState(false);

  const agreeCancellationPolicy =
    trpc.bookings.agreeCancellationPolicy.useMutation();

  const handlePay = async () => {
    if (!stripe || !elements) return;
    setPaying(true);
    setErrorMessage(null);

    try {
      // 1. Confirm payment with Stripe using the Payment Element
      const { error, paymentIntent } = await stripe.confirmPayment({
        elements,
        confirmParams: {
          return_url: `${window.location.origin}/bookings/${booking.id}`,
        },
        redirect: "if_required",
      });

      if (error) {
        setErrorMessage(error.message ?? "Payment failed");
        toast.error(error.message ?? "Payment failed");
        setPaying(false);
        return;
      }

      if (
        paymentIntent &&
        (paymentIntent.status === "requires_capture" ||
          paymentIntent.status === "succeeded")
      ) {
        // Record cancellation policy agreement
        try {
          await agreeCancellationPolicy.mutateAsync({ bookingId: booking.id });
        } catch {
          // Agreement already recorded or network error — continue
        }
        // Escrow held — waiting for babysitter to confirm then session to complete
        toast.success("Payment authorized! Waiting for babysitter to confirm.");
        onSuccess();
      }
    } catch (err: any) {
      setErrorMessage(err.message ?? "Something went wrong");
      toast.error(err.message ?? "Something went wrong");
    } finally {
      setPaying(false);
    }
  };

  const isHourly = (booking.bookingType ?? "hourly") === "hourly";
  const baseGross = Number(booking.grossAmount ?? 0);
  const storedFee = Number(booking.platformFee ?? 0);
  const expectedFee = baseGross * 0.15;
  const emergencySurcharge =
    storedFee > expectedFee + 0.01 ? storedFee - expectedFee : 0;

  return (
    <div className="space-y-4">
      {/* Cost breakdown */}
      <div className="bg-muted rounded-lg p-4 space-y-2 text-sm">
        {isHourly ? (
          <div className="flex justify-between">
            <span className="text-muted-foreground">
              {formatPrice(
                Number(booking.babysitterProfile?.hourlyRate ?? 0),
                viewerCurrency,
                true
              )}
              /hr × {booking.totalHours}hrs
            </span>
            <span>{formatPrice(baseGross, viewerCurrency, true)}</span>
          </div>
        ) : booking.bookingType === "daily" ? (
          <div className="flex justify-between">
            <span className="text-muted-foreground">Daily rate (full day)</span>
            <span>{formatPrice(baseGross, viewerCurrency, true)}</span>
          </div>
        ) : (
          <div className="flex justify-between">
            <span className="text-muted-foreground">
              Monthly rate ({booking.numberOfDays ?? 30} days)
            </span>
            <span>{formatPrice(baseGross, viewerCurrency, true)}</span>
          </div>
        )}
        {emergencySurcharge > 0 && (
          <div className="flex justify-between">
            <span className="text-muted-foreground">
              Emergency surcharge (25%)
            </span>
            <span>{formatPrice(emergencySurcharge, viewerCurrency, true)}</span>
          </div>
        )}
        <div className="flex justify-between">
          <span className="text-muted-foreground">Service fee (15%)</span>
          <span>{formatPrice(expectedFee, viewerCurrency, true)}</span>
        </div>
        <div className="flex justify-between font-semibold border-t pt-2">
          <span>Total</span>
          <span>
            {formatPrice(booking.totalAmount ?? 0, viewerCurrency, true)}
          </span>
        </div>
        <p className="text-xs text-muted-foreground pt-1">
          {isHourly
            ? "Your card is authorized now but only charged after the session is complete."
            : "Payment will be charged immediately to confirm your booking."}
        </p>
      </div>

      {/* Stripe Payment Element */}
      <div className="border rounded-lg p-3 sm:p-4 bg-white min-h-[250px]">
        <PaymentElement options={{ layout: "tabs" }} />
      </div>

      {errorMessage && (
        <div className="text-sm text-red-600 bg-red-50 p-2 rounded border border-red-100 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4" />
          {errorMessage}
        </div>
      )}

      <label className="flex items-start gap-2 text-xs text-muted-foreground cursor-pointer">
        <input
          type="checkbox"
          checked={agreedToPolicy}
          onChange={e => setAgreedToPolicy(e.target.checked)}
          className="mt-0.5"
        />
        <span>
          I understand that cancelling within 24 hours of the session will incur
          a cancellation fee of 10% of the total booking amount.
        </span>
      </label>

      <Button
        onClick={handlePay}
        disabled={paying || !stripe || !agreedToPolicy}
        className="w-full"
        size="lg"
      >
        {paying
          ? "Processing..."
          : isHourly
            ? `Authorize ${formatPrice(booking.totalAmount ?? 0, viewerCurrency, true)}`
            : `Pay ${formatPrice(booking.totalAmount ?? 0, viewerCurrency, true)}`}
      </Button>

      <p className="text-xs text-center text-muted-foreground flex items-center justify-center gap-1">
        <ShieldCheck className="w-3 h-3" /> Secured by Stripe.
      </p>
    </div>
  );
}

function ReviewModal({
  bookingId,
  onClose,
}: {
  bookingId: number;
  onClose: () => void;
}) {
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const utils = trpc.useUtils();
  const submitReview = trpc.reviews.submit.useMutation({
    onSuccess: () => {
      toast.success("Review submitted!");
      utils.bookings.getById.invalidate({ id: bookingId });
      onClose();
    },
    onError: err => toast.error(err.message),
  });
  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Leave a Review</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div>
            <Label className="mb-2 block">Rating</Label>
            <div className="flex gap-1">
              {[1, 2, 3, 4, 5].map(s => (
                <button key={s} onClick={() => setRating(s)} className="p-1">
                  <Star
                    className={`w-7 h-7 ${s <= rating ? "text-amber-400 fill-amber-400" : "text-gray-300"}`}
                  />
                </button>
              ))}
            </div>
          </div>
          <div>
            <Label className="mb-1 block">Comment (optional)</Label>
            <Textarea
              placeholder="Share your experience..."
              value={comment}
              onChange={e => setComment(e.target.value)}
              rows={3}
              className="resize-none"
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={() => submitReview.mutate({ bookingId, rating, comment })}
            disabled={submitReview.isPending}
          >
            {submitReview.isPending ? "Submitting..." : "Submit Review"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DisputeModal({
  bookingId,
  onClose,
}: {
  bookingId: number;
  onClose: () => void;
}) {
  const [reason, setReason] = useState("");
  const utils = trpc.useUtils();
  const submitDispute = trpc.bookings.dispute.useMutation({
    onSuccess: () => {
      toast.success("Dispute filed. Our team will review this booking.");
      utils.bookings.getById.invalidate({ id: bookingId });
      onClose();
    },
    onError: err => toast.error(err.message),
  });
  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Dispute this Booking</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Please describe the issue you encountered. This will pause the
            payout process while our safety team reviews the case.
          </p>
          <div>
            <Label className="mb-1 block">Reason for Dispute</Label>
            <Textarea
              placeholder="e.g. Babysitter arrived late, left early, or did not follow instructions..."
              value={reason}
              onChange={e => setReason(e.target.value)}
              rows={4}
              className="resize-none"
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            onClick={() => submitDispute.mutate({ id: bookingId, reason })}
            disabled={submitDispute.isPending || !reason.trim()}
          >
            {submitDispute.isPending ? "Filing Dispute..." : "Submit Dispute"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function BookingDetail() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const [, navigate] = useLocation();
  const [showReview, setShowReview] = useState(false);
  const [showDispute, setShowDispute] = useState(false);
  const [directionsInstance, setDirectionsInstance] = useState<{
    setWaypoints: (waypoints: [number, number][]) => void;
  } | null>(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [clientSecret, setClientSecret] = useState<string | null>(null);
  const [sitterEnRoute, setSitterEnRoute] = useState(false);
  const [sitterArrived, setSitterArrived] = useState(false);
  const [estimatedMinutes, setEstimatedMinutes] = useState<
    number | undefined
  >();
  const [liveSitterPos, setLiveSitterPos] = useState<{
    lat: number;
    lng: number;
  } | null>(null);
  const [lastLocationUpdate, setLastLocationUpdate] = useState<number | null>(
    null
  );
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);

  // Detect viewer's currency based on their location
  const [viewerCurrency, setViewerCurrency] = useState("USD");
  useEffect(() => {
    detectUserCurrency()
      .then(setViewerCurrency)
      .catch(() => setViewerCurrency("USD"));
  }, []);

  const bookingId = parseInt(id ?? "0");
  const { data, isLoading } = trpc.bookings.getById.useQuery(
    { id: bookingId },
    { enabled: bookingId > 0 }
  );
  const { data: sessionEvents } = trpc.bookings.getSessionEvents.useQuery(
    { bookingId },
    { enabled: bookingId > 0 && data?.sessionStatus === "completed" }
  );
  const utils = trpc.useUtils();

  const createIntent = trpc.payments.createPaymentIntent.useMutation();

  const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);

  // Check if the session is currently in the past
  const [sessionEnded, setSessionEnded] = useState(false);
  useEffect(() => {
    if (data) {
      const bookingType = data.bookingType ?? "hourly";
      let end: Date;
      if (bookingType === "hourly" && data.endTime) {
        const [hours, minutes] = data.endTime.split(":").map(Number);
        end = new Date(data.sessionDate);
        end.setHours(hours, minutes, 0, 0);
      } else if (bookingType === "daily") {
        end = new Date(data.sessionDate);
        end.setHours(23, 59, 0, 0);
      } else {
        end = new Date(data.endDate || data.sessionDate);
        end.setHours(23, 59, 0, 0);
      }
      setSessionEnded(new Date() > end);
    }
  }, [data]);

  // Fetch client secret if payment is needed (all booking types)
  useEffect(() => {
    if (
      data &&
      !data.paymentAuthorized &&
      ["pending", "confirmed"].includes(data.status ?? "") &&
      user?.id === data.parentId
    ) {
      if (!clientSecret && !createIntent.isPending) {
        const idempotencyKey = `pi_booking_${data.id}_${user.id}_${Date.now()}`;
        createIntent
          .mutateAsync({
            bookingId: data.id,
            amount: Number(data.totalAmount),
            idempotencyKey,
          })
          .then(res => {
            if (res.clientSecret) setClientSecret(res.clientSecret);
          })
          .catch(err => {
            console.error("[Stripe] Failed to create intent:", err);
          });
      }
    }
  }, [data, user?.id, clientSecret]);

  // Join booking room and listen for en-route / location events
  useEffect(() => {
    if (!data || !user) return;
    joinBookingRoom(bookingId);

    // Initial state from booking data
    if (data.arrivedAt) {
      setSitterEnRoute(true);
      setSitterArrived(true);
      if (data.estimatedMinutes) setEstimatedMinutes(data.estimatedMinutes);
    } else if (data.enRouteAt) {
      setSitterEnRoute(true);
      if (data.estimatedMinutes) setEstimatedMinutes(data.estimatedMinutes);
    }

    const handleEnRoute = (ev: {
      bookingId: number;
      enRouteAt: string;
      estimatedMinutes?: number;
    }) => {
      if (ev.bookingId === bookingId) {
        setSitterEnRoute(true);
        setEstimatedMinutes(ev.estimatedMinutes);
      }
    };

    const handleLocation = (ev: {
      bookingId: number;
      latitude: number;
      longitude: number;
    }) => {
      if (ev.bookingId === bookingId) {
        setLiveSitterPos({ lat: ev.latitude, lng: ev.longitude });
        setLastLocationUpdate(Date.now());
      }
    };

    const handleArrived = (ev: { bookingId: number; arrivedAt: string }) => {
      if (ev.bookingId === bookingId) {
        setSitterArrived(true);
      }
    };

    onSitterEnRoute(handleEnRoute);
    onSitterArrived(handleArrived);
    onSitterLocationUpdate(handleLocation);

    return () => {
      offSitterEnRoute();
      offSitterArrived();
      offSitterLocationUpdate();
    };
  }, [data?.id, user?.id]);

  // GPS tracking when en route or in active session (babysitter only).
  // Uses watchPosition for better battery life and accuracy vs polling.
  // Points are emitted via socket for real-time tracking and buffered for DB persistence.
  const _isBabysitter = user?.id != null && user.id === data?.babysitterId;
  const gpsBufferRef = useRef<
    {
      latitude: number;
      longitude: number;
      heading?: number;
      accuracy?: number;
    }[]
  >([]);
  const recordLocation = trpc.bookings.recordLocation.useMutation();
  useEffect(() => {
    if (!_isBabysitter) return;
    if (!sitterEnRoute && data?.sessionStatus !== "active") return;
    if (data?.sessionStatus === "completed") return;

    const watchId = navigator.geolocation.watchPosition(
      pos => {
        const p = {
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          heading: pos.coords.heading ?? undefined,
          accuracy: pos.coords.accuracy ?? undefined,
        };
        // Emit via socket for real-time parent tracking
        emitSitterLocation(bookingId, p.latitude, p.longitude, p.heading);
        // Buffer for DB persistence (flushed every 30s)
        gpsBufferRef.current.push(p);
      },
      () => {
        /* GPS unavailable — skip */
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 5000 }
    );

    // Flush buffer to DB every 30s
    const flushInterval = setInterval(() => {
      const batch = gpsBufferRef.current.splice(0);
      if (batch.length > 0) {
        recordLocation.mutate({ bookingId, points: batch });
      }
    }, 30000);

    return () => {
      navigator.geolocation.clearWatch(watchId);
      clearInterval(flushInterval);
      // Flush remaining buffer on unmount
      const remaining = gpsBufferRef.current.splice(0);
      if (remaining.length > 0) {
        recordLocation.mutate({ bookingId, points: remaining });
      }
    };
  }, [_isBabysitter, sitterEnRoute, data?.sessionStatus]);

  // Staleness checker — forces re-render so "Last seen Xs ago" updates
  useEffect(() => {
    if (!lastLocationUpdate) return;
    const interval = setInterval(() => {
      if (lastLocationUpdate && Date.now() - lastLocationUpdate > 30000) {
        setLastLocationUpdate(prev => prev);
      }
    }, 5000);
    return () => clearInterval(interval);
  }, [lastLocationUpdate]);

  const invalidateBookings = () => {
    utils.bookings.list.invalidate();
    utils.bookings.getById.invalidate({ id: bookingId });
  };

  const acceptBooking = trpc.bookings.accept.useMutation({
    onSuccess: () => {
      toast.success("Booking accepted!");
      invalidateBookings();
    },
    onError: (err: any) =>
      toast.error(err.message || "Failed to accept booking"),
  });
  const declineBooking = trpc.bookings.decline.useMutation({
    onSuccess: () => {
      toast.success("Booking declined");
      invalidateBookings();
    },
    onError: (err: any) =>
      toast.error(err.message || "Failed to decline booking"),
  });
  const cancelBooking = trpc.bookings.cancel.useMutation({
    onSuccess: () => {
      toast.success("Booking cancelled");
      invalidateBookings();
    },
    onError: (err: any) =>
      toast.error(err.message || "Failed to cancel booking"),
  });
  const completeBooking = trpc.bookings.complete.useMutation({
    onSuccess: () => {
      toast.success("Session marked as complete!");
      invalidateBookings();
    },
    onError: (err: any) =>
      toast.error(err.message || "Failed to complete session"),
  });
  const markEnRoute = trpc.bookings.markEnRoute.useMutation({
    onSuccess: res => {
      toast.success("Marked as on my way!");
      setSitterEnRoute(true);
      setEstimatedMinutes(res.estimatedMinutes);
      invalidateBookings();
    },
    onError: (err: any) =>
      toast.error(err.message || "Failed to mark en route"),
  });
  const markArrived = trpc.bookings.markArrived.useMutation({
    onSuccess: () => {
      toast.success("You've arrived! Start the session now.");
      navigate("/dashboard?startSession=" + bookingId);
    },
    onError: (err: any) => toast.error(err.message || "Failed to mark arrived"),
  });
  if (isLoading)
    return (
      <DashboardLayout>
        <div className="container py-12 max-w-2xl mx-auto space-y-4">
          <div className="h-32 bg-muted rounded-xl animate-pulse" />
          <div className="h-48 bg-muted rounded-xl animate-pulse" />
        </div>
      </DashboardLayout>
    );

  if (!data)
    return (
      <DashboardLayout>
        <div className="container py-20 text-center">
          <h2 className="text-xl font-semibold mb-4">Booking not found</h2>
          <Button onClick={() => navigate("/bookings")}>
            Back to Bookings
          </Button>
        </div>
      </DashboardLayout>
    );

  const isParent = user?.id === data.parentId;
  const isBabysitter = user?.id === data.babysitterId;
  const otherUser = isParent ? data.babysitter : data.parent;
  const cfg = STATUS_CONFIG[data.status as keyof typeof STATUS_CONFIG] ?? {
    label: "Unknown",
    color: "bg-gray-100 text-gray-800",
    icon: AlertTriangle,
  };
  const StatusIcon = cfg.icon;
  const canReview =
    data.status === "completed" &&
    ((isParent && !data.reviewedByParent) ||
      (isBabysitter && !data.reviewedByBabysitter));
  const canChat = data.status === "confirmed";

  const handleGetDirections = () => {
    if (
      data.parent?.locationLat == null ||
      data.babysitterProfile?.locationLat == null
    ) {
      toast.error("Location data missing for one or both parties.");
      return;
    }

    const dest = {
      lat: Number(data.parent.locationLat),
      lng: Number(data.parent.locationLng),
    };
    const origin = {
      lat: Number(data.babysitterProfile.locationLat),
      lng: Number(data.babysitterProfile.locationLng),
    };

    if (isMobile) {
      const url = `https://www.google.com/maps/dir/?api=1&origin=${origin.lat},${origin.lng}&destination=${dest.lat},${dest.lng}&travelmode=driving`;
      const w = window.open(url, "_blank", "noopener,noreferrer");
      if (w) w.opener = null;
      return;
    }

    if (!directionsInstance) {
      toast.error("Map is still initializing. Please wait.");
      return;
    }

    setRouteLoading(true);
    try {
      const waypoints: [number, number][] = [
        [origin.lng, origin.lat],
        [dest.lng, dest.lat],
      ];
      directionsInstance.setWaypoints(waypoints);
      toast.success("Calculating route...");
    } catch (err) {
      console.error("[Directions] Error:", err);
      toast.error("Failed to get directions.");
    } finally {
      setTimeout(() => setRouteLoading(false), 1000);
    }
  };

  const markers: Array<{
    id: string;
    position: { lat: number; lng: number };
    title?: string;
    variant?: "babysitter" | "user";
  }> = [];
  if (data.parent?.locationLat != null) {
    markers.push({
      id: "parent",
      position: {
        lat: Number(data.parent.locationLat),
        lng: Number(data.parent.locationLng),
      },
      title: `${data.parent.name}'s House`,
      variant: "user" as const,
    });
  }
  if (data.babysitterProfile?.locationLat != null) {
    markers.push({
      id: "sitter",
      position: {
        lat: Number(data.babysitterProfile.locationLat),
        lng: Number(data.babysitterProfile.locationLng),
      },
      title: "Your Starting Point",
      variant: "babysitter" as const,
    });
  }
  return (
    <DashboardLayout>
      <SEOHead noindex />
      <div className="container py-8 max-w-2xl">
        <Button
          variant="ghost"
          size="sm"
          className="mb-4 gap-2"
          onClick={() => navigate("/bookings")}
        >
          ← Back to Bookings
        </Button>

        {isParent &&
          data &&
          ["pending", "confirmed"].includes(data.status ?? "") &&
          !data.paymentAuthorized && (
            <div className="mb-6 rounded-xl border-2 border-amber-300 bg-amber-50 p-5">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-full bg-amber-100 flex items-center justify-center flex-shrink-0">
                  <AlertTriangle className="w-5 h-5 text-amber-600" />
                </div>
                <div className="flex-1">
                  <h3 className="font-semibold text-amber-900">
                    Authorize payment to start
                  </h3>
                  <p className="text-sm text-amber-700 mt-1">
                    Your babysitter can't accept until you authorize payment. No
                    money is taken until you mark the session complete.
                  </p>
                </div>
              </div>
            </div>
          )}

        <div className="space-y-4">
          {/* Status */}
          <Card>
            <CardContent className="p-5">
              <div className="flex items-center gap-3 mb-4">
                <div
                  className={`w-10 h-10 rounded-full flex items-center justify-center ${cfg.color}`}
                >
                  <StatusIcon className="w-5 h-5" />
                </div>
                <div>
                  <div className="font-semibold">{cfg.label}</div>
                  <div className="text-sm text-muted-foreground">
                    Booking #{data.id}
                  </div>
                </div>
                <Badge className={`ml-auto ${cfg.color}`}>{cfg.label}</Badge>
              </div>
              {data.status === "pending" && data.acceptDeadline && (
                <div className="bg-amber-50 rounded-lg p-3 text-sm text-amber-800 flex gap-2">
                  <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                  <span>
                    Babysitter must respond by{" "}
                    {new Date(data.acceptDeadline).toLocaleTimeString()} or
                    booking auto-declines.
                  </span>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Payment UI for Parent */}
          {["pending", "confirmed"].includes(data.status ?? "") &&
            isParent &&
            !data.paymentAuthorized && (
              <Card className="border-primary/20 shadow-sm overflow-hidden border-2 border-amber-200">
                <CardHeader className="bg-amber-50 pb-4">
                  <CardTitle className="text-lg flex items-center gap-2">
                    <DollarSign className="w-5 h-5 text-amber-600" />
                    Authorize Payment
                  </CardTitle>
                </CardHeader>
                <CardContent className="pt-6">
                  <div className="mb-4 bg-amber-100/50 rounded-lg p-3 text-sm text-amber-800 flex gap-2 border border-amber-200">
                    <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                    <span>
                      Payment must be authorized before the session begins. No
                      funds are taken until you mark it complete.
                    </span>
                  </div>

                  {viewerCurrency === "KES" && <MPesaPaymentGuide />}

                  {clientSecret ? (
                    <Elements
                      stripe={stripePromise}
                      options={{
                        clientSecret,
                        appearance: {
                          theme: "stripe",
                          variables: {
                            colorPrimary: "#3b82f6",
                          },
                        },
                      }}
                    >
                      <PaymentForm
                        booking={data}
                        onSuccess={() =>
                          utils.bookings.getById.invalidate({ id: bookingId })
                        }
                        viewerCurrency={viewerCurrency}
                        clientSecret={clientSecret}
                      />
                    </Elements>
                  ) : (
                    <div className="flex flex-col items-center justify-center py-10 space-y-4">
                      <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                      <p className="text-sm text-muted-foreground">
                        Initializing secure payment...
                      </p>
                    </div>
                  )}
                </CardContent>
              </Card>
            )}

          {data.paymentAuthorized &&
            isParent &&
            data.status !== "completed" && (
              <Card className="bg-emerald-50 border-emerald-200">
                <CardContent className="p-4 flex items-center gap-3 text-emerald-800">
                  <ShieldCheck className="w-5 h-5" />
                  <span className="text-sm font-medium">
                    Payment authorized and held in escrow.
                  </span>
                </CardContent>
              </Card>
            )}

          {/* Babysitter/Parent Info */}
          <Card>
            <CardContent className="p-5">
              <div className="flex items-center gap-4">
                <Avatar className="w-14 h-14">
                  <AvatarImage src={otherUser?.profilePhotoUrl ?? undefined} />
                  <AvatarFallback className="bg-primary/10 text-primary font-bold text-xl">
                    {otherUser?.name?.charAt(0) ?? "?"}
                  </AvatarFallback>
                </Avatar>
              <div className="flex-1">
                <div className="font-semibold text-lg">{otherUser?.name}</div>
                <div className="text-sm text-muted-foreground">
                  {isParent ? "Your Babysitter" : "Parent"}
                </div>
                {isBabysitter && data.parent?.address && (
                  <div className="flex items-center gap-1 mt-1 text-xs text-muted-foreground">
                    <MapPin className="w-3 h-3" />
                    <span>{data.parent.address}</span>
                  </div>
                )}
                {isBabysitter &&
                  data.status === "pending" &&
                  data.parent?.locationLat != null &&
                  data.babysitterProfile?.locationLat != null && (
                    <DistanceInfo
                      parentLat={Number(data.parent.locationLat)}
                      parentLng={Number(data.parent.locationLng)}
                      sitterLat={Number(data.babysitterProfile.locationLat)}
                      sitterLng={Number(data.babysitterProfile.locationLng)}
                      parentCity={data.parent.city ?? undefined}
                    />
                  )}
              </div>
                <div className="flex gap-2">
                  {canChat && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="gap-2"
                      onClick={() => navigate(`/chat/${data.id}`)}
                    >
                      <MessageCircle className="w-4 h-4" />
                      Chat
                    </Button>
                  )}
                  {isBabysitter &&
                    data.status === "confirmed" &&
                    data.parent?.locationLat && (
                      <Button
                        size="sm"
                        className="gap-2"
                        onClick={handleGetDirections}
                        disabled={routeLoading || !directionsInstance}
                      >
                        <Navigation
                          className={`w-4 h-4 ${routeLoading ? "animate-spin" : ""}`}
                        />
                        Directions
                      </Button>
                    )}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Navigation Map + En Route */}
          {isBabysitter &&
            data.status === "confirmed" &&
            data.parent?.locationLat && (
              <Card className="overflow-hidden">
                <CardHeader className="pb-3 border-b">
                  <CardTitle className="text-sm font-medium flex items-center gap-2">
                    <MapPin className="w-4 h-4" />
                    Navigation to Parent
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-0 relative">
                  <MapView
                    initialCenter={
                      data.parent?.locationLat && data.parent?.locationLng
                        ? {
                            lat: Number(data.parent.locationLat) || 0,
                            lng: Number(data.parent.locationLng) || 0,
                          }
                        : undefined
                    }
                    initialZoom={14}
                    markers={[
                      ...markers,
                      ...(liveSitterPos
                        ? [
                            {
                              id: "live-sitter",
                              position: liveSitterPos,
                              title: "Your Location",
                              variant: "babysitter" as const,
                            },
                          ]
                        : []),
                    ]}
                    showDirections={true}
                    directionProfile="driving"
                    showUserLocation={true}
                    showSatelliteToggle={true}
                    enable3D={true}
                    onDirectionsReady={directions => {
                      setDirectionsInstance(directions);
                      if (
                        data.babysitterProfile?.locationLat &&
                        data.parent?.locationLat
                      ) {
                        const waypoints: [number, number][] = [
                          [
                            Number(data.babysitterProfile.locationLng) || 0,
                            Number(data.babysitterProfile.locationLat) || 0,
                          ],
                          [
                            Number(data.parent.locationLng) || 0,
                            Number(data.parent.locationLat) || 0,
                          ],
                        ];
                        directions.setWaypoints(waypoints);
                      }
                    }}
                    externalNavDestination={
                      data.parent?.locationLat
                        ? {
                            lat: Number(data.parent.locationLat),
                            lng: Number(data.parent.locationLng),
                          }
                        : undefined
                    }
                    className="h-[250px] sm:h-[300px]"
                  />
                  {/* On My Way / En Route / Arrived overlay at the bottom */}
                  <div className="absolute bottom-3 left-3 right-3 z-10 space-y-2">
                    {sitterArrived ? (
                      <div className="bg-emerald-700 text-white rounded-lg px-4 py-2 flex items-center justify-center gap-2 shadow-lg">
                        <div className="w-2 h-2 bg-white rounded-full animate-ping" />
                        <span className="text-sm font-semibold">
                          You've arrived!
                        </span>
                      </div>
                    ) : sitterEnRoute ? (
                      <>
                        <div className="bg-emerald-600 text-white rounded-lg px-4 py-2 flex items-center justify-between shadow-lg">
                          <div className="flex items-center gap-2">
                            <div className="w-2 h-2 bg-white rounded-full animate-ping" />
                            <span className="text-sm font-semibold">
                              You're on your way!
                            </span>
                          </div>
                          {estimatedMinutes && (
                            <span className="text-xs bg-emerald-700 px-2 py-0.5 rounded-full">
                              ETA: {estimatedMinutes} min
                            </span>
                          )}
                        </div>
                        <Button
                          className="w-full shadow-lg gap-2 h-10 text-sm font-semibold"
                          variant="secondary"
                          onClick={() => markArrived.mutate({ bookingId })}
                          disabled={markArrived.isPending}
                        >
                          <Navigation className="w-4 h-4" />
                          {markArrived.isPending
                            ? "Marking..."
                            : "I've Arrived"}
                        </Button>
                      </>
                    ) : (
                      <Button
                        className="w-full shadow-lg gap-2 h-12 text-base font-bold"
                        onClick={() => {
                          navigator.geolocation.getCurrentPosition(
                            pos =>
                              markEnRoute.mutate({
                                bookingId,
                                latitude: pos.coords.latitude,
                                longitude: pos.coords.longitude,
                              }),
                            () => markEnRoute.mutate({ bookingId }),
                            { enableHighAccuracy: true, timeout: 10000 }
                          );
                        }}
                        disabled={markEnRoute.isPending}
                      >
                        <Navigation className="w-5 h-5" />
                        {markEnRoute.isPending ? "Marking..." : "On My Way!"}
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            )}

          {/* Parent En Route / Arrived Display */}
          {isParent && (sitterEnRoute || sitterArrived) && (
            <Card
              className={`overflow-hidden ${sitterArrived ? "border-emerald-600 bg-emerald-100/70" : "border-emerald-300 bg-emerald-50/60"}`}
            >
              <CardContent className="p-4">
                <div className="flex items-center gap-3 mb-2">
                  <div
                    className={`w-3 h-3 rounded-full ${sitterArrived ? "bg-emerald-600" : "bg-emerald-500"} ${!sitterArrived ? "animate-ping" : ""}`}
                  />
                  <div>
                    {sitterArrived ? (
                      <>
                        <div className="font-semibold text-emerald-900">
                          Babysitter has arrived!
                        </div>
                        <div className="text-sm text-emerald-700">
                          They're at your location and ready to start.
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="font-semibold text-emerald-800">
                          Babysitter is on their way!
                        </div>
                        {estimatedMinutes && (
                          <div className="text-sm text-emerald-600">
                            Approximately {estimatedMinutes} minutes away
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </div>
                {liveSitterPos && data.parent?.locationLat && (
                  <div className="h-40 rounded-lg overflow-hidden mt-2 relative">
                    <MapView
                      initialCenter={liveSitterPos}
                      initialZoom={13}
                      markers={[
                        {
                          id: "sitter-live",
                          position: liveSitterPos,
                          title: "Babysitter",
                          variant: "babysitter",
                        },
                        {
                          id: "parent",
                          position: {
                            lat: Number(data.parent.locationLat),
                            lng: Number(data.parent.locationLng),
                          },
                          title: "Your House",
                          variant: "user",
                        },
                      ]}
                      showDirections={true}
                      directionProfile="driving"
                      className="h-full w-full"
                    />
                    {/* Staleness indicator */}
                    {lastLocationUpdate &&
                      Date.now() - lastLocationUpdate > 30000 && (
                        <div className="absolute top-2 right-2 bg-amber-100 text-amber-800 text-xs px-2 py-1 rounded-full shadow">
                          Last seen{" "}
                          {Math.round((Date.now() - lastLocationUpdate) / 1000)}
                          s ago
                        </div>
                      )}
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* Session Details */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Session Details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-center gap-3">
                <Calendar className="w-4 h-4 text-muted-foreground" />
                <span className="text-sm">
                  {new Date(data.sessionDate).toLocaleDateString("en-US", {
                    weekday: "long",
                    year: "numeric",
                    month: "long",
                    day: "numeric",
                  })}
                  {data.endDate && data.endDate !== data.sessionDate
                    ? ` – ${new Date(data.endDate).toLocaleDateString()}`
                    : ""}
                </span>
              </div>
              {data.bookingType === "hourly" && data.startTime ? (
                <div className="flex items-center gap-3">
                  <Clock className="w-4 h-4 text-muted-foreground" />
                  <span className="text-sm">
                    {data.startTime} – {data.endTime} ({data.totalHours} hours)
                  </span>
                </div>
              ) : data.bookingType === "daily" ? (
                <div className="flex items-center gap-3">
                  <Calendar className="w-4 h-4 text-muted-foreground" />
                  <span className="text-sm">Full day session</span>
                </div>
              ) : (
                <div className="flex items-center gap-3">
                  <Calendar className="w-4 h-4 text-muted-foreground" />
                  <span className="text-sm">
                    Monthly ({data.numberOfDays ?? 30} days)
                  </span>
                </div>
              )}
              {data.repeatFrequency && data.repeatFrequency !== "none" && (
                <div className="flex items-center gap-3">
                  <Calendar className="w-4 h-4 text-primary" />
                  <span className="text-sm">
                    Repeats{" "}
                    {data.repeatFrequency === "biweekly"
                      ? "every 2 weeks"
                      : data.repeatFrequency === "monthly"
                        ? "monthly"
                        : "weekly"}
                    {data.parentBookingId ? "" : " (first session)"}
                  </span>
                </div>
              )}
              {data.parentMessage && (
                <div className="bg-muted rounded-lg p-3 text-sm text-muted-foreground italic">
                  "{data.parentMessage}"
                </div>
              )}
              {data.status === "disputed" && data.cancellationReason && (
                <div className="bg-purple-50 rounded-lg p-3 text-sm text-purple-800 border border-purple-100 mt-2">
                  <div className="font-semibold mb-1">Dispute Reason:</div>"
                  {data.cancellationReason}"
                </div>
              )}
            </CardContent>
          </Card>

          {/* Session Summary & Events */}
          {data.sessionStatus === "completed" && (
            <SessionSummary
              booking={{
                id: data.id,
                checkedInAt: data.checkedInAt,
                checkedOutAt: data.checkedOutAt,
                durationMinutes: data.durationMinutes,
                locationConfirmed: data.locationConfirmed,
                startLatitude: data.startLatitude,
                startLongitude: data.startLongitude,
                endLatitude: data.endLatitude,
                endLongitude: data.endLongitude,
                sessionDate: data.sessionDate,
                startTime: data.startTime,
                endTime: data.endTime,
                bookingType: data.bookingType,
                babysitterName: data.babysitter?.name,
                parentName: data.parent?.name,
              }}
            />
          )}

          {sessionEvents && sessionEvents.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Session Timeline</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {sessionEvents.map((event: any, idx: number) => {
                    const isStart = event.eventType === "session_start";
                    const isEnd = event.eventType === "session_end";
                    const isEmergency = event.eventType === "emergency_alert";
                    return (
                      <div key={event.id} className="flex gap-3">
                        <div className="flex flex-col items-center">
                          <div
                            className={`w-8 h-8 rounded-full flex items-center justify-center ${
                              isEmergency
                                ? "bg-red-100"
                                : isStart
                                  ? "bg-emerald-100"
                                  : "bg-blue-100"
                            }`}
                          >
                            {isEmergency ? (
                              <AlertTriangleIcon className="w-4 h-4 text-red-600" />
                            ) : isStart ? (
                              <PlayCircleIcon className="w-4 h-4 text-emerald-600" />
                            ) : (
                              <StopCircleIcon className="w-4 h-4 text-blue-600" />
                            )}
                          </div>
                          {idx < sessionEvents.length - 1 && (
                            <div className="w-px flex-1 bg-border" />
                          )}
                        </div>
                        <div className="pb-4 flex-1">
                          <div className="font-medium text-sm">
                            {isEmergency
                              ? "Emergency Alert"
                              : isStart
                                ? "Session Started"
                                : "Session Ended"}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {event.timestamp &&
                              new Date(event.timestamp).toLocaleString()}
                          </div>
                          {event.latitude && event.longitude && (
                            <div className="text-xs text-muted-foreground">
                              GPS: {Number(event.latitude).toFixed(4)},{" "}
                              {Number(event.longitude).toFixed(4)}
                              {!event.gpsAvailable && " (approximate)"}
                            </div>
                          )}
                          {event.notes && (
                            <div className="text-xs text-muted-foreground italic mt-0.5">
                              {event.notes}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          )}

          {/* Payment */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <DollarSign className="w-4 h-4 text-primary" />
                Payment Summary
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Session cost</span>
                <span>
                  {formatPrice(
                    Number(data.grossAmount ?? 0),
                    viewerCurrency,
                    true
                  )}
                </span>
              </div>
              {Number(data.platformFee ?? 0) >
                Number(data.grossAmount ?? 0) * 0.15 + 0.01 && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">
                    Emergency surcharge (25%)
                  </span>
                  <span>
                    {formatPrice(
                      Number(data.platformFee ?? 0) -
                        Number(data.grossAmount ?? 0) * 0.15,
                      viewerCurrency,
                      true
                    )}
                  </span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-muted-foreground">Service fee (15%)</span>
                <span>
                  {formatPrice(
                    Number(data.grossAmount ?? 0) * 0.15,
                    viewerCurrency,
                    true
                  )}
                </span>
              </div>
              <Separator />
              <div className="flex justify-between font-bold">
                <span>Total</span>
                <span>
                  {formatPrice(
                    Number(data.totalAmount ?? 0),
                    viewerCurrency,
                    true
                  )}
                </span>
              </div>
              {isBabysitter && (
                <div className="flex justify-between text-emerald-700 font-semibold pt-1">
                  <span>Your payout</span>
                  <span>
                    {formatPrice(
                      Number(data.babysitterPayout ?? 0),
                      viewerCurrency,
                      true
                    )}
                  </span>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Session ended banner */}
          {isParent &&
            data.sessionStatus === "completed" &&
            data.status === "confirmed" && (
              <Card className="border-emerald-300 bg-emerald-50/80">
                <CardContent className="p-4 flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-emerald-100 flex items-center justify-center flex-shrink-0">
                    <CheckCircle className="w-5 h-5 text-emerald-600" />
                  </div>
                  <div>
                    <div className="font-semibold text-emerald-900 text-sm">
                      The babysitter has finished the session
                    </div>
                    <div className="text-xs text-emerald-700 mt-0.5">
                      Please review the session summary and mark as complete, or
                      file a dispute if there was an issue.
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}

          {/* Actions */}
          <div className="flex flex-col sm:flex-row flex-wrap gap-2 sm:gap-3">
            {isBabysitter && data.status === "pending" && (
              <>
                <Button
                  className="w-full sm:flex-1 min-h-11 sm:min-h-9"
                  onClick={() => acceptBooking.mutate({ id: bookingId })}
                  disabled={acceptBooking.isPending}
                >
                  Accept Booking
                </Button>
                <Button
                  variant="outline"
                  className="w-full sm:flex-1 text-red-600 border-red-200 hover:bg-red-50 min-h-11 sm:min-h-9"
                  onClick={() => declineBooking.mutate({ id: bookingId })}
                  disabled={declineBooking.isPending}
                >
                  Decline
                </Button>
              </>
            )}
            {isParent && data.status === "confirmed" && (
              <>
                <Button
                  className="w-full sm:flex-1 min-h-11 sm:min-h-9"
                  onClick={() => completeBooking.mutate({ id: bookingId })}
                  disabled={completeBooking.isPending}
                >
                  Mark as Complete
                </Button>
                {(sessionEnded || data.sessionStatus === "completed") && (
                  <Button
                    variant="outline"
                    className="w-full sm:flex-1 text-purple-600 border-purple-200 hover:bg-purple-50 min-h-11 sm:min-h-9"
                    onClick={() => setShowDispute(true)}
                  >
                    Dispute Booking
                  </Button>
                )}
              </>
            )}
            {["pending", "confirmed"].includes(data.status ?? "") &&
              data.sessionStatus !== "completed" && (
                <Button
                  variant="outline"
                  className="w-full sm:flex-1 text-red-600 border-red-200 hover:bg-red-50 min-h-11 sm:min-h-9"
                  onClick={() => setShowCancelConfirm(true)}
                  disabled={cancelBooking.isPending}
                >
                  Cancel Booking
                </Button>
              )}
            {canReview && (
              <Button
                variant="outline"
                className="w-full sm:flex-1 gap-2 min-h-11 sm:min-h-9"
                onClick={() => setShowReview(true)}
              >
                <Star className="w-4 h-4" />
                Leave Review
              </Button>
            )}
          </div>
        </div>
      </div>
      {showReview && (
        <ReviewModal
          bookingId={bookingId}
          onClose={() => setShowReview(false)}
        />
      )}
      {showDispute && (
        <DisputeModal
          bookingId={bookingId}
          onClose={() => setShowDispute(false)}
        />
      )}
      {/* Cancel Confirmation Dialog */}
      <Dialog open={showCancelConfirm} onOpenChange={setShowCancelConfirm}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-red-600">
              <AlertTriangle className="w-5 h-5" />
              Cancel Booking?
            </DialogTitle>
            <DialogDescription className="text-sm space-y-2 pt-2">
              <p>Are you sure you want to cancel this booking?</p>
              {data?.arrivedAt ? (
                <p className="text-red-700 bg-red-50 p-3 rounded-lg text-xs font-medium">
                  <AlertTriangle className="w-3.5 h-3.5 inline mr-1" />
                  The sitter has already arrived at your location. Cancelling
                  will send a notification to them.
                </p>
              ) : data?.enRouteAt ? (
                <p className="text-amber-700 bg-amber-50 p-3 rounded-lg text-xs font-medium">
                  <AlertTriangle className="w-3.5 h-3.5 inline mr-1" />
                  The sitter is already on their way. Cancelling will notify
                  them immediately.
                </p>
              ) : null}
              {!data?.paymentAuthorized ? (
                <p className="text-muted-foreground text-xs">
                  No charges will be made since no payment was authorized for
                  this booking.
                </p>
              ) : data?.isEmergency ? (
                <p className="text-amber-700 bg-amber-50 p-3 rounded-lg text-xs">
                  This is an <strong>emergency/on-demand booking</strong>. A{" "}
                  <strong>10% cancellation fee</strong> may apply per the
                  cancellation policy.
                </p>
              ) : new Date(data.sessionDate).getTime() - Date.now() <
                24 * 60 * 60 * 1000 ? (
                <p className="text-amber-700 bg-amber-50 p-3 rounded-lg text-xs">
                  This booking starts within 24 hours. A{" "}
                  <strong>10% cancellation fee</strong> may apply.
                </p>
              ) : (
                <p className="text-muted-foreground text-xs">
                  You can cancel free of charge up to 24 hours before the
                  session.
                </p>
              )}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              onClick={() => setShowCancelConfirm(false)}
            >
              Keep Booking
            </Button>
            <Button
              variant="destructive"
              disabled={cancelBooking.isPending}
              onClick={() => {
                cancelBooking.mutate({ id: bookingId });
                setShowCancelConfirm(false);
              }}
            >
              {cancelBooking.isPending ? "Cancelling..." : "Yes, Cancel"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}

function DistanceInfo({
  parentLat,
  parentLng,
  sitterLat,
  sitterLng,
  parentCity,
}: {
  parentLat: number;
  parentLng: number;
  sitterLat: number;
  sitterLng: number;
  parentCity?: string;
}) {
  const distKm = Math.round(
    calculateDistanceKm(sitterLat, sitterLng, parentLat, parentLng)
  );

  const isLongDistance = distKm > 30;

  return (
    <div className="mt-2 space-y-1">
      <div className="flex items-center gap-1 text-xs text-muted-foreground">
        <Navigation className="w-3 h-3" />
        <span>
          {parentCity
            ? `Parent is in ${parentCity} · ${distKm}km away`
            : `${distKm}km away`}
        </span>
      </div>
      {isLongDistance && (
        <div className="flex items-start gap-1.5 rounded-md bg-amber-50 border border-amber-200 px-2.5 py-1.5 text-xs text-amber-800">
          <AlertTriangle className="w-3 h-3 mt-0.5 shrink-0" />
          <span>
            This is a long-distance booking. Make sure you're able to travel to
            the parent's location before accepting.
          </span>
        </div>
      )}
      <a
        href={`https://www.google.com/maps/dir/?api=1&origin=${sitterLat},${sitterLng}&destination=${parentLat},${parentLng}&travelmode=driving`}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
      >
        <MapPin className="w-3 h-3" />
        View route on Google Maps
      </a>
    </div>
  );
}

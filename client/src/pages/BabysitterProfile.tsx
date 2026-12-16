import { useState, useEffect, useMemo } from "react";
import { useParams, useLocation } from "wouter";
import DashboardLayout from "@/components/DashboardLayout";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { getLoginUrl } from "@/const";
import { Button } from "@/components/ui/button";
import RoleRestrictionModal from "@/components/RoleRestrictionModal";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import { Progress } from "@/components/ui/progress";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { toast } from "sonner";
import { formatPrice } from "@/lib/utils";
import {
  Award,
  Calendar,
  CheckCircle,
  Clock,
  Globe,
  Heart,
  HeartOff,
  MapPin,
  MessageCircle,
  Star,
  Shield,
  User,
  DollarSign,
  Phone,
  Sparkles,
  ThumbsUp,
  Reply,
  AlertTriangle,
} from "lucide-react";
import { detectUserCurrency } from "@/lib/currency";
import { calculateDistanceKm } from "@/lib/geoapify-maps";
import SEOHead from "@/components/SEOHead";

type BookingType = "hourly" | "daily" | "monthly";

function RatingBar({
  label,
  count,
  total,
}: {
  label: string;
  count: number;
  total: number;
}) {
  const pct = total > 0 ? (count / total) * 100 : 0;
  return (
    <div className="flex items-center gap-2">
      <span className="text-sm text-muted-foreground w-10 text-right">
        {label}
      </span>
      <Progress value={pct} className="h-2 flex-1" />
      <span className="text-xs text-muted-foreground w-6">{count}</span>
    </div>
  );
}

function BookingModal({
  babysitterId,
  profile,
  viewerCurrency,
  onClose,
}: {
  babysitterId: number;
  profile: any;
  viewerCurrency: string;
  onClose: () => void;
}) {
  const [, navigate] = useLocation();
  const { user: currentUser } = useAuth();
  const [bookingType, setBookingType] = useState<BookingType>("hourly");
  const [date, setDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("13:00");
  const [numberOfDays, setNumberOfDays] = useState("20");
  const [message, setMessage] = useState("");
  const [showEmergencyConfirm, setShowEmergencyConfirm] = useState(false);
  const [repeatEnabled, setRepeatEnabled] = useState(false);
  const [repeatFrequency, setRepeatFrequency] = useState<
    "weekly" | "biweekly" | "monthly"
  >("weekly");
  const [repeatEndDate, setRepeatEndDate] = useState("");
  const utils = trpc.useUtils();

  const occurrences = (() => {
    if (!repeatEnabled || !date || !repeatEndDate) return 1;
    const start = new Date(date);
    const end = new Date(repeatEndDate);
    if (end <= start) return 1;
    const intervalDays =
      repeatFrequency === "weekly"
        ? 7
        : repeatFrequency === "biweekly"
          ? 14
          : 30;
    return Math.min(
      Math.floor(
        (end.getTime() - start.getTime()) / (intervalDays * 86400000)
      ) + 1,
      52
    );
  })();

  const isKenyan = profile?.country === "Kenya" || profile?.country === "KE";
  const hasHourly = !isKenyan && Number(profile?.hourlyRate ?? 0) > 0;
  const hasDaily = Number(profile?.dailyRate ?? 0) > 0;
  const hasMonthly = Number(profile?.monthlyRate ?? 0) > 0;

  const availableTypes: BookingType[] = [
    ...(hasHourly ? ["hourly" as const] : []),
    ...(hasDaily ? ["daily" as const] : []),
    ...(hasMonthly ? ["monthly" as const] : []),
  ];

  // Auto-select first available type; for Kenyan sitters default to daily
  useEffect(() => {
    if (isKenyan && hasDaily) {
      setBookingType("daily");
    } else if (availableTypes.length > 0 && !availableTypes.includes(bookingType)) {
      setBookingType(availableTypes[0]);
    }
  }, [isKenyan, hasDaily, availableTypes.length]);

  const { data: estimate } = trpc.bookings.estimateCost.useQuery(
    {
      babysitterId,
      bookingType,
      startDate: date,
      endDate: bookingType === "monthly" ? endDate : undefined,
      startTime: bookingType === "hourly" ? startTime : undefined,
      endTime: bookingType === "hourly" ? endTime : undefined,
      numberOfDays:
        bookingType === "monthly" ? parseInt(numberOfDays) || 30 : undefined,
    },
    {
      enabled:
        !!date && (bookingType !== "hourly" || (!!startTime && !!endTime)),
    }
  );
  const createBooking = trpc.bookings.create.useMutation({
    onSuccess: data => {
      toast.success(
        "Request sent! Authorize payment for the babysitter to accept."
      );
      utils.bookings.list.invalidate();
      onClose();
      if (data?.bookingId) navigate(`/bookings/${data.bookingId}`);
      else navigate("/bookings");
    },
    onError: err => toast.error(err.message),
  });

  const doCreateBooking = () => {
    createBooking.mutate({
      babysitterId,
      bookingType,
      sessionDate: date,
      endDate: bookingType === "monthly" ? endDate : undefined,
      startTime: bookingType === "hourly" ? startTime : undefined,
      endTime: bookingType === "hourly" ? endTime : undefined,
      numberOfDays:
        bookingType === "monthly" ? parseInt(numberOfDays) || 30 : undefined,
      parentMessage: message,
      repeatFrequency: repeatEnabled ? repeatFrequency : "none",
      repeatInterval: 1,
      repeatEndDate: repeatEnabled ? repeatEndDate : undefined,
    });
  };

  const handleSubmit = () => {
    if (!date) {
      toast.error("Please select a date");
      return;
    }
    if (bookingType === "monthly" && !endDate) {
      toast.error("Please select an end date");
      return;
    }
    if (bookingType === "hourly" && (!startTime || !endTime)) {
      toast.error("Please select start and end times");
      return;
    }
    if (repeatEnabled && !repeatEndDate) {
      toast.error("Please select an end date for the recurring schedule");
      return;
    }
    if (repeatEnabled && repeatEndDate <= date) {
      toast.error("Repeat end date must be after the start date");
      return;
    }
    if (estimate?.isEmergency) {
      setShowEmergencyConfirm(true);
    } else {
      doCreateBooking();
    }
  };

  const gross = estimate?.grossAmount ?? 0;
  const baseGross = gross;
  const total = estimate?.totalAmount ?? 0;
  const showEstimate =
    bookingType === "hourly" ? (estimate?.hours ?? 0) > 0 : total > 0;

  const rateLabel = (t: BookingType) => {
    switch (t) {
      case "hourly":
        return `${formatPrice(profile?.hourlyRate ?? 0, viewerCurrency, true)}/hr`;
      case "daily":
        return `${formatPrice(profile?.dailyRate ?? 0, viewerCurrency, true, undefined, isKenyan ? "KES" : undefined)}/day`;
      case "monthly":
        return `${formatPrice(profile?.monthlyRate ?? 0, viewerCurrency, true, undefined, isKenyan ? "KES" : undefined)}/mo`;
    }
  };

  const today = new Date().toISOString().split("T")[0];

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="text-lg sm:text-xl flex items-center gap-2">
            <Calendar className="w-5 h-5 text-primary" />
            Book a Session
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-5">
          {/* Rate type selector */}
          {availableTypes.length > 1 && (
            <div>
              <Label className="mb-2 block text-sm font-medium">
                Booking Type
              </Label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {availableTypes.map(t => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setBookingType(t)}
                    className={`p-3 rounded-xl border-2 text-center transition-all duration-200 ${
                      bookingType === t
                        ? "border-primary bg-primary/5 shadow-sm"
                        : "border-border hover:border-primary/30"
                    }`}
                  >
                    <div className="font-semibold text-sm capitalize">{t}</div>
                    <div
                      className={`text-sm font-bold mt-0.5 truncate ${bookingType === t ? "text-primary" : "text-muted-foreground"}`}
                    >
                      {rateLabel(t)}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Location / Distance */}
          {profile?.locationLat != null &&
            profile?.locationLng != null &&
            currentUser?.locationLat != null &&
            currentUser?.locationLng != null && (
              <DistanceInfo
                sitterCity={profile.city ?? undefined}
                sitterLat={Number(profile.locationLat)}
                sitterLng={Number(profile.locationLng)}
                parentLat={Number(currentUser.locationLat)}
                parentLng={Number(currentUser.locationLng)}
                bookingType={bookingType}
              />
            )}

          {/* Date */}
          <div>
            <Label className="mb-1.5 block text-sm font-medium">
              {bookingType === "monthly" ? "Start Date" : "Session Date"}
            </Label>
            <Input
              type="date"
              value={date}
              onChange={e => setDate(e.target.value)}
              min={today}
            />
          </div>

          {bookingType === "hourly" && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="mb-1.5 block text-sm font-medium">
                  Start Time
                </Label>
                <Input
                  type="time"
                  value={startTime}
                  onChange={e => setStartTime(e.target.value)}
                />
              </div>
              <div>
                <Label className="mb-1.5 block text-sm font-medium">
                  End Time
                </Label>
                <Input
                  type="time"
                  value={endTime}
                  onChange={e => setEndTime(e.target.value)}
                />
              </div>
            </div>
          )}

          {bookingType === "daily" && (
            <div className="p-3 bg-blue-50 rounded-lg text-sm text-blue-800 flex items-start gap-2">
              <Clock className="w-4 h-4 mt-0.5 flex-shrink-0" />
              <span>
                Full day session at the daily rate of{" "}
                <strong>{rateLabel("daily")}</strong>.
              </span>
            </div>
          )}

          {bookingType === "monthly" && (
            <>
              <div>
                <Label className="mb-1.5 block text-sm font-medium">
                  End Date
                </Label>
                <Input
                  type="date"
                  value={endDate}
                  onChange={e => setEndDate(e.target.value)}
                  min={date || today}
                />
              </div>
              <div>
                <Label className="mb-1.5 block text-sm font-medium">
                  Expected work days per month
                </Label>
                <Input
                  type="number"
                  min={1}
                  max={31}
                  value={numberOfDays}
                  onChange={e => setNumberOfDays(e.target.value)}
                />
              </div>
            </>
          )}

          <div>
            <Label className="mb-1.5 block text-sm font-medium">
              Message (optional)
            </Label>
            <Textarea
              placeholder="Tell them about your children, special needs, or any questions..."
              value={message}
              onChange={e => setMessage(e.target.value)}
              className="resize-none"
              rows={3}
            />
          </div>

          {/* Repeat / Recurring */}
          <div className="space-y-3">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={repeatEnabled}
                onChange={e => setRepeatEnabled(e.target.checked)}
                className="accent-primary w-4 h-4"
              />
              <span className="text-sm font-medium">Repeat this booking</span>
            </label>
            {repeatEnabled && (
              <div className="pl-6 space-y-3">
                <div>
                  <Label className="mb-1.5 block text-sm font-medium">
                    Frequency
                  </Label>
                  <div className="grid grid-cols-3 gap-2">
                    {(["weekly", "biweekly", "monthly"] as const).map(f => (
                      <button
                        key={f}
                        type="button"
                        onClick={() => setRepeatFrequency(f)}
                        className={`p-2 rounded-lg border-2 text-center text-sm transition-all capitalize ${
                          repeatFrequency === f
                            ? "border-primary bg-primary/5"
                            : "border-border hover:border-primary/30"
                        }`}
                      >
                        {f === "biweekly" ? "Bi-weekly" : f}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <Label className="mb-1.5 block text-sm font-medium">
                    Repeat Until
                  </Label>
                  <Input
                    type="date"
                    value={repeatEndDate}
                    onChange={e => setRepeatEndDate(e.target.value)}
                    min={date || today}
                  />
                </div>
                {occurrences > 1 && (
                  <p className="text-xs text-muted-foreground">
                    {occurrences} sessions total •{" "}
                    {formatPrice(
                      (estimate?.totalAmount ?? 0) * occurrences,
                      viewerCurrency,
                      true
                    )}{" "}
                    total billed across all sessions
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Cost Estimate */}
          {showEstimate && (
            <div className="bg-gradient-to-br from-blue-50 to-indigo-50 rounded-xl p-4 space-y-2 text-sm border border-blue-100">
              <div className="font-semibold mb-2 flex items-center gap-2 text-primary">
                <DollarSign className="w-4 h-4" />
                Cost Estimate
              </div>
              {bookingType === "hourly" && (
                <div className="flex justify-between gap-2 text-muted-foreground">
                  <span className="text-right flex-shrink-0">
                    {formatPrice(
                      estimate!.hourlyRate ?? 0,
                      viewerCurrency,
                      true
                    )}
                    /hr x {estimate!.hours?.toFixed(1)} hrs
                  </span>
                  <span className="text-right flex-shrink-0">
                    {formatPrice(baseGross, viewerCurrency, true)}
                  </span>
                </div>
              )}
              {bookingType === "daily" && (
                <div className="flex justify-between gap-2 text-muted-foreground">
                  <span className="text-right flex-shrink-0">
                    {formatPrice(profile?.dailyRate ?? 0, viewerCurrency, true, undefined, isKenyan ? "KES" : undefined)}
                    /day
                  </span>
                  <span className="text-right flex-shrink-0">
                    {formatPrice(baseGross, viewerCurrency, true)}
                  </span>
                </div>
              )}
              {bookingType === "monthly" && (
                <div className="flex justify-between gap-2 text-muted-foreground">
                  <span className="text-right flex-shrink-0">
                    {formatPrice(
                      profile?.monthlyRate ?? 0,
                      viewerCurrency,
                      true,
                      undefined,
                      isKenyan ? "KES" : undefined
                    )}
                    /mo x {numberOfDays} days
                  </span>
                  <span className="text-right flex-shrink-0">
                    {formatPrice(baseGross, viewerCurrency, true)}
                  </span>
                </div>
              )}
              {estimate?.isEmergency && (
                <div className="flex justify-between gap-2 text-muted-foreground">
                  <span>Emergency surcharge (25%)</span>
                  <span className="text-right flex-shrink-0">
                    {formatPrice(baseGross * 0.25, viewerCurrency, true)}
                  </span>
                </div>
              )}
              <div className="flex justify-between gap-2 text-muted-foreground">
                <span>Service fee (15%)</span>
                <span className="text-right flex-shrink-0">
                  {formatPrice(baseGross * 0.15, viewerCurrency, true)}
                </span>
              </div>
              <Separator />
              <div className="flex justify-between gap-2 font-bold text-base">
                <span>Total</span>
                <span className="text-primary text-right flex-shrink-0">
                  {formatPrice(total, viewerCurrency, true)}
                </span>
              </div>
            </div>
          )}

          <div className="bg-amber-50 rounded-xl p-3 text-xs text-amber-800 flex gap-2 border border-amber-100">
            <Clock className="w-4 h-4 flex-shrink-0 mt-0.5" />
            {bookingType === "hourly" ? (
              <span>
                The babysitter has <strong>2 hours</strong> to accept. Payment
                only charged after confirmation. You can cancel free up to 24
                hours before.
              </span>
            ) : (
              <span>
                The babysitter has <strong>24 hours</strong> to accept. Payment
                will be charged upon confirmation. You can cancel free up to 48
                hours before.
              </span>
            )}
          </div>

          <div className="flex items-center justify-center gap-2 text-sm">
            <svg
              className="w-4 h-4 text-green-600"
              viewBox="0 0 24 24"
              fill="currentColor"
            >
              <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
            </svg>
            <span className="text-muted-foreground">Have questions?</span>
            <a
              href={`https://wa.me/${import.meta.env.VITE_WHATSAPP_NUMBER}?text=${encodeURIComponent("Hi, I have a question about booking a session on BabySitter Connect")}`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-green-600 hover:text-green-700 font-medium underline underline-offset-2"
            >
              Chat on WhatsApp
            </a>
          </div>
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={createBooking.isPending || !date}
            className="min-w-[120px]"
          >
            {createBooking.isPending ? "Sending..." : "Send Request"}
          </Button>
        </DialogFooter>
      </DialogContent>

      <AlertDialog
        open={showEmergencyConfirm}
        onOpenChange={setShowEmergencyConfirm}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>On-Demand Booking Confirmation</AlertDialogTitle>
            <AlertDialogDescription>
              This session starts within 24 hours. A 25% express surcharge has
              been added to the total cost.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setShowEmergencyConfirm(false);
                doCreateBooking();
              }}
            >
              Proceed
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Dialog>
  );
}

export default function BabysitterProfile() {
  const { userId } = useParams<{ userId: string }>();
  const { isAuthenticated, user: currentUser } = useAuth();
  const [, navigate] = useLocation();
  const [showBooking, setShowBooking] = useState(false);
  const [showRoleModal, setShowRoleModal] = useState(false);
  const uid = parseInt(userId ?? "0");
  const { data, isLoading, isError, error } = trpc.babysitters.getById.useQuery(
    { userId: uid },
    { enabled: uid > 0 }
  );
  const utils = trpc.useUtils();
  const addFav = trpc.favorites.add.useMutation({
    onSuccess: () => {
      toast.success("Added to favorites!");
      utils.babysitters.getById.invalidate({ userId: uid });
    },
  });
  const removeFav = trpc.favorites.remove.useMutation({
    onSuccess: () => {
      toast.success("Removed from favorites");
      utils.babysitters.getById.invalidate({ userId: uid });
    },
  });

  const [viewerCurrency, setViewerCurrency] = useState("USD");
  useEffect(() => {
    detectUserCurrency()
      .then(setViewerCurrency)
      .catch(() => setViewerCurrency("USD"));
  }, []);

  // Rating distribution
  const ratingDistribution = useMemo(() => {
    if (!data?.reviews) return [];
    const dist = [0, 0, 0, 0, 0];
    data.reviews.forEach((item: any) => {
      const r = item.review ?? item;
      const idx = Math.max(0, Math.min(4, Math.round(r.rating) - 1));
      dist[idx]++;
    });
    return dist.reverse().map((count, i) => ({
      label: `${5 - i}`,
      count,
    }));
  }, [data?.reviews]);

  const totalReviews = data?.profile?.totalReviews ?? 0;
  const maxRatingCount = Math.max(...ratingDistribution.map(r => r.count), 1);

  if (isLoading)
    return (
      <DashboardLayout>
        <div className="container py-12 space-y-4 max-w-4xl mx-auto">
          <div className="h-52 bg-muted rounded-2xl animate-pulse" />
          <div className="grid grid-cols-3 gap-6">
            <div className="col-span-2 space-y-4">
              <div className="h-32 bg-muted rounded-xl animate-pulse" />
              <div className="h-40 bg-muted rounded-xl animate-pulse" />
            </div>
            <div className="space-y-4">
              <div className="h-48 bg-muted rounded-xl animate-pulse" />
              <div className="h-32 bg-muted rounded-xl animate-pulse" />
            </div>
          </div>
        </div>
      </DashboardLayout>
    );

  if (isError)
    return (
      <DashboardLayout>
        <div className="container py-20 text-center">
          <div className="w-16 h-16 rounded-full bg-destructive/10 flex items-center justify-center mx-auto mb-4">
            <Shield className="w-8 h-8 text-destructive" />
          </div>
          <h2 className="text-xl font-semibold mb-2">Failed to load profile</h2>
          <p className="text-muted-foreground mb-6">
            {error?.message || "An error occurred"}
          </p>
          <Button onClick={() => navigate("/search")}>Back to Search</Button>
        </div>
      </DashboardLayout>
    );

  if (!data)
    return (
      <DashboardLayout>
        <div className="container py-20 text-center">
          <div className="w-16 h-16 rounded-full bg-muted flex items-center justify-center mx-auto mb-4">
            <User className="w-8 h-8 text-muted-foreground" />
          </div>
          <h2 className="text-xl font-semibold mb-2">Babysitter not found</h2>
          <Button onClick={() => navigate("/search")}>Back to Search</Button>
        </div>
      </DashboardLayout>
    );

  const { user, profile, certifications, reviews, isFavorite, totalBookings } =
    data;
  const isVerified = profile?.verificationStatus === "verified";
  const rating = Number(profile?.averageRating ?? 0);
  const isKenyan = profile?.country === "Kenya" || profile?.country === "KE";
  const hourlyRate = Number(profile?.hourlyRate ?? 0);
  const dailyRate = Number(profile?.dailyRate ?? 0);
  const monthlyRate = Number(profile?.monthlyRate ?? 0);
  const yearsExp = Number(profile?.yearsExperience ?? 0);
  const certList: string[] = (() => {
    try {
      return JSON.parse(profile?.certifications ?? "[]");
    } catch {
      return [];
    }
  })();
  const langList: string[] = (() => {
    try {
      return JSON.parse(profile?.languages ?? "[]");
    } catch {
      return [];
    }
  })();
  const isOwnProfile = currentUser?.id === uid;
  const avgMinutes = profile?.averageResponseMinutes;
  const responseTime =
    avgMinutes != null && avgMinutes > 0
      ? avgMinutes < 60
        ? `~${avgMinutes}m`
        : `~${Math.round(avgMinutes / 60)}h`
      : null;

  const isAdmin = currentUser?.appRole === "admin" || currentUser?.role === "admin";

  const handleBookClick = () => {
    if (!isAuthenticated) {
      window.location.href = getLoginUrl();
      return;
    }
    if (currentUser?.appRole === "babysitter") {
      setShowRoleModal(true);
    } else {
      setShowBooking(true);
    }
  };

  return (
    <DashboardLayout>
      <SEOHead
        title={`${user?.name ?? "Babysitter"} — ${profile?.city ?? "Childcare"}`}
        description={`View ${user?.name ?? "this babysitter"}'s profile${profile?.city ? ` in ${profile.city}` : ""}. ${profile?.yearsExperience ? `${profile.yearsExperience} years experience` : ""}${!isKenyan && hourlyRate ? `, $${hourlyRate}/hr` : ""}. Verified by BabySitter Connect.`}
        path={`/babysitter/${uid}`}
        image={user?.profilePhotoUrl ?? undefined}
      />
      {/* ── Hero Header ─────────────────────────────────── */}
      <div className="bg-gradient-to-r from-blue-600 via-blue-700 to-indigo-800 py-10 relative overflow-hidden">
        <div
          className="absolute inset-0 opacity-[0.03]"
          style={{
            backgroundImage:
              "url(\"data:image/svg+xml,%3Csvg width='40' height='40' viewBox='0 0 40 40' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='%23ffffff' fill-opacity='1'%3E%3Cpath d='M20 0v40M0 20h40'/%3E%3C/g%3E%3C/svg%3E\")",
          }}
        />
        <div className="container max-w-4xl relative">
          <div className="flex flex-col sm:flex-row gap-4 sm:gap-6 items-start sm:items-center">
            {/* Photo */}
            <div className="relative self-center sm:self-auto">
              <Avatar className="w-24 h-24 sm:w-28 sm:h-28 ring-4 ring-white/30 shadow-xl">
                <AvatarImage src={user?.profilePhotoUrl ?? undefined} />
                <AvatarFallback className="bg-white/20 text-white font-bold text-4xl">
                  {user?.name?.charAt(0)?.toUpperCase() ?? "?"}
                </AvatarFallback>
              </Avatar>
              {isVerified && (
                <div className="absolute -bottom-1 -right-1 w-7 h-7 bg-emerald-500 rounded-full flex items-center justify-center border-[3px] border-white shadow-sm">
                  <CheckCircle className="w-4 h-4 text-white" />
                </div>
              )}
            </div>

            {/* Info */}
            <div className="flex-1">
              <div className="flex items-center gap-3 flex-wrap mb-1">
                <h1 className="text-2xl md:text-3xl font-bold text-white">
                  {user?.name}
                </h1>
                {isVerified && (
                  <Badge className="bg-emerald-500/90 text-white border-0 text-xs">
                    <Shield className="w-3 h-3 mr-1" />
                    Verified
                  </Badge>
                )}
                {responseTime && (
                  <Badge
                    variant="outline"
                    className="border-white/30 text-blue-200 text-xs"
                  >
                    <Reply className="w-3 h-3 mr-1" />
                    Responds in {responseTime}
                  </Badge>
                )}
              </div>

              {profile?.city && (
                <p className="text-blue-200 flex items-center gap-1.5 text-sm mb-2">
                  <MapPin className="w-4 h-4" />
                  {profile.city}
                  {profile?.locationLat != null &&
                    profile?.locationLng != null &&
                    currentUser?.locationLat != null &&
                    currentUser?.locationLng != null &&
                    ` · ${Math.round(
                      calculateDistanceKm(
                        Number(profile.locationLat),
                        Number(profile.locationLng),
                        Number(currentUser.locationLat),
                        Number(currentUser.locationLng)
                      )
                    )}km away`}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                {totalReviews > 0 && (
                  <div className="flex items-center gap-1.5">
                    <div className="flex">
                      {[1, 2, 3, 4, 5].map(s => (
                        <Star
                          key={s}
                          className={`w-4 h-4 ${s <= Math.round(rating) ? "text-amber-400 fill-amber-400" : "text-white/20"}`}
                        />
                      ))}
                    </div>
                    <span className="text-white font-semibold">
                      {rating.toFixed(1)}
                    </span>
                    <span className="text-blue-200 text-sm">
                      ({totalReviews}{" "}
                      {totalReviews === 1 ? "review" : "reviews"})
                    </span>
                  </div>
                )}
                {yearsExp > 0 && (
                  <span className="text-blue-200 text-sm flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    {yearsExp} years experience
                  </span>
                )}
                {totalBookings > 0 && (
                  <span className="text-blue-200 text-sm">
                    {user?.name} has been booked {totalBookings} times
                  </span>
                )}
                {totalBookings === 0 && (
                  <span className="text-blue-200 text-sm">New babysitter</span>
                )}
              </div>
            </div>

            {/* Rates + CTA */}
            <div className="flex flex-col gap-3 items-stretch sm:items-end w-full sm:w-auto">
              <div className="flex flex-wrap gap-2 sm:gap-3 justify-end">
                {!isKenyan && hourlyRate > 0 && (
                  <div className="text-right flex-1 sm:flex-none">
                    <div className="text-2xl sm:text-3xl font-bold text-white">
                      {formatPrice(hourlyRate, viewerCurrency, true)}
                    </div>
                    <div className="text-xs sm:text-sm text-blue-200 -mt-1">
                      per hour
                    </div>
                  </div>
                )}
                {dailyRate > 0 && (
                  <div className="text-right flex-1 sm:flex-none sm:border-l border-white/20 sm:pl-3">
                    <div className="text-lg sm:text-xl font-bold text-white/90">
                      {formatPrice(dailyRate, viewerCurrency, true, undefined, isKenyan ? "KES" : undefined)}
                    </div>
                    <div className="text-[11px] sm:text-xs text-blue-200 -mt-0.5">
                      per day
                    </div>
                  </div>
                )}
                {monthlyRate > 0 && (
                  <div className="text-right flex-1 sm:flex-none sm:border-l border-white/20 sm:pl-3">
                    <div className="text-base sm:text-lg font-bold text-white/80">
                      {formatPrice(monthlyRate, viewerCurrency, true, undefined, isKenyan ? "KES" : undefined)}
                    </div>
                    <div className="text-[11px] sm:text-xs text-blue-200 -mt-0.5">
                      per month
                    </div>
                  </div>
                )}
              </div>
              {!isOwnProfile && (
                <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
                  {isAuthenticated && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="border-white/30 text-white hover:bg-white/10 gap-1.5 w-full sm:w-auto min-h-11 sm:min-h-9"
                      onClick={() =>
                        isFavorite
                          ? removeFav.mutate({ babysitterId: uid })
                          : addFav.mutate({ babysitterId: uid })
                      }
                    >
                      {isFavorite ? (
                        <HeartOff className="w-4 h-4" />
                      ) : (
                        <Heart className="w-4 h-4" />
                      )}
                      {isFavorite ? "Saved" : "Save"}
                    </Button>
                  )}
                  <Tooltip open={isAdmin ? undefined : false}>
                    <TooltipTrigger asChild>
                      <Button
                        className="bg-white text-blue-700 hover:bg-blue-50 font-semibold w-full sm:w-auto shadow-lg hover:shadow-xl transition-all min-h-11 sm:min-h-10"
                        disabled={isAdmin}
                        onClick={isAdmin ? undefined : handleBookClick}
                      >
                        <Calendar className="w-4 h-4 mr-2" />
                        Book Now
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>
                      Admins can view profiles but cannot book
                    </TooltipContent>
                  </Tooltip>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ── Main Content ────────────────────────────────── */}
      <div className="container max-w-4xl py-8 px-4 sm:px-6">
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {/* Left column — About, Certifications, Reviews */}
          <div className="lg:col-span-2 space-y-6">
            {/* About */}
            {profile?.bio && (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <User className="w-5 h-5 text-primary" />
                    About
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-muted-foreground leading-relaxed">
                    {profile.bio}
                  </p>
                </CardContent>
              </Card>
            )}

            {/* Certifications */}
            {(certifications.length > 0 || certList.length > 0) && (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Award className="w-5 h-5 text-primary" />
                    Certifications & Qualifications
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid sm:grid-cols-2 gap-2">
                    {certifications.map((cert: any) => (
                      <div
                        key={cert.id}
                        className="flex items-start gap-3 p-3 bg-emerald-50/70 rounded-lg border border-emerald-100/50"
                      >
                        <CheckCircle className="w-5 h-5 text-emerald-600 flex-shrink-0 mt-0.5" />
                        <div>
                          <div className="font-medium text-sm">{cert.name}</div>
                          {cert.issuedBy && (
                            <div className="text-xs text-muted-foreground">
                              {cert.issuedBy}
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                    {certList
                      .filter(
                        (c: string) =>
                          !certifications.find((cert: any) => cert.name === c)
                      )
                      .map((c: string) => (
                        <div
                          key={c}
                          className="flex items-start gap-3 p-3 bg-emerald-50/70 rounded-lg border border-emerald-100/50"
                        >
                          <CheckCircle className="w-5 h-5 text-emerald-600 flex-shrink-0 mt-0.5" />
                          <div className="font-medium text-sm">{c}</div>
                        </div>
                      ))}
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Reviews */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Star className="w-5 h-5 text-primary" />
                  Reviews
                  {totalReviews > 0 && (
                    <Badge variant="secondary">{totalReviews}</Badge>
                  )}
                </CardTitle>
              </CardHeader>
              <CardContent>
                {reviews.length === 0 ? (
                  <div className="text-center py-8">
                    <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center mx-auto mb-3">
                      <Star className="w-6 h-6 text-muted-foreground" />
                    </div>
                    <p className="text-muted-foreground">
                      No reviews yet. Be the first to book!
                    </p>
                  </div>
                ) : (
                  <div className="space-y-6">
                    {/* Rating Distribution */}
                    {ratingDistribution.length > 0 && (
                      <div className="bg-muted/30 rounded-xl p-4">
                        <div className="flex items-center gap-4 mb-3">
                          <div className="text-center">
                            <div className="text-3xl font-bold text-foreground">
                              {rating.toFixed(1)}
                            </div>
                            <div className="flex gap-0.5 justify-center mt-1">
                              {[1, 2, 3, 4, 5].map(s => (
                                <Star
                                  key={s}
                                  className={`w-3.5 h-3.5 ${s <= Math.round(rating) ? "text-amber-400 fill-amber-400" : "text-gray-200"}`}
                                />
                              ))}
                            </div>
                            <div className="text-xs text-muted-foreground mt-1">
                              {totalReviews}{" "}
                              {totalReviews === 1 ? "review" : "reviews"}
                            </div>
                          </div>
                          <div className="flex-1 space-y-1.5">
                            {ratingDistribution.map((r, i) => (
                              <RatingBar
                                key={i}
                                label={r.label}
                                count={r.count}
                                total={totalReviews}
                              />
                            ))}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Review list */}
                    <div className="space-y-4">
                      {reviews.map((item: any) => {
                        const r = item.review ?? item;
                        const reviewer = item.reviewer;
                        return (
                          <div
                            key={r.id}
                            className="pb-4 border-b border-border last:border-0 last:pb-0"
                          >
                            <div className="flex items-center gap-3 mb-2">
                              <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-xs font-semibold text-primary flex-shrink-0">
                                {reviewer?.name?.charAt(0) ?? "?"}
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="text-sm font-medium truncate">
                                  {reviewer?.name || "Anonymous"}
                                </div>
                                <div className="flex items-center gap-1.5">
                                  <div className="flex">
                                    {[1, 2, 3, 4, 5].map(s => (
                                      <Star
                                        key={s}
                                        className={`w-3 h-3 ${s <= r.rating ? "text-amber-400 fill-amber-400" : "text-gray-200"}`}
                                      />
                                    ))}
                                  </div>
                                  <span className="text-xs text-muted-foreground">
                                    {new Date(r.createdAt).toLocaleDateString()}
                                  </span>
                                </div>
                              </div>
                            </div>
                            {r.comment && (
                              <p className="text-sm text-foreground/90 leading-relaxed ml-11">
                                "{r.comment}"
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Right sidebar */}
          <div className="space-y-4">
            {/* Rate Card */}
            <Card>
              <CardContent className="p-5 space-y-4">
                <h3 className="font-semibold text-sm flex items-center gap-2">
                  <DollarSign className="w-4 h-4 text-primary" />
                  Pricing
                </h3>
                {!isKenyan && hourlyRate > 0 && (
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-lg bg-blue-50 flex items-center justify-center flex-shrink-0">
                      <Clock className="w-5 h-5 text-blue-600" />
                    </div>
                    <div>
                      <div className="text-xs text-muted-foreground">
                        Hourly Rate
                      </div>
                      <div className="font-bold">
                        {formatPrice(hourlyRate, viewerCurrency, true)}/hr
                      </div>
                    </div>
                  </div>
                )}
                {dailyRate > 0 && (
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-lg bg-amber-50 flex items-center justify-center flex-shrink-0">
                      <Calendar className="w-5 h-5 text-amber-600" />
                    </div>
                    <div>
                      <div className="text-xs text-muted-foreground">
                        Daily Rate
                      </div>
                      <div className="font-bold">
                        {formatPrice(dailyRate, viewerCurrency, true, undefined, isKenyan ? "KES" : undefined)}/day
                      </div>
                    </div>
                  </div>
                )}
                {monthlyRate > 0 && (
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-lg bg-purple-50 flex items-center justify-center flex-shrink-0">
                      <Calendar className="w-5 h-5 text-purple-600" />
                    </div>
                    <div>
                      <div className="text-xs text-muted-foreground">
                        Monthly Rate
                      </div>
                      <div className="font-bold">
                        {formatPrice(monthlyRate, viewerCurrency, true, undefined, isKenyan ? "KES" : undefined)}/mo
                      </div>
                    </div>
                  </div>
                )}
                {yearsExp > 0 && (
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-lg bg-rose-50 flex items-center justify-center flex-shrink-0">
                      <Award className="w-5 h-5 text-rose-600" />
                    </div>
                    <div>
                      <div className="text-xs text-muted-foreground">
                        Experience
                      </div>
                      <div className="font-bold">{yearsExp} years</div>
                    </div>
                  </div>
                )}
                {langList.length > 0 && (
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-lg bg-teal-50 flex items-center justify-center flex-shrink-0">
                      <Globe className="w-5 h-5 text-teal-600" />
                    </div>
                    <div>
                      <div className="text-xs text-muted-foreground">
                        Languages
                      </div>
                      <div className="font-bold text-sm">
                        {langList.join(", ")}
                      </div>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Trust & Safety */}
            <Card>
              <CardContent className="p-5">
                <h3 className="font-semibold mb-3 text-sm flex items-center gap-2">
                  <Shield className="w-4 h-4 text-primary" />
                  Trust & Safety
                </h3>
                <div className="space-y-2.5">
                  {isVerified && (
                    <div className="flex items-center gap-2.5 text-sm">
                      <div className="w-7 h-7 rounded-full bg-emerald-100 flex items-center justify-center flex-shrink-0">
                        <CheckCircle className="w-4 h-4 text-emerald-600" />
                      </div>
                      <span className="text-emerald-700 font-medium">
                        Identity Verified
                      </span>
                    </div>
                  )}
                  <div className="flex items-center gap-2.5 text-sm">
                    <div className="w-7 h-7 rounded-full bg-emerald-100 flex items-center justify-center flex-shrink-0">
                      <Shield className="w-4 h-4 text-emerald-600" />
                    </div>
                    <span className="text-emerald-700 font-medium">
                      Background Checked
                    </span>
                  </div>
                  {certList.length > 0 && (
                    <div className="flex items-center gap-2.5 text-sm">
                      <div className="w-7 h-7 rounded-full bg-emerald-100 flex items-center justify-center flex-shrink-0">
                        <Award className="w-4 h-4 text-emerald-600" />
                      </div>
                      <span className="text-emerald-700 font-medium">
                        {certList.length} Certification
                        {certList.length > 1 ? "s" : ""}
                      </span>
                    </div>
                  )}
                  <div className="flex items-center gap-2.5 text-sm">
                    <div className="w-7 h-7 rounded-full bg-emerald-100 flex items-center justify-center flex-shrink-0">
                      <Phone className="w-4 h-4 text-emerald-600" />
                    </div>
                    <span className="text-emerald-700 font-medium">
                      24/7 Support
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Book CTA */}
            {!isOwnProfile && (
              <Card className="border-primary/20 bg-gradient-to-br from-blue-50 to-indigo-50/50">
                <CardContent className="p-5 text-center">
                  <div className="flex items-center justify-center gap-1 text-2xl font-bold text-primary mb-1">
                    {!isKenyan && hourlyRate > 0 && (
                      <span>
                        {formatPrice(hourlyRate, viewerCurrency, true)}
                        <span className="text-sm font-normal text-muted-foreground">
                          /hr
                        </span>
                      </span>
                    )}
                    {dailyRate > 0 && (
                      <span className="text-lg">
                        {" "}
                        | {formatPrice(dailyRate, viewerCurrency, true, undefined, isKenyan ? "KES" : undefined)}
                        <span className="text-xs font-normal text-muted-foreground">
                          /day
                        </span>
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground mb-4">
                    + 15% platform fee • Free cancellation
                  </p>
                  <Tooltip open={isAdmin ? undefined : false}>
                    <TooltipTrigger asChild>
                      <Button
                        className="w-full py-5 text-base shadow-md hover:shadow-lg transition-all"
                        disabled={isAdmin}
                        onClick={isAdmin ? undefined : handleBookClick}
                      >
                        <Calendar className="w-4 h-4 mr-2" />
                        Book {user?.name?.split(" ")[0]}
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>
                      Admins can view profiles but cannot book
                    </TooltipContent>
                  </Tooltip>
                  {isAuthenticated && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="w-full mt-2 gap-2"
                      onClick={() => navigate("/bookings")}
                    >
                      <MessageCircle className="w-4 h-4" />
                      View My Bookings
                    </Button>
                  )}
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      </div>

      {showBooking && (
        <BookingModal
          babysitterId={uid}
          profile={profile}
          viewerCurrency={viewerCurrency}
          onClose={() => setShowBooking(false)}
        />
      )}
      {showRoleModal && (
        <RoleRestrictionModal
          open={showRoleModal}
          onClose={() => setShowRoleModal(false)}
        />
      )}
    </DashboardLayout>
  );
}

function DistanceInfo({
  sitterCity,
  sitterLat,
  sitterLng,
  parentLat,
  parentLng,
  bookingType,
}: {
  sitterCity?: string;
  sitterLat: number;
  sitterLng: number;
  parentLat: number;
  parentLng: number;
  bookingType: string;
}) {
  const distKm = Math.round(
    calculateDistanceKm(sitterLat, sitterLng, parentLat, parentLng)
  );
  const isLongDistance = distKm > 30;
  const showTravelNotice = isLongDistance && bookingType === "monthly";

  return (
    <div className="rounded-lg bg-muted/50 border p-3 space-y-1.5">
      <div className="flex items-center gap-1.5 text-sm font-medium">
        <MapPin className="w-4 h-4 text-primary" />
        {sitterCity ? (
          <span>
            Located in <strong>{sitterCity}</strong>
            <span className="text-muted-foreground font-normal">
              {" "}· {distKm}km from you
            </span>
          </span>
        ) : (
          <span>
            <span className="text-muted-foreground font-normal">
              {distKm}km from you
            </span>
          </span>
        )}
      </div>
      {showTravelNotice && (
        <div className="flex items-start gap-1.5 rounded-md bg-amber-50 border border-amber-200 px-2.5 py-1.5 text-xs text-amber-800">
          <AlertTriangle className="w-3 h-3 mt-0.5 shrink-0" />
          <span>
            This babysitter is {distKm}km away. For monthly bookings, please
            discuss travel and accommodation arrangements before confirming.
          </span>
        </div>
      )}
    </div>
  );
}

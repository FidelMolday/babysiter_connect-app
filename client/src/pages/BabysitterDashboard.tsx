import { useEffect, useState } from "react";
import { useLocation, Link } from "wouter";
import DashboardLayout from "@/components/DashboardLayout";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Calendar,
  Clock,
  DollarSign,
  Edit,
  Star,
  AlertCircle,
  AlertTriangle,
  Briefcase,
  PlayCircleIcon,
  StopCircleIcon,
  MapPinIcon,
} from "lucide-react";
import { formatPrice } from "@/lib/utils";
import { detectUserCurrency, getExchangeRate } from "@/lib/currency";
import {
  STATUS_CONFIG,
  groupBookingsByTab,
  TAB_GROUPS,
} from "@/lib/bookingStatus";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PinEntry } from "@/components/PinEntry";
import { SessionTimer } from "@/components/SessionTimer";
import { EmergencyButton } from "@/components/EmergencyButton";
import { getCurrentPosition } from "@/hooks/useGeolocation";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import SEOHead from "@/components/SEOHead";
import { getSocket } from "@/lib/socket";

export default function BabysitterDashboard() {
  const { isAuthenticated, user, loading } = useAuth();
  const [, navigate] = useLocation();
  const utils = trpc.useUtils();

  useEffect(() => {
    if (!loading && !isAuthenticated) navigate("/login");
    if (!loading && isAuthenticated && user?.appRole === "parent")
      navigate("/dashboard");
    if (!loading && isAuthenticated && !user?.onboardingCompleted)
      navigate("/onboarding");
  }, [isAuthenticated, user, loading]);

  useEffect(() => {
    if (isAuthenticated && !loading) {
      getSocket();
    }
  }, [isAuthenticated, loading]);

  const [viewerCurrency, setViewerCurrency] = useState("USD");
  const [exchangeRate, setExchangeRate] = useState(130);
  useEffect(() => {
    detectUserCurrency()
      .then(setViewerCurrency)
      .catch(() => {});
    getExchangeRate()
      .then(setExchangeRate)
      .catch(() => {});
  }, []);

  const isSuspendedUser = !!user?.isSuspended;

  const { data: bookings, isLoading } = trpc.bookings.list.useQuery(
    { role: "babysitter" },
    { enabled: isAuthenticated && !isSuspendedUser }
  );
  const { data: earnings } = trpc.babysitters.earnings.useQuery(undefined, {
    enabled: isAuthenticated && !isSuspendedUser,
  });
  const { data: profileData } = trpc.babysitters.myProfile.useQuery(undefined, {
    enabled: isAuthenticated && !isSuspendedUser,
  });
  const profile = profileData?.profile as any;
  const { data: completeness } =
    trpc.babysitters.getProfileCompleteness.useQuery(undefined, {
      enabled: isAuthenticated && !isSuspendedUser,
    });

  const { data: availabilitySlots } =
    trpc.babysitters.getAvailability.useQuery(undefined, {
      enabled: isAuthenticated && !isSuspendedUser && profile?.verificationStatus === "verified",
    });

  const { data: activeSession, refetch: refetchActive } =
    trpc.bookings.getActiveSession.useQuery(undefined, {
      enabled: isAuthenticated && !isSuspendedUser,
      refetchInterval: 15000,
    });
  const { data: sessionsAwaitingCheckIn, refetch: refetchAwaiting } =
    trpc.bookings.getSessionsAwaitingCheckIn.useQuery(undefined, {
      enabled: isAuthenticated && !isSuspendedUser,
      refetchInterval: 30000,
    });

  const [pinDialog, setPinDialog] = useState<{
    open: boolean;
    bookingId: number | null;
    mode: "start" | "end";
  }>({ open: false, bookingId: null, mode: "start" });
  const [pinError, setPinError] = useState("");
  const [pinLocked, setPinLocked] = useState(false);
  const [pinLockedSeconds, setPinLockedSeconds] = useState(0);
  const [pinLoading, setPinLoading] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const autoStart = params.get("startSession");
    if (autoStart) {
      setPinDialog({ open: true, bookingId: Number(autoStart), mode: "start" });
      window.history.replaceState({}, "", "/dashboard");
    }
  }, []);

  const startSessionMutation = trpc.bookings.startSession.useMutation({
    onSuccess: () => {
      utils.bookings.list.invalidate();
      utils.bookings.getActiveSession.invalidate();
      utils.bookings.getSessionsAwaitingCheckIn.invalidate();
    },
  });
  const endSessionMutation = trpc.bookings.endSession.useMutation({
    onSuccess: () => {
      utils.bookings.list.invalidate();
      utils.bookings.getActiveSession.invalidate();
      utils.bookings.getSessionsAwaitingCheckIn.invalidate();
    },
  });
  const emergencyMutation = trpc.bookings.triggerEmergency.useMutation();

  const handleStartSession = async (pin: string) => {
    if (!pinDialog.bookingId) return;
    setPinLoading(true);
    setPinError("");
    let lat: number | undefined;
    let lng: number | undefined;
    let gpsAvailable = true;
    try {
      const pos = await getCurrentPosition(8000);
      lat = pos.latitude;
      lng = pos.longitude;
    } catch {
      gpsAvailable = false;
    }
    try {
      await startSessionMutation.mutateAsync({
        bookingId: pinDialog.bookingId,
        pin,
        latitude: lat,
        longitude: lng,
        gpsAvailable,
      });
      toast.success("Session started!");
      setPinDialog({ open: false, bookingId: null, mode: "start" });
      refetchActive();
      refetchAwaiting();
    } catch (err: any) {
      const msg = err?.message ?? "Failed to start session";
      if (msg.includes("PIN locked")) {
        setPinLocked(true);
        const secs = parseInt(msg.match(/(\d+)/)?.[1] ?? "900");
        setPinLockedSeconds(secs);
      }
      setPinError(msg);
    } finally {
      setPinLoading(false);
    }
  };

  const handleEndSession = async (pin: string) => {
    if (!pinDialog.bookingId) return;
    setPinLoading(true);
    setPinError("");
    let lat: number | undefined;
    let lng: number | undefined;
    let gpsAvailable = true;
    try {
      const pos = await getCurrentPosition(8000);
      lat = pos.latitude;
      lng = pos.longitude;
    } catch {
      gpsAvailable = false;
    }
    try {
      await endSessionMutation.mutateAsync({
        bookingId: pinDialog.bookingId,
        pin,
        latitude: lat,
        longitude: lng,
        gpsAvailable,
      });
      toast.success("Session ended!");
      setPinDialog({ open: false, bookingId: null, mode: "end" });
      refetchActive();
    } catch (err: any) {
      const msg = err?.message ?? "Failed to end session";
      if (msg.includes("PIN locked")) {
        setPinLocked(true);
        const secs = parseInt(msg.match(/(\d+)/)?.[1] ?? "900");
        setPinLockedSeconds(secs);
      }
      setPinError(msg);
    } finally {
      setPinLoading(false);
    }
  };

  const handleEmergency = async () => {
    if (!activeSession) return;
    let lat: number | undefined;
    let lng: number | undefined;
    let gpsAvailable = true;
    try {
      const pos = await getCurrentPosition(8000);
      lat = pos.latitude;
      lng = pos.longitude;
    } catch {
      gpsAvailable = false;
    }
    await emergencyMutation.mutateAsync({
      bookingId: activeSession.id,
      latitude: lat,
      longitude: lng,
      gpsAvailable,
    });
    toast.success("Alert sent successfully.");
  };

  const pendingBookings = bookings?.filter(b => b.status === "pending") ?? [];
  const upcomingBookings =
    bookings?.filter(b => b.status === "confirmed") ?? [];
  const isVerified = profile?.verificationStatus === "verified";
  const isPending = profile?.verificationStatus === "pending";
  const isNotSubmitted =
    profile?.verificationStatus === "not_submitted" ||
    !profile?.verificationStatus;

  const isSuspended =
    user?.suspendedUntil && new Date(user.suspendedUntil) > new Date();
  const suspensionEnds = isSuspended
    ? new Date(user!.suspendedUntil!).toLocaleString()
    : "";

  const needsPayoutSetup =
    isVerified &&
    !!earnings &&
    ((earnings.payoutMethod === "stripe_connect" &&
      !earnings.stripeConnectOnboarded) ||
      (earnings.payoutMethod === "bank_transfer" &&
        !earnings.stripeConnectOnboarded) ||
      (earnings.country === "Kenya" &&
        earnings.payoutMethod === "mpesa" &&
        !earnings.mpesaVerified));

  return (
    <DashboardLayout role="babysitter">
      <SEOHead noindex />
      {user?.isSuspended && (
        <div className="mb-6 p-5 bg-red-50 border border-red-200 rounded-xl flex items-start gap-3 shadow-sm">
          <AlertTriangle className="w-6 h-6 text-red-600 flex-shrink-0 mt-0.5" />
          <div className="text-sm text-red-800">
            <strong className="text-base font-bold">
              Your account has been suspended
            </strong>
            <p className="mt-1">
              Please contact support at support@babysitterconnect.tech to
              resolve this issue and restore your account access.
            </p>
          </div>
        </div>
      )}
      {isSuspended && (
        <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-xl flex items-center gap-3">
          <AlertTriangle className="w-5 h-5 text-red-600 flex-shrink-0" />
          <div className="text-sm text-red-800">
            <strong>Account Temporarily Suspended</strong>
            <p>
              Your account has been suspended until {suspensionEnds} due to 2
              consecutive cancellations. You cannot accept new bookings during
              this period.
            </p>
          </div>
        </div>
      )}
      {/* Header */}
      <div className="mb-6 sm:mb-8">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl md:text-3xl font-bold text-foreground">
              Babysitter Dashboard
            </h1>
            <p className="text-muted-foreground mt-1">
              Manage your bookings and profile
            </p>
          </div>
          <Button
            variant="outline"
            className="gap-2 w-full sm:w-auto"
            onClick={() => navigate("/babysitter-dashboard/profile")}
          >
            <Edit className="w-4 h-4" />
            Edit Profile
          </Button>
        </div>
      </div>

      {/* Profile Completeness Nudge */}
      {completeness && !completeness.complete && isVerified && (
        <div className="rounded-xl p-4 mb-6 bg-orange-50 border border-orange-200 flex flex-col sm:flex-row sm:items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-orange-600 flex-shrink-0 mt-0.5" />
          <div className="flex-1">
            <div className="font-semibold text-sm text-orange-800">
              Parents can't find you yet
            </div>
            <p className="text-xs text-orange-700 mt-1">
              Fill in the missing details so your profile appears in search:
            </p>
            <ul className="text-xs text-orange-700 mt-1 space-y-0.5">
              {(completeness.missing.includes("hourlyRate") || completeness.missing.includes("dailyOrMonthlyRate")) && (
                <li>
                  • Set your{" "}
                  <Link
                    href="/babysitter-dashboard/profile"
                    className="underline font-medium"
                  >
                    rate
                  </Link>
                </li>
              )}
              {completeness.missing.includes("city") && (
                <li>
                  • Add your{" "}
                  <Link
                    href="/babysitter-dashboard/profile"
                    className="underline font-medium"
                  >
                    location
                  </Link>
                </li>
              )}
              {completeness.missing.includes("languages") && (
                <li>
                  • Add your{" "}
                  <Link
                    href="/babysitter-dashboard/profile"
                    className="underline font-medium"
                  >
                    languages
                  </Link>
                </li>
              )}
              {completeness.missing.includes("bio") && (
                <li>
                  • Write a{" "}
                  <Link
                    href="/babysitter-dashboard/profile"
                    className="underline font-medium"
                  >
                    bio
                  </Link>
                </li>
              )}
              {completeness.missing.includes("yearsExperience") && (
                <li>
                  • Add your{" "}
                  <Link
                    href="/babysitter-dashboard/profile"
                    className="underline font-medium"
                  >
                    years of experience
                  </Link>
                </li>
              )}
            </ul>
          </div>
          <Button
            size="sm"
            variant="outline"
            className="w-full sm:w-auto sm:flex-shrink-0 border-orange-300 text-orange-800 hover:bg-orange-100"
            onClick={() => navigate("/babysitter-dashboard/profile")}
          >
            Edit Profile
          </Button>
        </div>
      )}

      {/* Availability Prompt */}
      {isVerified && completeness?.complete && availabilitySlots?.length === 0 && (
        <div className="rounded-xl p-4 mb-6 bg-blue-50 border border-blue-200 flex flex-col sm:flex-row sm:items-start gap-3">
          <Calendar className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" />
          <div className="flex-1">
            <div className="font-semibold text-sm text-blue-800">
              Set your availability to get booked
            </div>
            <p className="text-xs text-blue-700 mt-1">
              Parents check availability before booking. Let them know when you're free by setting your schedule.
            </p>
          </div>
          <Button
            size="sm"
            variant="outline"
            className="w-full sm:w-auto sm:flex-shrink-0 border-blue-300 text-blue-800 hover:bg-blue-100"
            onClick={() => navigate("/babysitter-dashboard/availability")}
          >
            Set Availability
          </Button>
        </div>
      )}

      {/* Verification Banner */}
      {!isVerified && (
        <div
          className={`rounded-xl p-4 mb-6 flex flex-col sm:flex-row sm:items-center gap-3 ${
            isPending
              ? "bg-amber-50 border border-amber-200"
              : isNotSubmitted
                ? "bg-red-50 border border-red-200"
                : "bg-blue-50 border border-blue-200"
          }`}
        >
          <div className="flex items-start gap-3 flex-1">
            <AlertCircle
              className={`w-5 h-5 flex-shrink-0 mt-0.5 ${
                isPending
                  ? "text-amber-600"
                  : isNotSubmitted
                    ? "text-red-600"
                    : "text-blue-600"
              }`}
            />
            <div>
              <div
                className={`font-semibold text-sm ${
                  isPending
                    ? "text-amber-800"
                    : isNotSubmitted
                      ? "text-red-800"
                      : "text-blue-800"
                }`}
              >
                {isPending
                  ? "Verification Under Review"
                  : isNotSubmitted
                    ? "Verification Required"
                    : "Complete Your Verification"}
              </div>
              <p
                className={`text-xs mt-0.5 ${
                  isPending
                    ? "text-amber-700"
                    : isNotSubmitted
                      ? "text-red-700"
                      : "text-blue-700"
                }`}
              >
                {isPending
                  ? "We're reviewing your documents. This usually takes 1-2 business days."
                  : isNotSubmitted
                    ? "You must verify your identity before you can accept bookings."
                    : "Upload your ID and certifications to get the Verified badge and more bookings."}
              </p>
            </div>
          </div>
          {!isPending && (
            <Button
              size="sm"
              className="w-full sm:w-auto"
              onClick={() => navigate("/babysitter-dashboard/verification")}
            >
              {isNotSubmitted ? "Verify Now" : "Complete Verification"}
            </Button>
          )}
        </div>
      )}

      {/* Payout Setup Banner */}
      {needsPayoutSetup && (
        <div className="rounded-xl p-4 mb-6 bg-blue-50 border border-blue-200 flex flex-col sm:flex-row sm:items-start gap-3">
          <DollarSign className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" />
          <div className="flex-1">
            <div className="font-semibold text-sm text-blue-800">
              Set Up Your Payout Method
            </div>
            <p className="text-xs text-blue-700 mt-1">
              {earnings?.country === "Kenya"
                ? "Set up M-Pesa or connect your bank account via Stripe to receive payments after each completed session."
                : "Connect your bank account via Stripe to receive automatic payouts after each completed session."}
            </p>
          </div>
          <Button
            size="sm"
            className="w-full sm:w-auto"
            onClick={() => navigate("/babysitter-dashboard/earnings")}
          >
            Set Up Payouts
          </Button>
        </div>
      )}

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 mb-6 sm:mb-8">
        <Card>
          <CardContent className="p-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-emerald-50 flex items-center justify-center">
                <DollarSign className="w-5 h-5 text-emerald-600" />
              </div>
              <div>
                <div className="text-sm text-muted-foreground">
                  Total Earnings
                </div>
                <div className="text-xl font-bold">
                  {formatPrice(
                    earnings?.totalEarnings ?? 0,
                    viewerCurrency,
                    true,
                    exchangeRate
                  )}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-blue-50 flex items-center justify-center">
                <Briefcase className="w-5 h-5 text-blue-600" />
              </div>
              <div>
                <div className="text-sm text-muted-foreground">
                  Total Sessions
                </div>
                <div className="text-xl font-bold">
                  {earnings?.totalSessions ?? 0}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-amber-50 flex items-center justify-center">
                <Clock className="w-5 h-5 text-amber-600" />
              </div>
              <div>
                <div className="text-sm text-muted-foreground">
                  Pending Requests
                </div>
                <div className="text-xl font-bold">
                  {pendingBookings.length}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-purple-50 flex items-center justify-center">
                <Star className="w-5 h-5 text-purple-600" />
              </div>
              <div>
                <div className="text-sm text-muted-foreground">Avg Rating</div>
                <div className="text-xl font-bold">
                  {Number(profile?.averageRating ?? 0) > 0
                    ? Number(profile?.averageRating).toFixed(1)
                    : "—"}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Active Session */}
      {activeSession && (
        <Card className="border-emerald-300 bg-emerald-50/50 mb-6">
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2 text-emerald-800">
              <PlayCircleIcon className="size-5 text-emerald-600" />
              Active Session
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <div className="font-semibold">
                  {activeSession.otherUser?.name ?? "Parent"}
                </div>
                <div className="text-sm text-muted-foreground">
                  {activeSession.sessionDate &&
                    new Date(activeSession.sessionDate).toLocaleDateString()}
                </div>
              </div>
              <div className="text-right">
                <div className="text-xs text-muted-foreground">Elapsed</div>
                <SessionTimer checkedInAt={activeSession.checkedInAt ?? ""} />
              </div>
            </div>
            {activeSession.startLatitude != null &&
              activeSession.startLongitude != null && (
                <div className="text-xs text-muted-foreground flex items-center gap-1">
                  <MapPinIcon className="size-3" />
                  Start: {Number(activeSession.startLatitude).toFixed(4)},{" "}
                  {Number(activeSession.startLongitude).toFixed(4)}
                </div>
              )}
            <div className="flex flex-col sm:flex-row gap-3 pt-1">
              <div className="w-full sm:flex-1">
                <EmergencyButton
                  bookingId={activeSession.id}
                  onSendAlert={handleEmergency}
                />
              </div>
              <Button
                variant="default"
                className="w-full sm:flex-1 gap-2 h-14 text-base font-bold bg-emerald-600 hover:bg-emerald-700"
                onClick={() =>
                  setPinDialog({
                    open: true,
                    bookingId: activeSession.id,
                    mode: "end",
                  })
                }
              >
                <StopCircleIcon className="size-5" />
                End Session
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Booking Tabs */}
      <div className="mb-6">
        <Tabs defaultValue="active">
          <TabsList className="w-full sm:w-auto overflow-x-auto flex-nowrap">
            {TAB_GROUPS.map(tab => (
              <TabsTrigger
                key={tab.value}
                value={tab.value}
                className="flex-1 sm:flex-none"
              >
                {tab.label}
              </TabsTrigger>
            ))}
          </TabsList>
          {(["active", "past", "cancelled"] as const).map(tabVal => {
            const filtered = groupBookingsByTab(bookings ?? [])[tabVal];
            return (
              <TabsContent key={tabVal} value={tabVal} className="mt-4">
                {bookings === undefined ? (
                  <div className="space-y-3">
                    {[1, 2, 3].map(i => (
                      <div
                        key={i}
                        className="h-20 bg-muted rounded-xl animate-pulse"
                      />
                    ))}
                  </div>
                ) : filtered.length === 0 ? (
                  <div className="text-center py-12">
                    <Calendar className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
                    <p className="text-muted-foreground">
                      No {tabVal} bookings
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {filtered.map(booking => {
                      const cfg = STATUS_CONFIG[booking.status ?? "pending"];
                      return (
                        <div
                          key={booking.id}
                          className="flex items-center gap-3 p-3 rounded-xl border border-border hover:shadow-md hover:bg-muted/30 cursor-pointer transition-all"
                          onClick={() => navigate(`/bookings/${booking.id}`)}
                        >
                          <Avatar className="w-10 h-10 sm:w-12 sm:h-12">
                            <AvatarImage
                              src={
                                booking.otherUser?.profilePhotoUrl ?? undefined
                              }
                            />
                            <AvatarFallback className="bg-primary/10 text-primary font-semibold">
                              {booking.otherUser?.name?.charAt(0) ?? "?"}
                            </AvatarFallback>
                          </Avatar>
                          <div className="flex-1 min-w-0">
                            <div className="font-medium text-sm sm:text-base">
                              {booking.otherUser?.name}
                            </div>
                            <div className="text-xs sm:text-sm text-muted-foreground flex items-center gap-1 flex-wrap">
                              <Calendar className="w-3 h-3" />
                              {new Date(
                                booking.sessionDate
                              ).toLocaleDateString()}
                              {booking.bookingType === "hourly" &&
                                booking.startTime && (
                                  <>
                                    {" "}
                                    • {booking.startTime} – {booking.endTime}
                                  </>
                                )}
                              {booking.bookingType === "monthly" &&
                                booking.endDate && (
                                  <>
                                    {" "}
                                    –{" "}
                                    {new Date(
                                      booking.endDate
                                    ).toLocaleDateString()}
                                  </>
                                )}
                            </div>
                            <div className="flex items-center gap-2 mt-1 flex-wrap">
                              <Badge
                                variant="outline"
                                className="text-[10px] capitalize"
                              >
                                {booking.bookingType ?? "hourly"}
                              </Badge>
                              <span className="text-xs font-semibold text-emerald-700">
                                {formatPrice(
                                  booking.babysitterPayout ?? 0,
                                  viewerCurrency,
                                  true,
                                  exchangeRate
                                )}
                              </span>
                            </div>
                          </div>
                          <div className="flex flex-col items-end gap-1 flex-shrink-0">
                            <Badge className={cfg.color}>{cfg.label}</Badge>
                            {booking.enRouteAt && (
                              <div className="text-xs text-emerald-600 flex items-center gap-1">
                                <div className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-ping" />
                                En route
                              </div>
                            )}
                            {tabVal === "active" &&
                              booking.status === "confirmed" &&
                              !booking.checkedInAt && (
                                <Button
                                  size="sm"
                                  className="h-7 text-xs mt-1 bg-emerald-600 hover:bg-emerald-700"
                                  onClick={e => {
                                    e.stopPropagation();
                                    setPinDialog({
                                      open: true,
                                      bookingId: booking.id,
                                      mode: "start",
                                    });
                                  }}
                                >
                                  <PlayCircleIcon className="w-3 h-3 mr-1" />
                                  Start
                                </Button>
                              )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </TabsContent>
            );
          })}
        </Tabs>
      </div>

      {/* Pending Payout */}
      {(earnings?.pendingPayout ?? 0) > 0 &&
        earnings?.stripeConnectOnboarded && (
          <Card className="border-amber-200 bg-amber-50/50 mb-6">
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <Clock className="w-5 h-5 text-amber-600" />
                Pending Payout
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-amber-800 mb-2">
                {formatPrice(
                  earnings.pendingPayout,
                  viewerCurrency,
                  true,
                  exchangeRate
                )}
              </div>
              <p className="text-sm text-amber-700">
                Your payment will be transferred within approximately 3 hours.
              </p>
              <Link href="/babysitter-dashboard/earnings">
                <Button
                  variant="link"
                  size="sm"
                  className="px-0 mt-2 h-auto text-amber-800"
                >
                  View Earnings
                </Button>
              </Link>
            </CardContent>
          </Card>
        )}

      {/* PIN Dialog */}
      <Dialog
        open={pinDialog.open}
        onOpenChange={open => {
          if (!open) {
            setPinDialog({ open: false, bookingId: null, mode: "start" });
            setPinError("");
            setPinLocked(false);
          }
        }}
      >
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-center">
              {pinDialog.mode === "start" ? "Start Session" : "End Session"}
            </DialogTitle>
          </DialogHeader>
          <PinEntry
            onSubmit={
              pinDialog.mode === "start" ? handleStartSession : handleEndSession
            }
            onCancel={() => {
              setPinDialog({ open: false, bookingId: null, mode: "start" });
              setPinError("");
              setPinLocked(false);
            }}
            error={pinError}
            locked={pinLocked}
            lockedSeconds={pinLockedSeconds}
            loading={pinLoading}
          />
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}

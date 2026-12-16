import { useEffect, useState, useRef } from "react";
import { useLocation, Link } from "wouter";
import DashboardLayout from "@/components/DashboardLayout";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import {
  Calendar,
  Heart,
  Search,
  Star,
  Clock,
  CheckCircle,
  Users,
  ArrowRight,
  PlayCircleIcon,
  MapPinIcon,
  Navigation,
  AlertTriangle,
} from "lucide-react";
import { formatPrice } from "@/lib/utils";
import { detectUserCurrency, getExchangeRate } from "@/lib/currency";
import { SessionTimer } from "@/components/SessionTimer";
import {
  STATUS_CONFIG,
  groupBookingsByTab,
  TAB_GROUPS,
  getBookingTabGroup,
} from "@/lib/bookingStatus";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import SEOHead from "@/components/SEOHead";
import MapView from "@/components/Map";
import {
  joinBookingRoom,
  leaveBookingRoom,
  onSitterArrived,
  offSitterArrived,
  onSitterLocationUpdate,
  offSitterLocationUpdate,
} from "@/lib/socket";

function QuickActionCard({
  icon: Icon,
  title,
  description,
  onClick,
  variant,
}: {
  icon: any;
  title: string;
  description: string;
  onClick: () => void;
  variant?: "primary" | "outline";
}) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-4 p-5 rounded-xl border-2 text-left transition-all duration-200 group w-full ${
        variant === "primary"
          ? "border-primary bg-primary text-white hover:bg-primary/90 hover:shadow-lg"
          : "border-border bg-white hover:border-primary/30 hover:shadow-md"
      }`}
    >
      <div
        className={`w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0 ${
          variant === "primary"
            ? "bg-white/20"
            : "bg-primary/10 group-hover:bg-primary group-hover:scale-110 transition-all duration-200"
        }`}
      >
        <Icon
          className={`w-6 h-6 ${variant === "primary" ? "text-white" : "text-primary group-hover:text-white transition-colors"}`}
        />
      </div>
      <div className="flex-1 min-w-0">
        <div
          className={`font-semibold ${variant === "primary" ? "text-white" : "text-foreground"}`}
        >
          {title}
        </div>
        <div
          className={`text-sm ${variant === "primary" ? "text-white/80" : "text-muted-foreground"}`}
        >
          {description}
        </div>
      </div>
      <ArrowRight
        className={`w-5 h-5 flex-shrink-0 ${variant === "primary" ? "text-white" : "text-muted-foreground group-hover:text-primary group-hover:translate-x-0.5 transition-all"}`}
      />
    </button>
  );
}

function PlatformReviewModal({ onClose }: { onClose: () => void }) {
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const utils = trpc.useUtils();
  const submitReview = trpc.reviews.submitPlatformReview.useMutation({
    onSuccess: () => {
      toast.success("Thanks for your feedback!");
      utils.reviews.getPlatformReviews.invalidate();
      utils.reviews.getMyPlatformReview.invalidate();
      onClose();
    },
    onError: err => toast.error(err.message),
  });

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Rate Your Experience</DialogTitle>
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
              placeholder="Tell us about your experience..."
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
            onClick={() => submitReview.mutate({ rating, comment })}
            disabled={submitReview.isPending}
          >
            {submitReview.isPending ? "Submitting..." : "Submit Review"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function ParentDashboard() {
  const { isAuthenticated, user, loading } = useAuth();
  const [, navigate] = useLocation();
  const [showPlatformReview, setShowPlatformReview] = useState(false);
  const [viewerCurrency, setViewerCurrency] = useState("USD");
  const [exchangeRate, setExchangeRate] = useState(130);
  const [tracking, setTracking] = useState<
    Record<
      number,
      {
        arrived: boolean;
        livePos?: { lat: number; lng: number };
        lastUpdate?: number;
      }
    >
  >({});
  const prevTrackedRef = useRef<Set<number>>(new Set());

  useEffect(() => {
    detectUserCurrency()
      .then(setViewerCurrency)
      .catch(() => {});
    getExchangeRate()
      .then(setExchangeRate)
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!loading && !isAuthenticated) navigate("/login");
    if (!loading && isAuthenticated && user?.appRole === "babysitter")
      navigate("/babysitter-dashboard");
    if (!loading && isAuthenticated && !user?.onboardingCompleted)
      navigate("/onboarding");
  }, [isAuthenticated, user, loading]);

  const isSuspendedUser = !!user?.isSuspended;

  const { data: bookings, isLoading } = trpc.bookings.list.useQuery(
    { role: "parent" },
    { enabled: isAuthenticated && !isSuspendedUser }
  );
  const { data: activeSession } = trpc.bookings.getActiveSession.useQuery(
    undefined,
    {
      enabled: isAuthenticated && !isSuspendedUser,
      refetchInterval: 15000,
    }
  );
  const { data: favorites } = trpc.favorites.list.useQuery(undefined, {
    enabled: isAuthenticated && !isSuspendedUser,
  });
  const { data: myReview } = trpc.reviews.getMyPlatformReview.useQuery(
    undefined,
    { enabled: isAuthenticated && !isSuspendedUser }
  );

  const hasBookings = bookings && bookings.length > 0;

  // Socket listeners for arrived + location updates (mount once)
  useEffect(() => {
    const handleArrived = (ev: { bookingId: number }) => {
      setTracking(prev => ({
        ...prev,
        [ev.bookingId]: { ...(prev[ev.bookingId] ?? {}), arrived: true },
      }));
    };

    const handleLocation = (ev: {
      bookingId: number;
      latitude: number;
      longitude: number;
    }) => {
      setTracking(prev => ({
        ...prev,
        [ev.bookingId]: {
          ...(prev[ev.bookingId] ?? { arrived: false }),
          livePos: { lat: ev.latitude, lng: ev.longitude },
          lastUpdate: Date.now(),
        },
      }));
    };

    onSitterArrived(handleArrived);
    onSitterLocationUpdate(handleLocation);

    return () => {
      offSitterArrived();
      offSitterLocationUpdate();
    };
  }, []);

  // Join booking rooms for en-route/arrived bookings (reactive to booking list changes)
  useEffect(() => {
    if (!bookings) return;

    const tracked = bookings.filter(
      b =>
        (b.enRouteAt || b.arrivedAt) &&
        getBookingTabGroup(b.status) === "active"
    );
    const currentIds = new Set(tracked.map(b => b.id));

    // Join new rooms
    tracked.forEach(b => joinBookingRoom(b.id));
    // Leave rooms no longer tracked
    prevTrackedRef.current.forEach(id => {
      if (!currentIds.has(id)) leaveBookingRoom(id);
    });
    prevTrackedRef.current = currentIds;

    // Initialize/merge tracking state from booking data
    setTracking(prev => {
      const next = { ...prev };
      for (const b of tracked) {
        if (!next[b.id]) next[b.id] = { arrived: !!b.arrivedAt };
        else if (b.arrivedAt) next[b.id].arrived = true;
      }
      // Clean up untracked bookings
      Object.keys(next).forEach(id => {
        if (!currentIds.has(Number(id))) delete next[Number(id)];
      });
      return next;
    });
  }, [bookings]);

  return (
    <DashboardLayout role="parent">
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
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-2xl md:text-3xl font-bold text-foreground">
          Welcome back, {user?.name?.split(" ")[0]}!
        </h1>
        <p className="text-muted-foreground mt-1">
          Manage your bookings and find trusted babysitters
        </p>
      </div>

      {/* Quick Actions */}
      <div className="grid sm:grid-cols-3 gap-4 mb-8">
        <QuickActionCard
          icon={Search}
          title="Find a Babysitter"
          description="Search verified sitters near you"
          onClick={() => navigate("/search")}
          variant="primary"
        />
        <QuickActionCard
          icon={Calendar}
          title="My Bookings"
          description={
            hasBookings
              ? `${hasBookings} upcoming sessions`
              : "View your booking history"
          }
          onClick={() => navigate("/bookings")}
        />
        <QuickActionCard
          icon={Heart}
          title="Favorites"
          description={`${favorites?.length ?? 0} saved babysitters`}
          onClick={() => navigate("/favorites")}
        />
      </div>

      {/* Active Session */}
      {activeSession && (
        <Card className="border-emerald-300 bg-emerald-50/50 mb-6">
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2 text-emerald-800">
              <PlayCircleIcon className="size-5 text-emerald-600" />
              Session in Progress
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <div>
                <div className="font-semibold">
                  {activeSession.otherUser?.name ?? "Babysitter"}
                </div>
                <div className="text-sm text-muted-foreground">
                  {activeSession.sessionDate &&
                    new Date(activeSession.sessionDate).toLocaleDateString()}
                </div>
                {activeSession.locationConfirmed === 1 && (
                  <div className="text-xs text-emerald-600 flex items-center gap-1 mt-1">
                    <MapPinIcon className="size-3" />
                    Location Confirmed
                  </div>
                )}
              </div>
              <div className="text-right">
                <div className="text-xs text-muted-foreground">Elapsed</div>
                <SessionTimer checkedInAt={activeSession.checkedInAt ?? ""} />
              </div>
            </div>
            <Link href={`/bookings/${activeSession.id}`}>
              <Button variant="outline" size="sm" className="mt-3 w-full">
                View Session Details
              </Button>
            </Link>
          </CardContent>
        </Card>
      )}

      <div className="grid lg:grid-cols-3 gap-6">
        {/* Booking Tabs */}
        <div className="lg:col-span-2">
          <Tabs defaultValue="active">
            <div className="flex items-center justify-between mb-4">
              <TabsList className="overflow-x-auto flex-nowrap">
                {TAB_GROUPS.map(tab => (
                  <TabsTrigger key={tab.value} value={tab.value}>
                    {tab.label}
                  </TabsTrigger>
                ))}
              </TabsList>
              <Link href="/bookings">
                <Button
                  variant="ghost"
                  size="sm"
                  className="hidden sm:inline-flex"
                >
                  View All
                </Button>
              </Link>
            </div>
            {(["active", "past", "cancelled"] as const).map(tabVal => {
              const filtered = groupBookingsByTab(bookings ?? [])[tabVal];
              return (
                <TabsContent key={tabVal} value={tabVal}>
                  {/* En Route / Arrived banners (only on active tab) */}
                  {tabVal === "active" &&
                    !isLoading &&
                    (
                      bookings?.filter(
                        b =>
                          (b.enRouteAt || b.arrivedAt) &&
                          getBookingTabGroup(b.status) === "active"
                      ) ?? []
                    ).length > 0 && (
                      <div className="mb-4 space-y-3">
                        {bookings!
                          .filter(
                            b =>
                              (b.enRouteAt || b.arrivedAt) &&
                              getBookingTabGroup(b.status) === "active"
                          )
                          .map(booking => {
                            const t = tracking[booking.id];
                            const isArrived = t?.arrived || !!booking.arrivedAt;
                            const eta = booking.estimatedMinutes;
                            const livePos = t?.livePos;
                            const stale =
                              t?.lastUpdate &&
                              Date.now() - t.lastUpdate > 30000;
                            return (
                              <div
                                key={booking.id}
                                className={`rounded-xl p-4 cursor-pointer transition-colors ${isArrived ? "bg-emerald-100 border border-emerald-300" : "bg-emerald-50 border border-emerald-200"} hover:bg-emerald-100/70`}
                              >
                                <div
                                  className="flex items-center gap-3"
                                  onClick={() =>
                                    navigate(`/bookings/${booking.id}`)
                                  }
                                >
                                  <div
                                    className={`w-10 h-10 rounded-full flex items-center justify-center ${isArrived ? "bg-emerald-200" : "bg-emerald-100"}`}
                                  >
                                    <Navigation
                                      className={`w-5 h-5 ${isArrived ? "text-emerald-700" : "text-emerald-600"}`}
                                    />
                                  </div>
                                  <div className="flex-1 min-w-0">
                                    {isArrived ? (
                                      <div className="font-semibold text-sm text-emerald-900">
                                        {booking.otherUser?.name} has arrived!
                                      </div>
                                    ) : (
                                      <div className="font-semibold text-sm text-emerald-900">
                                        {booking.otherUser?.name} is on the way!
                                      </div>
                                    )}
                                    <div className="text-xs text-emerald-700">
                                      {new Date(
                                        booking.sessionDate
                                      ).toLocaleDateString()}
                                      {booking.startTime
                                        ? ` • ${booking.startTime} – ${booking.endTime}`
                                        : ""}
                                      {!isArrived &&
                                        eta &&
                                        ` • ETA ~${eta} min`}
                                    </div>
                                  </div>
                                  {!isArrived && (
                                    <Navigation className="w-5 h-5 text-emerald-500 flex-shrink-0 animate-pulse" />
                                  )}
                                  {isArrived && (
                                    <div className="w-3 h-3 bg-emerald-600 rounded-full flex-shrink-0" />
                                  )}
                                </div>
                                {livePos &&
                                  user &&
                                  (user.locationLat || user.locationLng) && (
                                    <div
                                      className="h-36 rounded-lg overflow-hidden mt-3 relative"
                                      onClick={() =>
                                        navigate(`/bookings/${booking.id}`)
                                      }
                                    >
                                      <MapView
                                        initialCenter={livePos}
                                        initialZoom={14}
                                        markers={[
                                          {
                                            id: "sitter",
                                            position: livePos,
                                            title:
                                              booking.otherUser?.name ??
                                              "Babysitter",
                                            variant: "babysitter",
                                          },
                                          {
                                            id: "home",
                                            position: {
                                              lat: Number(user.locationLat),
                                              lng: Number(user.locationLng),
                                            },
                                            title: "Your Home",
                                            variant: "user",
                                          },
                                        ]}
                                        showDirections={true}
                                        directionProfile="driving"
                                        className="h-full w-full"
                                      />
                                      {stale && (
                                        <div className="absolute top-2 right-2 bg-amber-100 text-amber-800 text-xs px-2 py-1 rounded-full shadow">
                                          Last seen{" "}
                                          {Math.round(
                                            (Date.now() - t.lastUpdate!) / 1000
                                          )}
                                          s ago
                                        </div>
                                      )}
                                    </div>
                                  )}
                                {!livePos && !isArrived && (
                                  <div className="flex items-center gap-2 mt-2 text-xs text-emerald-600">
                                    <div className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-ping" />
                                    Waiting for location...
                                  </div>
                                )}
                              </div>
                            );
                          })}
                      </div>
                    )}

                  {tabVal === "active" &&
                    !isLoading &&
                    filtered.some(
                      b => b.status === "pending" && !b.stripePaymentIntentId
                    ) && (
                      <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-4">
                        <div className="flex items-start gap-3">
                          <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
                          <div className="flex-1">
                            <p className="font-medium text-amber-900 text-sm">
                              Payment required for pending bookings
                            </p>
                            <p className="text-xs text-amber-700 mt-1">
                              Authorize payment so the babysitter can accept and
                              start your session.
                            </p>
                          </div>
                        </div>
                      </div>
                    )}

                  {isLoading ? (
                    <div className="space-y-3">
                      {[1, 2, 3].map(i => (
                        <div
                          key={i}
                          className="h-16 bg-muted rounded-lg animate-pulse"
                        />
                      ))}
                    </div>
                  ) : filtered.length === 0 ? (
                    <div className="text-center py-10">
                      <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center mx-auto mb-3">
                        <Calendar className="w-6 h-6 text-muted-foreground" />
                      </div>
                      <p className="text-muted-foreground mb-4">
                        No {tabVal} bookings
                      </p>
                      {tabVal === "active" && (
                        <Button size="sm" onClick={() => navigate("/search")}>
                          Find a Babysitter
                        </Button>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {filtered.map(booking => {
                        const cfg = STATUS_CONFIG[booking.status ?? "pending"];
                        const t = tracking[booking.id];
                        const isEnRoute =
                          booking.enRouteAt &&
                          getBookingTabGroup(booking.status) === "active";
                        const isArrived = t?.arrived || !!booking.arrivedAt;
                        const needsPayment =
                          booking.status === "pending" &&
                          !booking.stripePaymentIntentId;
                        return (
                          <div
                            key={booking.id}
                            className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${needsPayment ? "border-amber-200 bg-amber-50/40 hover:bg-amber-50" : "border-border hover:bg-muted/50"}`}
                            onClick={() => navigate(`/bookings/${booking.id}`)}
                          >
                            <Avatar className="w-10 h-10">
                              <AvatarImage
                                src={
                                  booking.otherUser?.profilePhotoUrl ??
                                  undefined
                                }
                              />
                              <AvatarFallback className="bg-primary/10 text-primary font-semibold">
                                {booking.otherUser?.name?.charAt(0) ?? "?"}
                              </AvatarFallback>
                            </Avatar>
                            <div className="flex-1 min-w-0">
                              <div className="font-medium text-sm">
                                {booking.otherUser?.name}
                              </div>
                              <div className="text-xs text-muted-foreground flex items-center gap-1 flex-wrap">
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
                              {isArrived && (
                                <div className="text-xs text-emerald-700 flex items-center gap-1 mt-0.5">
                                  <div className="w-1.5 h-1.5 bg-emerald-600 rounded-full" />
                                  Arrived
                                </div>
                              )}
                              {isEnRoute && !isArrived && (
                                <div className="text-xs text-emerald-600 flex items-center gap-1 mt-0.5">
                                  <div className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-ping" />
                                  En route
                                </div>
                              )}
                              {needsPayment && (
                                <div className="text-xs text-amber-700 flex items-center gap-1 mt-0.5">
                                  <AlertTriangle className="w-3 h-3" />
                                  Payment needed
                                </div>
                              )}
                            </div>
                            <Badge
                              className={
                                isArrived
                                  ? "bg-emerald-200 text-emerald-900"
                                  : isEnRoute
                                    ? "bg-emerald-100 text-emerald-800"
                                    : needsPayment
                                      ? "bg-amber-200 text-amber-900"
                                      : cfg.color
                              }
                            >
                              {isArrived
                                ? "Arrived"
                                : isEnRoute
                                  ? "En Route"
                                  : needsPayment
                                    ? "Payment Needed"
                                    : cfg.label}
                            </Badge>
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

        {/* Sidebar */}
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Heart className="w-5 h-5 text-primary" />
                Saved Babysitters
              </CardTitle>
            </CardHeader>
            <CardContent>
              {!favorites || favorites.length === 0 ? (
                <div className="text-center py-4">
                  <p className="text-sm text-muted-foreground mb-3">
                    No saved babysitters yet
                  </p>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => navigate("/search")}
                  >
                    Browse Babysitters
                  </Button>
                </div>
              ) : (
                <div className="space-y-3">
                  {favorites.slice(0, 4).map(fav => (
                    <div
                      key={fav.id}
                      className="flex items-center gap-3 cursor-pointer hover:bg-muted/50 p-2 rounded-lg transition-colors"
                      onClick={() =>
                        navigate(`/babysitter/${fav.babysitterId}`)
                      }
                    >
                      <Avatar className="w-9 h-9">
                        <AvatarImage
                          src={fav.user?.profilePhotoUrl ?? undefined}
                        />
                        <AvatarFallback className="bg-primary/10 text-primary text-sm font-semibold">
                          {fav.user?.name?.charAt(0) ?? "?"}
                        </AvatarFallback>
                      </Avatar>
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-medium truncate">
                          {fav.user?.name}
                        </div>
                        {fav.profile?.averageRating &&
                          Number(fav.profile.averageRating) > 0 && (
                            <div className="flex items-center gap-1">
                              <Star className="w-3 h-3 text-amber-400 fill-amber-400" />
                              <span className="text-xs text-muted-foreground">
                                {Number(fav.profile.averageRating).toFixed(1)}
                              </span>
                            </div>
                          )}
                      </div>
                      <span className="text-xs font-semibold text-primary">
                        {formatPrice(
                          fav.profile?.hourlyRate ?? 0,
                          viewerCurrency,
                          true,
                          exchangeRate
                        )}
                        /hr
                      </span>
                    </div>
                  ))}
                  {favorites.length > 4 && (
                    <Link href="/favorites">
                      <Button variant="ghost" size="sm" className="w-full">
                        View all {favorites.length}
                      </Button>
                    </Link>
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="border-blue-200 bg-gradient-to-br from-blue-50 to-indigo-50/50">
            <CardContent className="p-5">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-lg bg-blue-100 flex items-center justify-center flex-shrink-0">
                  <CheckCircle className="w-5 h-5 text-blue-600" />
                </div>
                <div>
                  <div className="font-semibold text-sm text-blue-900">
                    Secure Payments
                  </div>
                  <p className="text-xs text-blue-700 mt-1 leading-relaxed">
                    All payments are held in escrow and only released after your
                    session is complete. Your payment info is never shared with
                    the babysitter.
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          {myReview ? (
            <Card className="border-green-200 bg-green-50/50">
              <CardContent className="p-5">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-lg bg-green-100 flex items-center justify-center flex-shrink-0">
                    <Star className="w-5 h-5 text-green-600 fill-green-600" />
                  </div>
                  <div>
                    <div className="font-semibold text-sm text-green-900">
                      Thanks for your review!
                    </div>
                    <p className="text-xs text-green-700 mt-1">
                      Your feedback helps us improve.{" "}
                      {myReview.comment &&
                        `"${myReview.comment.slice(0, 80)}${myReview.comment.length > 80 ? "..." : ""}"`}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          ) : (
            <Card
              className="border-amber-200 bg-amber-50/50 cursor-pointer hover:bg-amber-100/50 transition-colors"
              onClick={() => setShowPlatformReview(true)}
            >
              <CardContent className="p-5">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-lg bg-amber-100 flex items-center justify-center flex-shrink-0">
                    <Star className="w-5 h-5 text-amber-600" />
                  </div>
                  <div>
                    <div className="font-semibold text-sm text-amber-900">
                      Leave a Review
                    </div>
                    <p className="text-xs text-amber-700 mt-1">
                      Tell us about your experience with BabySitter Connect.
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}
          {showPlatformReview && (
            <PlatformReviewModal onClose={() => setShowPlatformReview(false)} />
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}

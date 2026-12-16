import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import DashboardLayout from "@/components/DashboardLayout";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Calendar, CheckCircle, Clock, DollarSign, X } from "lucide-react";
import { formatPrice } from "@/lib/utils";
import { detectUserCurrency, getExchangeRate } from "@/lib/currency";

export default function BabysitterJobRequests() {
  const { isAuthenticated } = useAuth();
  const [, navigate] = useLocation();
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
  const { data: bookings, isLoading } = trpc.bookings.list.useQuery(
    { role: "babysitter" },
    { enabled: isAuthenticated }
  );
  const utils = trpc.useUtils();
  const accept = trpc.bookings.accept.useMutation({
    onSuccess: () => {
      toast.success("Booking accepted!");
      utils.bookings.list.invalidate();
    },
    onError: err => toast.error(err.message),
  });
  const decline = trpc.bookings.decline.useMutation({
    onSuccess: () => {
      toast.success("Booking declined");
      utils.bookings.list.invalidate();
    },
    onError: err => toast.error(err.message),
  });

  const pending = bookings?.filter(b => b.status === "pending") ?? [];
  const others = bookings?.filter(b => b.status !== "pending") ?? [];

  return (
    <DashboardLayout role="babysitter">
      <div className="container py-8 max-w-3xl">
        <h1 className="text-2xl font-bold mb-6">Job Requests</h1>
        {isLoading ? (
          <div className="space-y-3">
            {[1, 2, 3].map(i => (
              <div key={i} className="h-28 bg-muted rounded-xl animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="space-y-6">
            {pending.length > 0 && (
              <div>
                <h2 className="text-base font-semibold mb-3 flex items-center gap-2">
                  <Clock className="w-4 h-4 text-amber-500" />
                  Pending Requests{" "}
                  <Badge className="bg-amber-100 text-amber-800">
                    {pending.length}
                  </Badge>
                </h2>
                <div className="space-y-3">
                  {pending.map(booking => (
                    <Card
                      key={booking.id}
                      className="border-amber-200 bg-amber-50/50"
                    >
                      <CardContent className="p-4">
                        <div className="flex items-start gap-4">
                          <Avatar className="w-12 h-12">
                            <AvatarImage
                              src={
                                booking.otherUser?.profilePhotoUrl ?? undefined
                              }
                            />
                            <AvatarFallback className="bg-amber-200 text-amber-800 font-semibold">
                              {booking.otherUser?.name?.charAt(0) ?? "?"}
                            </AvatarFallback>
                          </Avatar>
                          <div className="flex-1 min-w-0">
                            <div className="font-semibold">
                              {booking.otherUser?.name}
                            </div>
                            <div className="flex items-center gap-3 mt-1 text-sm text-muted-foreground flex-wrap">
                              <span className="flex items-center gap-1">
                                <Calendar className="w-3.5 h-3.5" />
                                {new Date(
                                  booking.sessionDate
                                ).toLocaleDateString()}
                              </span>
                              {booking.bookingType === "hourly" &&
                              booking.startTime ? (
                                <span className="flex items-center gap-1">
                                  <Clock className="w-3.5 h-3.5" />
                                  {booking.startTime} – {booking.endTime}
                                </span>
                              ) : (
                                <span className="flex items-center gap-1">
                                  <Calendar className="w-3.5 h-3.5" />
                                  {booking.bookingType === "daily"
                                    ? "Full Day"
                                    : "Monthly"}
                                </span>
                              )}
                              <span className="flex items-center gap-1 font-semibold text-emerald-700">
                                <DollarSign className="w-3.5 h-3.5" />
                                {formatPrice(
                                  booking.babysitterPayout ?? 0,
                                  viewerCurrency,
                                  true,
                                  exchangeRate
                                )}{" "}
                                payout
                              </span>
                            </div>
                            {booking.parentMessage && (
                              <p className="text-sm text-muted-foreground mt-2 italic">
                                "{booking.parentMessage}"
                              </p>
                            )}
                            {booking.acceptDeadline && (
                              <p className="text-xs text-amber-700 mt-1">
                                Respond by{" "}
                                {new Date(
                                  booking.acceptDeadline
                                ).toLocaleTimeString()}
                              </p>
                            )}
                          </div>
                          <div className="flex flex-col gap-2">
                            <Button
                              size="sm"
                              className="gap-1.5 bg-emerald-600 hover:bg-emerald-700"
                              onClick={() => accept.mutate({ id: booking.id })}
                              disabled={accept.isPending}
                            >
                              <CheckCircle className="w-4 h-4" />
                              Accept
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              className="gap-1.5 text-red-600 border-red-200 hover:bg-red-50"
                              onClick={() => decline.mutate({ id: booking.id })}
                              disabled={decline.isPending}
                            >
                              <X className="w-4 h-4" />
                              Decline
                            </Button>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </div>
            )}
            {others.length > 0 && (
              <div>
                <h2 className="text-base font-semibold mb-3">All Bookings</h2>
                <div className="space-y-3">
                  {others.map(booking => (
                    <Card
                      key={booking.id}
                      className="hover:shadow-md transition-shadow cursor-pointer"
                      onClick={() => navigate(`/bookings/${booking.id}`)}
                    >
                      <CardContent className="p-4">
                        <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
                          <div className="flex items-center gap-4 flex-1 min-w-0">
                            <Avatar className="w-10 h-10 flex-shrink-0">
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
                            <div className="min-w-0">
                              <div className="font-medium truncate">
                                {booking.otherUser?.name}
                              </div>
                              <div className="text-sm text-muted-foreground truncate">
                                {new Date(
                                  booking.sessionDate
                                ).toLocaleDateString()}{" "}
                                •{" "}
                                {booking.bookingType === "hourly" &&
                                booking.startTime
                                  ? `${booking.startTime} – ${booking.endTime}`
                                  : booking.bookingType === "daily"
                                    ? "Full Day"
                                    : "Monthly"}
                              </div>
                            </div>
                          </div>
                          <div className="text-left sm:text-right flex-shrink-0 ml-14 sm:ml-0">
                            <div className="font-semibold text-emerald-700 text-sm">
                              {formatPrice(
                                booking.babysitterPayout ?? 0,
                                viewerCurrency,
                                true,
                                exchangeRate
                              )}
                            </div>
                            <Badge
                              className={
                                booking.status === "confirmed"
                                  ? "bg-emerald-100 text-emerald-800 text-xs"
                                  : booking.status === "completed"
                                    ? "bg-blue-100 text-blue-800 text-xs"
                                    : "bg-red-100 text-red-800 text-xs"
                              }
                            >
                              {booking.status}
                            </Badge>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </div>
            )}
            {pending.length === 0 && others.length === 0 && (
              <div className="text-center py-20">
                <Calendar className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
                <h3 className="text-lg font-semibold mb-2">
                  No job requests yet
                </h3>
                <p className="text-muted-foreground">
                  Complete your profile to start receiving booking requests.
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}

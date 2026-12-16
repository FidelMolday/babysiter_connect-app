import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import DashboardLayout from "@/components/DashboardLayout";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  STATUS_CONFIG,
  groupBookingsByTab,
  TAB_GROUPS,
} from "@/lib/bookingStatus";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Calendar, Clock, DollarSign, MessageCircle } from "lucide-react";
import { formatPrice } from "@/lib/utils";
import { detectUserCurrency, getExchangeRate } from "@/lib/currency";

export default function BookingHistory() {
  const { isAuthenticated, user } = useAuth();
  const [, navigate] = useLocation();
  const [filter, setFilter] = useState("active");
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
  const role = user?.appRole === "babysitter" ? "babysitter" : "parent";
  const { data: bookings, isLoading } = trpc.bookings.list.useQuery(
    { role },
    { enabled: isAuthenticated }
  );
  const grouped = groupBookingsByTab(bookings ?? []);

  return (
    <DashboardLayout>
      <div className="container py-8 max-w-3xl">
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-2xl font-bold">My Bookings</h1>
          {role === "parent" && (
            <Button onClick={() => navigate("/search")} size="sm">
              Find Babysitter
            </Button>
          )}
        </div>
        <Tabs value={filter} onValueChange={setFilter} className="mb-6">
          <TabsList className="overflow-x-auto flex-nowrap w-full justify-start">
            {TAB_GROUPS.map(tab => (
              <TabsTrigger key={tab.value} value={tab.value}>
                {tab.label}
              </TabsTrigger>
            ))}
          </TabsList>
          {(["active", "past", "cancelled"] as const).map(tabVal => (
            <TabsContent key={tabVal} value={tabVal}>
              {isLoading ? (
                <div className="space-y-3">
                  {[1, 2, 3].map(i => (
                    <div
                      key={i}
                      className="h-24 bg-muted rounded-xl animate-pulse"
                    />
                  ))}
                </div>
              ) : grouped[tabVal].length === 0 ? (
                <div className="text-center py-16">
                  <Calendar className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
                  <h3 className="text-lg font-semibold mb-2">
                    No bookings found
                  </h3>
                  <p className="text-muted-foreground">
                    No {tabVal} bookings yet.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {grouped[tabVal].map(booking => {
                    const cfg = STATUS_CONFIG[booking.status ?? "pending"];
                    return (
                      <Card
                        key={booking.id}
                        className="hover:shadow-md transition-shadow cursor-pointer"
                        onClick={() => navigate(`/bookings/${booking.id}`)}
                      >
                        <CardContent className="p-4">
                          <div className="flex items-center gap-4">
                            <Avatar className="w-12 h-12">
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
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-semibold">
                                  {booking.otherUser?.name}
                                </span>
                                <Badge className={cfg.color}>{cfg.label}</Badge>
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
                                ) : booking.bookingType === "monthly" ? (
                                  <span className="flex items-center gap-1">
                                    <Calendar className="w-3.5 h-3.5" />
                                    {booking.endDate
                                      ? `– ${new Date(booking.endDate).toLocaleDateString()}`
                                      : "Monthly"}
                                  </span>
                                ) : (
                                  <span className="flex items-center gap-1">
                                    <Calendar className="w-3.5 h-3.5" />
                                    Full Day
                                  </span>
                                )}
                                <Badge
                                  variant="outline"
                                  className="text-[10px] capitalize"
                                >
                                  {booking.bookingType ?? "hourly"}
                                </Badge>
                                <span className="flex items-center gap-1">
                                  <DollarSign className="w-3.5 h-3.5" />
                                  {formatPrice(
                                    booking.totalAmount ?? 0,
                                    viewerCurrency,
                                    true,
                                    exchangeRate
                                  )}
                                </span>
                              </div>
                            </div>
                            {["confirmed", "completed"].includes(
                              booking.status ?? ""
                            ) && (
                              <Button
                                variant="outline"
                                size="sm"
                                className="gap-1.5 flex-shrink-0"
                                onClick={e => {
                                  e.stopPropagation();
                                  navigate(`/chat/${booking.id}`);
                                }}
                              >
                                <MessageCircle className="w-4 h-4" />
                                Chat
                              </Button>
                            )}
                          </div>
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              )}
            </TabsContent>
          ))}
        </Tabs>
      </div>
    </DashboardLayout>
  );
}

import { useEffect } from "react";
import { useLocation, Link } from "wouter";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from "recharts";
import AdminLayout from "@/components/AdminLayout";
import {
  Tooltip as ShadcnTooltip,
  TooltipTrigger,
  TooltipContent,
} from "@/components/ui/tooltip";
import {
  Loader2,
  Users,
  CalendarDays,
  ShieldCheck,
  Banknote,
  CheckCircle,
  Mail,
  XCircle,
  TrendingUp,
  LifeBuoy,
  BarChart3,
  AlertTriangle,
  Activity,
  Clock,
  TrendingDown,
  Star,
  Shield,
  Megaphone,
  Smartphone,
  CreditCard,
} from "lucide-react";
import { toast } from "sonner";
import SEOHead from "@/components/SEOHead";

export default function AdminDashboard() {
  const { user, loading } = useAuth();
  const [, navigate] = useLocation();

  useEffect(() => {
    if (!loading && user?.role !== "admin") navigate("/");
  }, [user, loading]);

  const stats = trpc.admin.stats.useQuery();
  const revenue = trpc.admin.getRevenueStats.useQuery();
  const emailStats = trpc.admin.getEmailStats.useQuery();
  const recentBookings = trpc.admin.listBookings.useQuery({ limit: 10 });
  const pendingVerifications = trpc.admin.listVerifications.useQuery();
  const disputes = trpc.admin.listDisputes.useQuery();
  const payoutFailures = trpc.admin.listPayoutFailures.useQuery();
  const staleTickets = trpc.admin.listStaleTickets.useQuery();
  const incompleteSitters = trpc.admin.getIncompleteSitters.useQuery();
  const incompleteOnboarding = trpc.admin.getIncompleteOnboarding.useQuery();
  const utils = trpc.useUtils();
  const sendReminders = trpc.admin.remindIncompleteSitters.useMutation({
    onSuccess: (data) => {
      toast.success(`Reminder emails sent to ${data.sent} sitters!`);
      incompleteSitters.refetch();
    },
    onError: (err) => toast.error(err.message),
  });

  const sendOnboardingReminders = trpc.admin.remindIncompleteOnboarding.useMutation({
    onSuccess: (data) => {
      toast.success(`Onboarding reminder emails sent to ${data.sent} users!`);
      incompleteOnboarding.refetch();
    },
    onError: (err) => toast.error(err.message),
  });
  const processPayout = trpc.admin.processManualPayout.useMutation({
    onSuccess: () => {
      toast.success("Payout marked as paid!");
      utils.admin.listPayoutFailures.invalidate();
    },
    onError: err => toast.error(err.message),
  });
  const kenyaPayouts = trpc.admin.listKenyaPayouts.useQuery();
  const retryPayout = trpc.admin.retryPayout.useMutation({
    onSuccess: () => {
      toast.success("Payout retry initiated!");
      utils.admin.listKenyaPayouts.invalidate();
    },
    onError: err => toast.error(err.message),
  });
  const babysitterReliability = trpc.admin.getBabysitterReliability.useQuery();
  const logs = trpc.admin.getSystemLogs.useQuery(undefined, {
    enabled: !!user && user.role === "admin",
  });

  if (loading || !user || user.role !== "admin") {
    return null; // or redirect
  }

  if (
    stats.isLoading ||
    revenue.isLoading ||
    emailStats.isLoading ||
    recentBookings.isLoading ||
    pendingVerifications.isLoading ||
    disputes.isLoading ||
    staleTickets.isLoading ||
    logs.isLoading
  ) {
    return (
      <AdminLayout>
        <SEOHead noindex />
        <div className="container py-12 flex justify-center">
          <Loader2 className="w-8 h-8 animate-spin" />
        </div>
      </AdminLayout>
    );
  }

  const recentPendingVerifications =
    pendingVerifications.data?.slice(0, 3) || [];
  const hasActionRequired =
    recentPendingVerifications.length > 0 ||
    (staleTickets.data?.length ?? 0) > 0;
  const systemLogs = logs.data?.logs || [];

  return (
    <AdminLayout>
      <SEOHead noindex />
      <div className="container py-6 sm:py-8 space-y-6 sm:space-y-8">
        <div className="mb-6 sm:mb-8">
          <h1 className="text-2xl sm:text-3xl font-bold">
            Admin Operations Center
          </h1>
          <p className="text-muted-foreground mt-1">
            Platform overview and management
          </p>
        </div>

        {/* Quick Navigation to Key Admin Sections */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6 sm:mb-8">
          <Link href="/admin/users">
            <Card className="hover:shadow-lg transition-shadow cursor-pointer border-blue-200 hover:border-blue-400">
              <CardContent className="p-5">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-blue-50 flex items-center justify-center text-blue-600">
                    <Users className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-sm text-muted-foreground">
                      Manage Users
                    </div>
                    <div className="text-lg font-bold">
                      {stats.data?.totalUsers ?? 0}
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </Link>

          <Link href="/admin/verifications">
            <Card className="hover:shadow-lg transition-shadow cursor-pointer border-amber-200 hover:border-amber-400">
              <CardContent className="p-5">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-amber-50 flex items-center justify-center text-amber-600">
                    <ShieldCheck className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-sm text-muted-foreground">
                      Verifications
                    </div>
                    <div className="text-lg font-bold">
                      {pendingVerifications.data?.length ?? 0}
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </Link>

          <Link href="/admin/support">
            <Card className="hover:shadow-lg transition-shadow cursor-pointer border-purple-200 hover:border-purple-400">
              <CardContent className="p-5">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-purple-50 flex items-center justify-center text-purple-600">
                    <LifeBuoy className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-sm text-muted-foreground">
                      Support Tickets
                    </div>
                    <div className="text-lg font-bold">
                      {staleTickets.data?.length ?? 0}
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </Link>

          <Link href="/admin/bookings">
            <Card className="hover:shadow-lg transition-shadow cursor-pointer border-emerald-200 hover:border-emerald-400">
              <CardContent className="p-5">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-emerald-50 flex items-center justify-center text-emerald-600">
                    <CalendarDays className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-sm text-muted-foreground">
                      All Bookings
                    </div>
                    <div className="text-lg font-bold">
                      {stats.data?.totalBookings ?? 0}
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </Link>

          <Link href="/admin/announcements">
            <Card className="hover:shadow-lg transition-shadow cursor-pointer border-rose-200 hover:border-rose-400">
              <CardContent className="p-5">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-rose-50 flex items-center justify-center text-rose-600">
                    <Megaphone className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-sm text-muted-foreground">
                      Announcements
                    </div>
                    <div className="text-lg font-bold">Send</div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </Link>
        </div>

        {/* Action Required Widget - Pending Actions */}
        {hasActionRequired && (
          <Card className="border-amber-300 bg-amber-50/50">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-amber-800">
                <AlertTriangle className="h-5 w-5" />
                Action Required
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {recentPendingVerifications.length > 0 && (
                <div>
                  <h3 className="text-sm font-semibold mb-2">
                    Recent Pending Verifications
                  </h3>
                  <div className="space-y-2">
                    {recentPendingVerifications.map((v: any) => (
                      <div
                        key={v.id}
                        className="flex items-center justify-between bg-white p-3 rounded-lg border"
                      >
                        <div className="flex items-center gap-3">
                          <ShieldCheck className="h-4 w-4 text-amber-600" />
                          <div>
                            <p className="text-sm font-medium">
                              {v.user?.name || "Unknown"}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {v.user?.email}
                            </p>
                          </div>
                        </div>
                        <Link href="/admin/verifications">
                          <Badge variant="outline" className="cursor-pointer">
                            Review
                          </Badge>
                        </Link>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {staleTickets.data && staleTickets.data.length > 0 && (
                <div>
                  <h3 className="text-sm font-semibold mb-2">
                    Stale Support Tickets ({"\u003e"}24h)
                  </h3>
                  <div className="space-y-2">
                    {staleTickets.data.slice(0, 3).map((ticket: any) => (
                      <div
                        key={ticket.id}
                        className="flex items-center justify-between bg-white p-3 rounded-lg border"
                      >
                        <div className="flex items-center gap-3">
                          <Clock className="h-4 w-4 text-red-600" />
                          <div>
                            <p className="text-sm font-medium">
                              {ticket.subject}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              Status: {ticket.status}
                            </p>
                          </div>
                        </div>
                        <Link href="/admin/support">
                          <Badge variant="outline" className="cursor-pointer">
                            Respond
                          </Badge>
                        </Link>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {/* Stats */}
        <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <Card className="animate-in slide-in-from-left-5 duration-500">
            <CardContent className="p-5">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-blue-50 flex items-center justify-center text-blue-600">
                  <Users className="h-5 w-5" />
                </div>
                <div>
                  <div className="text-sm text-muted-foreground">
                    Total Users
                  </div>
                  <div className="text-2xl font-bold">
                    {stats.data?.totalUsers ?? 0}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card className="animate-in slide-in-from-left-10 duration-500 delay-75">
            <CardContent className="p-5">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-emerald-50 flex items-center justify-center text-emerald-600">
                  <CalendarDays className="h-5 w-5" />
                </div>
                <div>
                  <div className="text-sm text-muted-foreground">
                    Total Bookings
                  </div>
                  <div className="text-2xl font-bold">
                    {stats.data?.totalBookings ?? 0}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card className="animate-in slide-in-from-left-15 duration-500 delay-100">
            <CardContent className="p-5">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-amber-50 flex items-center justify-center text-amber-600">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <div>
                  <div className="text-sm text-muted-foreground">
                    Pending Verifications
                  </div>
                  <div className="text-2xl font-bold">
                    {pendingVerifications.data?.length ?? 0}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card className="animate-in slide-in-from-left-20 duration-500 delay-150">
            <CardContent className="p-5">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-emerald-50 flex items-center justify-center text-emerald-700">
                  <Banknote className="h-5 w-5" />
                </div>
                <div>
                  <div className="text-sm text-muted-foreground">
                    All-time Revenue
                  </div>
                  <div className="text-2xl font-bold text-emerald-700">
                    ${Number(revenue.data?.allTime ?? 0).toFixed(2)}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Incomplete Sitters Widget */}
        <Card className="border-orange-200">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-orange-600" />
              Incomplete Sitters
              {incompleteSitters.data && incompleteSitters.data.incompleteCount > 0 && (
                <Badge variant="destructive">{incompleteSitters.data.incompleteCount}</Badge>
              )}
            </CardTitle>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                className="border-orange-300 text-orange-700 hover:bg-orange-50"
                onClick={() => incompleteSitters.refetch()}
              >
                Refresh
              </Button>
              <Button
                size="sm"
                className="bg-orange-600 hover:bg-orange-700 text-white"
                disabled={!incompleteSitters.data?.incompleteCount || sendReminders.isPending}
                onClick={() => {
                  if (confirm(`Send reminder emails to ${incompleteSitters.data?.incompleteCount} sitters?`)) {
                    sendReminders.mutate(undefined);
                  }
                }}
              >
                {sendReminders.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-1" />
                ) : null}
                Send Reminder Emails
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {incompleteSitters.isLoading ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                Loading...
              </div>
            ) : incompleteSitters.data ? (
              <div className="space-y-3">
                <p className="text-sm text-muted-foreground">
                  <strong>{incompleteSitters.data.incompleteCount}</strong> of{" "}
                  {incompleteSitters.data.total} verified sitters have incomplete profiles
                  and won't appear in search results.
                </p>
                {Object.keys(incompleteSitters.data.missingBreakdown).length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {Object.entries(incompleteSitters.data.missingBreakdown).map(([field, count]) => (
                      <Badge
                        key={field}
                        variant="outline"
                        className="bg-orange-50 text-orange-700 border-orange-200 px-3 py-1"
                      >
                        {field}: {count}
                      </Badge>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">Failed to load data.</p>
            )}
          </CardContent>
        </Card>

        {/* Incomplete Onboarding Widget */}
        <Card className="border-sky-200">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <Users className="h-5 w-5 text-sky-600" />
              Babysitters Who Never Finished Onboarding
              {incompleteOnboarding.data && incompleteOnboarding.data.total > 0 && (
                <Badge variant="secondary">{incompleteOnboarding.data.total}</Badge>
              )}
            </CardTitle>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                className="border-sky-300 text-sky-700 hover:bg-sky-50"
                onClick={() => incompleteOnboarding.refetch()}
              >
                Refresh
              </Button>
              <Button
                size="sm"
                className="bg-sky-600 hover:bg-sky-700 text-white"
                disabled={!incompleteOnboarding.data?.total || sendOnboardingReminders.isPending}
                onClick={() => {
                  if (confirm(`Send onboarding reminder emails to ${incompleteOnboarding.data?.total} users?`)) {
                    sendOnboardingReminders.mutate(undefined);
                  }
                }}
              >
                {sendOnboardingReminders.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-1" />
                ) : null}
                Send Reminder Emails
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {incompleteOnboarding.isLoading ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                Loading...
              </div>
            ) : incompleteOnboarding.data ? (
              <div className="space-y-3">
                <p className="text-sm text-muted-foreground">
                  <strong>{incompleteOnboarding.data.total}</strong> users registered as
                  babysitters but never completed the onboarding flow.
                </p>
                <div className="flex flex-wrap gap-2">
                  <Badge variant="outline" className="bg-red-50 text-red-700 border-red-200 px-3 py-1">
                    No profile created: {incompleteOnboarding.data.noProfile}
                  </Badge>
                  <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-200 px-3 py-1">
                    Started but not finished: {incompleteOnboarding.data.hasProfile}
                  </Badge>
                </div>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">Failed to load data.</p>
            )}
          </CardContent>
        </Card>

        {/* Disputed Bookings Widget */}
        <Card className="border-purple-200">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-purple-600" />
              Disputed Bookings
              {disputes.data && disputes.data.length > 0 && (
                <Badge variant="destructive">{disputes.data.length}</Badge>
              )}
            </CardTitle>
            <Link href="/admin/bookings">
              <Badge variant="outline" className="cursor-pointer">
                View All
              </Badge>
            </Link>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            {disputes.data && disputes.data.length > 0 ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>ID</TableHead>
                    <TableHead>Parent</TableHead>
                    <TableHead>Babysitter</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Reason</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {disputes.data.slice(0, 5).map((d: any) => (
                    <TableRow
                      key={d.id}
                      className="cursor-pointer hover:bg-muted/50"
                      onClick={() => navigate(`/admin/disputes/${d.id}`)}
                    >
                      <TableCell>#{d.id}</TableCell>
                      <TableCell>{d.parent?.name ?? "Unknown"}</TableCell>
                      <TableCell>{d.babysitter?.name ?? "Unknown"}</TableCell>
                      <TableCell>
                        {new Date(d.sessionDate).toLocaleDateString()}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground max-w-xs truncate">
                        {d.cancellationReason || "No reason provided"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <p className="text-sm text-muted-foreground text-center py-4">
                No disputed bookings
              </p>
            )}
          </CardContent>
        </Card>

        {/* Payout Failure Alerts */}
        <Card className="border-red-200">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <TrendingDown className="h-5 w-5 text-red-600" />
              Payout Alerts
              {payoutFailures.data && payoutFailures.data.length > 0 && (
                <Badge variant="destructive">
                  {payoutFailures.data.length}
                </Badge>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            {payoutFailures.data && payoutFailures.data.length > 0 ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Booking ID</TableHead>
                    <TableHead>Babysitter</TableHead>
                    <TableHead>Amount</TableHead>
                    <TableHead>Method</TableHead>
                    <TableHead>Completed Date</TableHead>
                    <TableHead>Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {payoutFailures.data.slice(0, 10).map((p: any) => {
                    const isManual = ["manual", "mpesa"].includes(
                      p.payoutMethod
                    );
                    const isBankTransfer = p.payoutMethod === "bank_transfer";
                    const rate = p.kesRate ?? 130;
                    const isKes = p.currency === "KES";
                    const payoutNum = Number(p.babysitterPayout ?? 0);
                    const displayAmount = isKes
                      ? `Ksh ${payoutNum.toLocaleString()}`
                      : `~Ksh ${(payoutNum * rate).toLocaleString()}`;
                    return (
                      <TableRow key={p.id}>
                        <TableCell>#{p.id}</TableCell>
                        <TableCell>{p.babysitter?.name ?? "Unknown"}</TableCell>
                        <TableCell>
                          {isManual
                            ? displayAmount
                            : `$${payoutNum.toFixed(2)}`}
                        </TableCell>
                        <TableCell>
                          {isManual ? (
                            isBankTransfer ? (
                              <span className="flex items-center gap-1 text-sm">
                                <CreditCard className="w-3.5 h-3.5" />
                                Bank Transfer{" "}
                                {p.payoutDetails?.bankName
                                  ? `(${p.payoutDetails.bankName})`
                                  : ""}
                              </span>
                            ) : (
                              <span className="flex items-center gap-1 text-sm">
                                <Smartphone className="w-3.5 h-3.5" />
                                M-Pesa{" "}
                                {p.payoutDetails?.phone
                                  ? `(${p.payoutDetails.phone})`
                                  : ""}
                              </span>
                            )
                          ) : (
                            <span className="flex items-center gap-1 text-sm text-muted-foreground">
                              <CreditCard className="w-3.5 h-3.5" />
                              Stripe
                            </span>
                          )}
                        </TableCell>
                        <TableCell>
                          {p.completedAt
                            ? new Date(p.completedAt).toLocaleDateString()
                            : "N/A"}
                        </TableCell>
                        <TableCell>
                          {isManual ? (
                            <Button
                              size="sm"
                              variant="outline"
                              className="text-emerald-700 border-emerald-300 hover:bg-emerald-50"
                              onClick={() => {
                                if (
                                  confirm(
                                    `Mark booking #${p.id} (${displayAmount}) as paid?`
                                  )
                                ) {
                                  processPayout.mutate({ bookingId: p.id });
                                }
                              }}
                              disabled={processPayout.isPending}
                            >
                              Mark as Paid
                            </Button>
                          ) : (
                            <Badge variant="outline" className="text-red-600">
                              Pending
                            </Badge>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            ) : (
              <p className="text-sm text-muted-foreground text-center py-4">
                No payout issues
              </p>
            )}
          </CardContent>
        </Card>

        {/* Kenya Payout Queue */}
        <Card className="border-amber-200">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <Smartphone className="h-5 w-5 text-amber-600" />
              Kenya M-Pesa Payout Queue
              {kenyaPayouts.data && kenyaPayouts.data.length > 0 && (
                <Badge variant="outline" className="text-amber-700 bg-amber-50">
                  {kenyaPayouts.data.length}
                </Badge>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            {kenyaPayouts.data && kenyaPayouts.data.length > 0 ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Booking</TableHead>
                    <TableHead>Amount (KES)</TableHead>
                    <TableHead>Phone</TableHead>
                    <TableHead>FX Rate</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Created</TableHead>
                    <TableHead>Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {kenyaPayouts.data.slice(0, 20).map((entry: any) => (
                    <TableRow key={entry.id}>
                      <TableCell>#{entry.bookingId}</TableCell>
                      <TableCell>
                        KES {Number(entry.amountKes).toLocaleString()}
                      </TableCell>
                      <TableCell className="font-mono text-sm">
                        {entry.mpesaPhone
                          ? entry.mpesaPhone.slice(0, 3) +
                            "***" +
                            entry.mpesaPhone.slice(-3)
                          : "—"}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {entry.fxRateUsed
                          ? `${Number(entry.fxRateUsed).toFixed(2)}`
                          : "1.00"}
                      </TableCell>
                      <TableCell>
                        {entry.status === "failed" && entry.failureReason ? (
                          <ShadcnTooltip>
                            <TooltipTrigger asChild>
                              <Badge
                                variant="destructive"
                                className="cursor-help"
                              >
                                {entry.status}
                              </Badge>
                            </TooltipTrigger>
                            <TooltipContent side="top" className="max-w-xs">
                              <p className="text-xs">{entry.failureReason}</p>
                            </TooltipContent>
                          </ShadcnTooltip>
                        ) : (
                          <Badge
                            variant={
                              entry.status === "completed"
                                ? "default"
                                : entry.status === "processing"
                                  ? "secondary"
                                  : "outline"
                            }
                            className={
                              entry.status === "completed"
                                ? "bg-emerald-100 text-emerald-800"
                                : entry.status === "processing"
                                  ? "bg-blue-100 text-blue-800"
                                  : ""
                            }
                          >
                            {entry.status}
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {entry.createdAt
                          ? new Date(entry.createdAt).toLocaleDateString()
                          : "—"}
                      </TableCell>
                      <TableCell>
                        {entry.status === "failed" ? (
                          <Button
                            size="sm"
                            variant="outline"
                            className="text-red-700 border-red-300 hover:bg-red-50"
                            onClick={() => {
                              if (
                                confirm(
                                  `Retry payout KES ${Number(entry.amountKes).toLocaleString()} for booking #${entry.bookingId}?`
                                )
                              ) {
                                retryPayout.mutate({ payoutQueueId: entry.id });
                              }
                            }}
                            disabled={retryPayout.isPending}
                          >
                            Retry
                          </Button>
                        ) : entry.status === "completed" ? (
                          <span className="text-xs text-muted-foreground">
                            {entry.paidAt
                              ? new Date(entry.paidAt).toLocaleDateString()
                              : "Paid"}
                          </span>
                        ) : entry.status === "processing" ? (
                          <span className="text-xs text-muted-foreground">
                            In progress...
                          </span>
                        ) : (
                          <span className="text-xs text-muted-foreground">
                            Pending
                          </span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <p className="text-sm text-muted-foreground text-center py-4">
                No Kenya payouts
              </p>
            )}
          </CardContent>
        </Card>

        {/* Babysitter Reliability Metrics */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Star className="h-5 w-5 text-amber-600" />
              Babysitter Reliability
            </CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            {babysitterReliability.data &&
            babysitterReliability.data.length > 0 ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Babysitter</TableHead>
                    <TableHead>Total Bookings</TableHead>
                    <TableHead>Cancelled by Babysitter</TableHead>
                    <TableHead>Cancelled by Parent</TableHead>
                    <TableHead>Reliability Score</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {babysitterReliability.data
                    .sort(
                      (a: any, b: any) =>
                        Number(b.reliability) - Number(a.reliability)
                    )
                    .slice(0, 10)
                    .map((b: any) => (
                      <TableRow key={b.userId}>
                        <TableCell className="font-medium">
                          {b.name || "Unknown"}
                        </TableCell>
                        <TableCell>{b.totalBookings}</TableCell>
                        <TableCell>
                          <span
                            className={
                              b.cancelledByBabysitter > 0 ? "text-red-600" : ""
                            }
                          >
                            {b.cancelledByBabysitter}
                          </span>
                        </TableCell>
                        <TableCell>{b.cancelledByParent}</TableCell>
                        <TableCell>
                          <Badge
                            variant={
                              Number(b.reliability) >= 90
                                ? "default"
                                : Number(b.reliability) >= 70
                                  ? "secondary"
                                  : "destructive"
                            }
                          >
                            {b.reliability}%
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                </TableBody>
              </Table>
            ) : (
              <p className="text-sm text-muted-foreground text-center py-4">
                No data available
              </p>
            )}
          </CardContent>
        </Card>

        {/* Email Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
          <Card className="animate-in slide-in-from-bottom-5 duration-500 delay-200">
            <CardContent className="p-5">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-emerald-50 flex items-center justify-center text-emerald-600">
                  <CheckCircle className="h-5 w-5" />
                </div>
                <div>
                  <div className="text-sm text-muted-foreground">
                    Verified Emails
                  </div>
                  <div className="text-2xl font-bold text-emerald-600">
                    {emailStats.data?.verified ?? 0}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card className="animate-in slide-in-from-bottom-10 duration-500 delay-300">
            <CardContent className="p-5">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-amber-50 flex items-center justify-center text-amber-600">
                  <Mail className="h-5 w-5" />
                </div>
                <div>
                  <div className="text-sm text-muted-foreground">
                    Pending Verification
                  </div>
                  <div className="text-2xl font-bold text-amber-600">
                    {emailStats.data?.pending ?? 0}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card className="animate-in slide-in-from-bottom-15 duration-500 delay-400">
            <CardContent className="p-5">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-red-50 flex items-center justify-center text-red-600">
                  <XCircle className="h-5 w-5" />
                </div>
                <div>
                  <div className="text-sm text-muted-foreground">
                    Unverified
                  </div>
                  <div className="text-2xl font-bold text-red-600">
                    {emailStats.data?.unverified ?? 0}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Revenue Analytics */}
        <div className="grid lg:grid-cols-3 gap-6">
          <Card className="lg:col-span-2 animate-in slide-in-from-bottom-20 duration-700 delay-500">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-primary" />
                Revenue Last 6 Months
              </CardTitle>
              <Badge variant="outline" className="font-normal">
                Monthly Earnings
              </Badge>
            </CardHeader>
            <CardContent>
              <div className="h-[240px] w-full mt-4">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={revenue.data?.byMonth ?? []}>
                    <XAxis
                      dataKey="month"
                      tick={{ fontSize: 12, fill: "#64748b" }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 12, fill: "#64748b" }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v: number) => `$${v}`}
                    />
                    <Tooltip
                      cursor={{ fill: "rgba(0,0,0,0.05)" }}
                      contentStyle={{
                        borderRadius: "8px",
                        border: "none",
                        boxShadow: "0 4px 12px rgba(0,0,0,0.1)",
                      }}
                      formatter={(v: number) => [`$${v.toFixed(2)}`, "Revenue"]}
                    />
                    <Bar dataKey="revenue" fill="#2563EB" radius={[4, 4, 0, 0]}>
                      {revenue.data?.byMonth.map(
                        (entry: any, index: number) => (
                          <Cell
                            key={`cell-${index}`}
                            fill={
                              index === revenue.data.byMonth.length - 1
                                ? "#059669"
                                : "#3b82f6"
                            }
                          />
                        )
                      )}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>

          <div className="space-y-6">
            <Card className="animate-in slide-in-from-right-5 duration-500 delay-700">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  Revenue This Month
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold text-emerald-600">
                  ${Number(revenue.data?.thisMonth ?? 0).toFixed(2)}
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  Platform fee earnings
                </p>
              </CardContent>
            </Card>

            <Card className="animate-in slide-in-from-right-10 duration-500 delay-800">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  Avg. Fee / Booking
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold">
                  $
                  {stats.data?.completedBookings
                    ? (
                        Number(revenue.data?.allTime ?? 0) /
                        stats.data.completedBookings
                      ).toFixed(2)
                    : "0.00"}
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  Based on {stats.data?.completedBookings ?? 0} completed
                  bookings
                </p>
              </CardContent>
            </Card>
          </div>
        </div>

        {/* Recent Bookings Table */}
        <Card>
          <CardHeader>
            <CardTitle>Recent Bookings</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Booking ID</TableHead>
                  <TableHead>Parent</TableHead>
                  <TableHead>Babysitter</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {recentBookings.data?.data?.map((b: any) => (
                  <TableRow key={b.id}>
                    <TableCell>#{b.id}</TableCell>
                    <TableCell>{b.parent?.name ?? "Unknown"}</TableCell>
                    <TableCell>{b.babysitter?.name ?? "Unknown"}</TableCell>
                    <TableCell>${Number(b.totalAmount).toFixed(2)}</TableCell>
                    <TableCell>
                      <Badge>{b.status}</Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        {/* Enhanced System Health Logs */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <Activity className="w-4 h-4" />
              System Health Logs
            </CardTitle>
            <Badge variant="outline" className="text-xs">
              Last 50 lines
            </Badge>
          </CardHeader>
          <CardContent>
            <div className="bg-muted p-4 rounded-md overflow-auto h-60 font-mono text-xs">
              {systemLogs && systemLogs.length > 0 ? (
                systemLogs.map((log: string, index: number) => (
                  <div
                    key={index}
                    className={`py-0.5 ${log.includes("[ERROR]") ? "text-red-600" : log.includes("[WARN]") ? "text-amber-600" : "text-foreground"}`}
                  >
                    {log}
                  </div>
                ))
              ) : (
                <div className="text-muted-foreground text-center py-4">
                  No system logs available
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </AdminLayout>
  );
}

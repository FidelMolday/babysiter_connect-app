import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import DashboardLayout from "@/components/DashboardLayout";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import {
  DollarSign,
  Download,
  TrendingUp,
  Calendar,
  Clock,
  CreditCard,
  ExternalLink,
  CheckCircle2,
  Smartphone,
  ShieldCheck,
  AlertTriangle,
  RefreshCw,
  X,
} from "lucide-react";
import { formatPrice } from "@/lib/utils";
import { detectUserCurrency, getExchangeRate } from "@/lib/currency";
import BabysitterPayoutGuide from "@/components/BabysitterPayoutGuide";
import SEOHead from "@/components/SEOHead";

export default function BabysitterEarnings() {
  const { isAuthenticated } = useAuth();
  const [, navigate] = useLocation();
  const [dateRange, setDateRange] = useState<{
    startDate: string;
    endDate: string;
  }>({ startDate: "", endDate: "" });
  const queryInput =
    dateRange.startDate || dateRange.endDate ? dateRange : undefined;
  const {
    data: earnings,
    isLoading,
    isError,
    error,
    refetch,
  } = trpc.babysitters.earnings.useQuery(queryInput, {
    enabled: isAuthenticated,
  });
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

  const isKenyan = earnings?.country === "Kenya";

  const setupPayouts = trpc.payments.getConnectOnboardingLink.useMutation({
    onSuccess: data => {
      if (data.url) window.location.href = data.url;
    },
    onError: err => toast.error(err.message),
  });

  const getDashboardLink = trpc.payments.getStripeDashboardLink.useMutation({
    onSuccess: data => {
      if (data.url) window.location.href = data.url;
    },
    onError: err => toast.error(err.message),
  });

  const handleExportCSV = () => {
    if (!earnings?.bookings?.length) {
      toast.error("No data to export");
      return;
    }
    const rows = [
      [
        "Date",
        "Parent",
        "Type",
        "Hours",
        "Gross Amount",
        "Platform Fee",
        "Payout",
        "Status",
      ],
      ...earnings.bookings.map(b => [
        new Date(b.sessionDate).toLocaleDateString(),
        b.parentName ?? "N/A",
        b.bookingType ?? "N/A",
        String(b.totalHours ?? 0),
        String(Number(b.grossAmount ?? 0).toFixed(2)),
        String(Number(b.platformFee ?? 0).toFixed(2)),
        String(Number(b.babysitterPayout ?? 0).toFixed(2)),
        b.status ?? "",
      ]),
    ];
    const escape = (v: string) =>
      /[,"\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
    const csv = rows.map(r => r.map(escape).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const range = dateRange.startDate
      ? `_${dateRange.startDate}_to_${dateRange.endDate || "now"}`
      : "";
    a.download = `earnings${range}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Exported ${earnings.bookings.length} rows`);
  };

  const mpesaPhoneDisplay = earnings?.mpesaPhone ?? null;

  return (
    <DashboardLayout role="babysitter">
      <SEOHead noindex />
      <div className="container py-8 max-w-3xl">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-6">
          <h1 className="text-xl sm:text-2xl font-bold flex items-center gap-2">
            <DollarSign className="w-6 h-6 text-primary" />
            Earnings
          </h1>
          <Button
            variant="outline"
            size="sm"
            className="gap-2 w-full sm:w-auto"
            onClick={handleExportCSV}
          >
            <Download className="w-4 h-4" />
            Export CSV
          </Button>
        </div>
        {/* Date Range Filter */}
        <div className="flex flex-wrap items-end gap-3 mb-6">
          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">From</Label>
            <Input
              type="date"
              value={dateRange.startDate}
              onChange={e =>
                setDateRange(prev => ({ ...prev, startDate: e.target.value }))
              }
              className="h-9 w-40 text-sm"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">To</Label>
            <Input
              type="date"
              value={dateRange.endDate}
              onChange={e =>
                setDateRange(prev => ({ ...prev, endDate: e.target.value }))
              }
              className="h-9 w-40 text-sm"
            />
          </div>
          {(dateRange.startDate || dateRange.endDate) && (
            <Button
              variant="ghost"
              size="sm"
              className="h-9 gap-1 text-xs"
              onClick={() => setDateRange({ startDate: "", endDate: "" })}
            >
              <X className="w-3 h-3" />
              Clear
            </Button>
          )}
        </div>
        {isError ? (
          <Card className="border-red-200 bg-red-50">
            <CardContent className="p-6 text-center">
              <AlertTriangle className="w-10 h-10 text-red-400 mx-auto mb-3" />
              <h3 className="text-lg font-semibold text-red-800 mb-1">
                Failed to load earnings
              </h3>
              <p className="text-sm text-red-600 mb-4">
                {error?.message ?? "Something went wrong. Please try again."}
              </p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => refetch()}
                className="gap-2"
              >
                <RefreshCw className="w-4 h-4" />
                Retry
              </Button>
            </CardContent>
          </Card>
        ) : isLoading ? (
          <div className="space-y-4">
            {[1, 2, 3].map(i => (
              <div key={i} className="h-24 bg-muted rounded-xl animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="space-y-6">
            {/* Payout Setup Card */}
            {isKenyan ? (
              !earnings?.payoutMethod ||
              earnings.payoutMethod === "stripe_connect" ? (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-lg font-semibold">
                      Set Up Payout Method
                    </h2>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          navigate(
                            "/babysitter-dashboard/payout-settings" +
                              (mpesaPhoneDisplay
                                ? "?phone=" +
                                  encodeURIComponent(mpesaPhoneDisplay)
                                : "")
                          )
                        }
                      >
                        <Smartphone className="w-4 h-4 mr-1" />
                        Verify M-Pesa
                      </Button>
                    </div>
                  </div>
                  <BabysitterPayoutGuide
                    onContinue={() => setupPayouts.mutate()}
                    loading={setupPayouts.isPending}
                  />
                </div>
              ) : earnings.payoutMethod === "bank_transfer" ? (
                earnings?.stripeConnectOnboarded ? (
                  <Card className="bg-emerald-50 border-emerald-200">
                    <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center gap-3">
                      <div className="flex items-center gap-3 text-emerald-800 flex-1">
                        <CreditCard className="w-5 h-5 flex-shrink-0" />
                        <div>
                          <span className="text-sm font-medium block">
                            Bank Transfer (Stripe Connect)
                          </span>
                          <span className="text-xs text-emerald-600">
                            Connected via Stripe
                          </span>
                        </div>
                      </div>
                      <div className="flex gap-2 w-full sm:w-auto">
                        <Button
                          variant="outline"
                          size="sm"
                          className="flex-1 sm:flex-none"
                          onClick={() => getDashboardLink.mutate()}
                          disabled={getDashboardLink.isPending}
                        >
                          {getDashboardLink.isPending
                            ? "Loading..."
                            : "View Dashboard"}
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            navigate("/babysitter-dashboard/profile")
                          }
                          className="text-emerald-700 hover:text-emerald-800 hover:bg-emerald-100 flex-1 sm:flex-none"
                        >
                          Update
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ) : (
                  <BabysitterPayoutGuide
                    onContinue={() => setupPayouts.mutate()}
                    loading={setupPayouts.isPending}
                  />
                )
              ) : (
                <Card className="bg-emerald-50 border-emerald-200">
                  <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center gap-3">
                    <div className="flex items-center gap-3 text-emerald-800 flex-1">
                      <Smartphone className="w-5 h-5 flex-shrink-0" />
                      <div>
                        <span className="text-sm font-medium block">
                          M-Pesa payout setup
                        </span>
                        <span className="text-xs text-emerald-600">
                          {mpesaPhoneDisplay ?? "Phone set"}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 w-full sm:w-auto">
                      {earnings?.mpesaVerified ? (
                        <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200 whitespace-nowrap">
                          <CheckCircle2 className="w-3 h-3 mr-1" /> Verified
                        </Badge>
                      ) : (
                        <Badge
                          variant="outline"
                          className="text-amber-700 border-amber-300 whitespace-nowrap"
                        >
                          Not Verified
                        </Badge>
                      )}
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-emerald-700 hover:text-emerald-800 hover:bg-emerald-100"
                        onClick={() =>
                          navigate(
                            "/babysitter-dashboard/payout-settings" +
                              (mpesaPhoneDisplay
                                ? "?phone=" +
                                  encodeURIComponent(mpesaPhoneDisplay)
                                : "")
                          )
                        }
                      >
                        {earnings?.mpesaVerified ? "Update" : "Verify Now"}
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              )
            ) : !earnings?.stripeConnectOnboarded ? (
              <Card className="border-primary/20 bg-primary/5">
                <CardHeader>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <CreditCard className="w-5 h-5 text-primary" />
                    Get Paid Faster
                  </CardTitle>
                  <CardDescription>
                    Connect your bank account via Stripe to receive payouts
                    automatically within 3 hours after each completed session.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <Button
                    className="w-full gap-2"
                    onClick={() => setupPayouts.mutate()}
                    disabled={setupPayouts.isPending}
                  >
                    {setupPayouts.isPending
                      ? "Preparing..."
                      : "Set Up Payouts (Stripe Connect)"}
                    <ExternalLink className="w-4 h-4" />
                  </Button>
                </CardContent>
              </Card>
            ) : (
              <Card className="bg-emerald-50 border-emerald-200">
                <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center gap-3">
                  <div className="flex items-center gap-3 text-emerald-800 flex-1">
                    <CheckCircle2 className="w-5 h-5 flex-shrink-0" />
                    <span className="text-sm font-medium">
                      Bank account connected via Stripe Connect.
                    </span>
                  </div>
                  <div className="flex gap-2 w-full sm:w-auto">
                    <Button
                      variant="outline"
                      size="sm"
                      className="flex-1 sm:flex-none text-emerald-700 border-emerald-200 hover:bg-emerald-100"
                      onClick={() => getDashboardLink.mutate()}
                      disabled={getDashboardLink.isPending}
                    >
                      {getDashboardLink.isPending
                        ? "Loading..."
                        : "View Dashboard"}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="flex-1 sm:flex-none text-emerald-700 hover:text-emerald-800 hover:bg-emerald-100"
                      onClick={() => setupPayouts.mutate()}
                      disabled={setupPayouts.isPending}
                    >
                      Update
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Pending payout notice for Kenya */}
            {isKenyan &&
              ["manual", "mpesa", "bank_transfer"].includes(
                earnings?.payoutMethod ?? ""
              ) &&
              (earnings?.pendingPayout ?? 0) > 0 && (
                <Card className="bg-amber-50 border-amber-200">
                  <CardContent className="p-4 flex items-center gap-3 text-amber-800">
                    <ShieldCheck className="w-5 h-5" />
                    <div className="text-sm">
                      <span className="font-medium">
                        {formatPrice(
                          earnings!.pendingPayout,
                          viewerCurrency,
                          true,
                          exchangeRate
                        )}{" "}
                        pending
                      </span>
                      {" — "}Admin will send payout within 24 hours.
                    </div>
                  </CardContent>
                </Card>
              )}

            {/* Summary Cards */}
            <div className="grid sm:grid-cols-3 gap-4">
              <Card>
                <CardContent className="p-5">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-emerald-50 flex items-center justify-center">
                      <DollarSign className="w-5 h-5 text-emerald-600" />
                    </div>
                    <div>
                      <div className="text-sm text-muted-foreground">
                        Total Earned
                      </div>
                      <div className="text-2xl font-bold text-emerald-700">
                        {formatPrice(
                          Number(earnings?.totalEarnings ?? 0),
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
                      <Calendar className="w-5 h-5 text-blue-600" />
                    </div>
                    <div>
                      <div className="text-sm text-muted-foreground">
                        Sessions
                      </div>
                      <div className="text-2xl font-bold">
                        {earnings?.totalSessions ?? 0}
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-5">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-purple-50 flex items-center justify-center">
                      <Clock className="w-5 h-5 text-purple-600" />
                    </div>
                    <div>
                      <div className="text-sm text-muted-foreground">
                        Total Hours
                      </div>
                      <div className="text-2xl font-bold">
                        {Number(earnings?.totalHours ?? 0).toFixed(1)}
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Earnings Table */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <TrendingUp className="w-5 h-5 text-primary" />
                  Booking History
                </CardTitle>
              </CardHeader>
              <CardContent>
                {!earnings?.bookings || earnings.bookings.length === 0 ? (
                  <div className="text-center py-8">
                    <DollarSign className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
                    <p className="text-muted-foreground">
                      No completed sessions yet
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {earnings.bookings.map(b => (
                      <div
                        key={b.id}
                        className="flex items-center gap-4 p-3 rounded-lg border border-border"
                      >
                        <div className="flex-1 min-w-0">
                          <div className="font-medium text-sm">
                            {b.parentName ?? "Parent"}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {new Date(b.sessionDate).toLocaleDateString()} •{" "}
                            {b.bookingType === "hourly"
                              ? `${b.totalHours}hrs`
                              : b.bookingType === "daily"
                                ? "Full Day"
                                : `Monthly (${b.numberOfDays ?? 30} days)`}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="font-bold text-emerald-700">
                            {formatPrice(
                              Number(b.babysitterPayout ?? 0),
                              viewerCurrency,
                              true,
                              exchangeRate
                            )}
                          </div>
                          <Badge
                            className={
                              b.status === "completed"
                                ? "bg-emerald-100 text-emerald-800 text-xs"
                                : "bg-blue-100 text-blue-800 text-xs"
                            }
                          >
                            {b.status}
                          </Badge>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}

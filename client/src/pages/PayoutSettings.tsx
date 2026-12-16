import { useState, useEffect, useRef } from "react";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import {
  Smartphone,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  ArrowLeft,
  Lock,
} from "lucide-react";

const POLL_INTERVAL_MS = 3000;
const POLL_TIMEOUT_MS = 60000;

type VerifyStatus = "idle" | "sending" | "polling" | "verified" | "failed";

function getStatusMessage(
  status: VerifyStatus,
  errorType?: string
): string | null {
  if (status === "sending")
    return "Sending verification prompt to your phone...";
  if (status === "polling") return "Check your phone for an M-Pesa prompt";
  if (status === "failed") {
    if (errorType === "cancelled")
      return "Verification cancelled. Please try again.";
    if (errorType === "pin_blocked")
      return "M-Pesa PIN blocked. Please reset your PIN with Safaricom and try again.";
    if (errorType === "expired") return "The prompt expired. Please try again.";
    if (errorType === "unreachable")
      return "We could not reach your phone. Please check your phone is on and try again.";
    return "Verification failed. Please try again.";
  }
  return null;
}

interface PasswordDialogProps {
  open: boolean;
  onConfirm: (password: string) => void;
  onCancel: () => void;
  error?: string;
}

function PasswordDialog({
  open,
  onConfirm,
  onCancel,
  error,
}: PasswordDialogProps) {
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (!password) return;
    setSubmitting(true);
    await onConfirm(password);
    setSubmitting(false);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={v => {
        if (!v) onCancel();
      }}
    >
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Lock className="w-5 h-5" /> Confirm Password
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">
            Please enter your password to change your M-Pesa number.
          </p>
          <div>
            <Label>Password</Label>
            <Input
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder="Enter your password"
              className="mt-1"
              onKeyDown={e => {
                if (e.key === "Enter") handleSubmit();
              }}
            />
          </div>
          {error && <p className="text-sm text-red-600">{error}</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button onClick={handleSubmit} disabled={!password || submitting}>
            {submitting ? "Confirming..." : "Confirm"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function PayoutSettings() {
  const { user, isAuthenticated } = useAuth();
  const [location, navigate] = useLocation();

  const profileQuery = trpc.babysitters.myProfile.useQuery(undefined, {
    enabled: isAuthenticated,
  });
  const resetMpesa = trpc.babysitters.resetMpesaVerification.useMutation({
    onSuccess: () => {
      setShowPasswordDialog(false);
      setVerifyStatus("idle");
      setPhoneInput("");
      profileQuery.refetch();
      toast.success("M-Pesa number cleared. You can now verify a new number.");
    },
    onError: err => {
      setPasswordError(err.message);
    },
  });

  const [phoneInput, setPhoneInput] = useState("");
  const [verifyStatus, setVerifyStatus] = useState<VerifyStatus>("idle");
  const [errorType, setErrorType] = useState<string | undefined>();
  const [showPasswordDialog, setShowPasswordDialog] = useState(false);
  const [passwordError, setPasswordError] = useState("");
  const [autoTriggered, setAutoTriggered] = useState(false);

  const pollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pollStartRef = useRef<number>(0);
  const mountedRef = useRef(true);

  useEffect(() => {
    return () => {
      mountedRef.current = false;
      if (pollTimerRef.current) clearTimeout(pollTimerRef.current);
    };
  }, []);

  // Read phone from URL query param and auto-trigger verification
  useEffect(() => {
    const searchParams = new URLSearchParams(location.split("?")[1] || "");
    const phoneParam = searchParams.get("phone");
    if (phoneParam && !autoTriggered) {
      setPhoneInput(phoneParam);
      setAutoTriggered(true);
    }
  }, [location, autoTriggered]);

  // Auto-trigger verification when phone was passed via URL param
  useEffect(() => {
    if (autoTriggered && verifyStatus === "idle" && !mpesaVerified) {
      handleVerify();
    }
  }, [autoTriggered]);

  const profile = profileQuery.data?.profile;
  const isKenyan = profile?.country === "Kenya";
  const mpesaPhone = profile?.mpesaPhone as string | undefined;
  const mpesaVerified = Boolean(profile?.mpesaVerified);
  const mpesaVerifiedAt = profile?.mpesaVerifiedAt as string | undefined;

  const startPolling = () => {
    setVerifyStatus("polling");
    setErrorType(undefined);
    pollStartRef.current = Date.now();

    const poll = async () => {
      if (!mountedRef.current) return;

      const elapsed = Date.now() - pollStartRef.current;
      if (elapsed >= POLL_TIMEOUT_MS) {
        setVerifyStatus("failed");
        setErrorType("expired");
        return;
      }

      try {
        const res = await fetch(
          `/api/mpesa/verification-status?babysitterId=${user?.id}`
        );
        const data = await res.json();

        if (data.status === "verified") {
          setVerifyStatus("verified");
          profileQuery.refetch();
          toast.success("M-Pesa number verified!");
          return;
        }

        if (data.status === "failed") {
          setVerifyStatus("failed");
          setErrorType("expired");
          return;
        }

        pollTimerRef.current = setTimeout(poll, POLL_INTERVAL_MS);
      } catch {
        pollTimerRef.current = setTimeout(poll, POLL_INTERVAL_MS);
      }
    };

    poll();
  };

  async function handleVerify(phone?: string) {
    const cleaned = (phone ?? phoneInput).replace(/[^0-9+]/g, "");
    if (!cleaned || cleaned.length < 10) {
      toast.error("Enter a valid Kenyan phone number (e.g., 0712345678)");
      return;
    }

    setVerifyStatus("sending");
    setErrorType(undefined);

    try {
      const res = await fetch("/api/intasend/verify-phone", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ babysitterId: user?.id, phone: cleaned }),
      });

      const data = await res.json();

      if (!res.ok) {
        setVerifyStatus("failed");
        if (data.error?.includes("Safaricom")) {
          setErrorType("cancelled");
        } else {
          setErrorType("unreachable");
        }
        toast.error(data.error || "Failed to send verification");
        return;
      }

      startPolling();
    } catch {
      setVerifyStatus("failed");
      setErrorType("unreachable");
      toast.error("Network error. Please check your connection and try again.");
    }
  }

  const handleChangeNumber = () => {
    setShowPasswordDialog(true);
    setPasswordError("");
  };

  const handlePasswordConfirm = async (password: string) => {
    try {
      await resetMpesa.mutateAsync({ password });
    } catch {
      // error is set by mutation's onError callback
    }
  };

  const handleRetry = () => {
    setVerifyStatus("idle");
    setErrorType(undefined);
  };

  if (!isAuthenticated) {
    navigate("/login");
    return null;
  }

  const maskedPhone = mpesaPhone
    ? mpesaPhone.slice(0, 3) + "***" + mpesaPhone.slice(-3)
    : "";

  return (
    <DashboardLayout role="babysitter">
      <div className="container py-8 max-w-2xl">
        <Button
          variant="ghost"
          size="sm"
          className="mb-4 gap-2"
          onClick={() => navigate("/babysitter-dashboard")}
        >
          <ArrowLeft className="w-4 h-4" /> Back to Dashboard
        </Button>

        <h1 className="text-xl sm:text-2xl font-bold flex items-center gap-2 mb-6">
          <Smartphone className="w-6 h-6 text-primary" /> Payout Settings
        </h1>

        {!isKenyan ? (
          <Card>
            <CardContent className="p-6 text-center">
              <ShieldCheck className="w-12 h-12 text-muted-foreground mx-auto mb-3" />
              <h2 className="text-lg font-semibold mb-2">
                Stripe Connect Payouts
              </h2>
              <p className="text-sm text-muted-foreground mb-4">
                M-Pesa payouts are for Kenyan babysitters. Your payouts are
                handled via Stripe Connect.
              </p>
              <Button
                onClick={() => navigate("/babysitter-dashboard/earnings")}
              >
                Go to Earnings
              </Button>
            </CardContent>
          </Card>
        ) : mpesaVerified ? (
          <Card className="border-emerald-200">
            <CardHeader className="bg-emerald-50 pb-4">
              <CardTitle className="text-lg flex items-center gap-2 text-emerald-800">
                <CheckCircle2 className="w-5 h-5" />
                M-Pesa Verified
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-6 space-y-4">
              <div className="bg-muted rounded-lg p-4 flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Phone Number</p>
                  <p className="text-lg font-semibold">{maskedPhone}</p>
                </div>
                <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200">
                  <CheckCircle2 className="w-3 h-3 mr-1" /> Verified
                </Badge>
              </div>
              {mpesaVerifiedAt && (
                <p className="text-xs text-muted-foreground">
                  Verified on {new Date(mpesaVerifiedAt).toLocaleDateString()}
                </p>
              )}
              <Button
                variant="outline"
                onClick={handleChangeNumber}
                className="gap-2"
              >
                <Lock className="w-4 h-4" /> Change Number
              </Button>
            </CardContent>
          </Card>
        ) : (
          <Card className="border-amber-200">
            <CardHeader className="bg-amber-50 pb-4">
              <CardTitle className="text-lg flex items-center gap-2 text-amber-800">
                <Smartphone className="w-5 h-5" />
                Verify Your M-Pesa Number
              </CardTitle>
              <CardDescription>
                We'll send a free KES 1 prompt to your phone to verify it's
                active.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-6 space-y-4">
              {verifyStatus === "idle" && (
                <>
                  <div>
                    <Label>M-Pesa Phone Number</Label>
                    <Input
                      type="tel"
                      placeholder="e.g. 0712345678"
                      value={phoneInput}
                      onChange={e => setPhoneInput(e.target.value)}
                      className="mt-1"
                    />
                    <p className="text-xs text-muted-foreground mt-1">
                      Enter a Safaricom number starting with 07XX or 011XX
                    </p>
                  </div>
                  <Button
                    onClick={() => handleVerify()}
                    className="w-full"
                    size="lg"
                  >
                    Verify My M-Pesa Number
                  </Button>
                </>
              )}

              {(verifyStatus === "sending" || verifyStatus === "polling") && (
                <div className="flex flex-col items-center py-6 space-y-4">
                  <div className="w-10 h-10 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                  <p className="text-sm text-center text-muted-foreground">
                    {getStatusMessage(verifyStatus)}
                  </p>
                  {verifyStatus === "polling" && (
                    <Button variant="outline" size="sm" onClick={handleRetry}>
                      Cancel
                    </Button>
                  )}
                </div>
              )}

              {verifyStatus === "failed" && (
                <div className="space-y-4">
                  <div className="bg-red-50 border border-red-200 rounded-lg p-4 flex items-start gap-3">
                    <AlertTriangle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm font-medium text-red-800">
                        Verification Failed
                      </p>
                      <p className="text-sm text-red-700 mt-1">
                        {getStatusMessage(verifyStatus, errorType)}
                      </p>
                    </div>
                  </div>
                  <Button
                    onClick={handleRetry}
                    variant="outline"
                    className="w-full"
                  >
                    Try Again
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        <PasswordDialog
          open={showPasswordDialog}
          onConfirm={handlePasswordConfirm}
          onCancel={() => setShowPasswordDialog(false)}
          error={passwordError}
        />
      </div>
    </DashboardLayout>
  );
}

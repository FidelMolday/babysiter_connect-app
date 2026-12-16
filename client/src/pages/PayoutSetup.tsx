import { useEffect } from "react";
import { useLocation } from "wouter";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import SEOHead from "@/components/SEOHead";

export default function PayoutSetup() {
  const [, navigate] = useLocation();
  const utils = trpc.useUtils();

  // Check onboarding status after returning from Stripe
  const checkStatus = trpc.payments.checkOnboardingStatus.useQuery(undefined, {
    enabled: true,
    retry: 3,
    retryDelay: 1000,
  });

  useEffect(() => {
    if (checkStatus.isSuccess && checkStatus.data) {
      if (checkStatus.data.onboarded) {
        toast.success("Successfully connected your bank account!");
        // Invalidate the earnings query to refresh the UI
        utils.babysitters.earnings.invalidate();
        navigate("/babysitter-dashboard/earnings");
      } else {
        // Not onboarded yet, redirect back to earnings with option to retry
        toast.error("Account setup not completed. Please try again.");
        navigate("/babysitter-dashboard/earnings");
      }
    }
    if (checkStatus.isError) {
      console.error("[PayoutSetup] Error checking status:", checkStatus.error);
      toast.error("Failed to verify setup. Please try again.");
      navigate("/babysitter-dashboard/earnings");
    }
  }, [
    checkStatus.isSuccess,
    checkStatus.isError,
    checkStatus.data,
    navigate,
    toast,
    utils,
  ]);

  return (
    <div className="min-h-screen flex items-center justify-center">
      <SEOHead noindex />
      <div className="text-center space-y-4">
        <Loader2 className="w-8 h-8 animate-spin mx-auto text-primary" />
        <h2 className="text-xl font-semibold">
          Finalizing your payout setup...
        </h2>
        <p className="text-muted-foreground">
          Please wait while we verify your account setup.
        </p>
      </div>
    </div>
  );
}

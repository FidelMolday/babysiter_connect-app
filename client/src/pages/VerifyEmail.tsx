import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import { CheckCircle, XCircle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import SEOHead from "@/components/SEOHead";

export default function VerifyEmail() {
  const [search] = useState(window.location.search);
  const params = new URLSearchParams(search);
  const token = params.get("token");
  const type = params.get("type"); // "email_update" or null
  const [, navigate] = useLocation();
  const [status, setStatus] = useState<"loading" | "success" | "error">(
    "loading"
  );

  const verify = trpc.auth.verifyEmail.useMutation({
    onSuccess: () => {
      setStatus("success");
      toast.success("Email verified successfully!");
    },
    onError: err => {
      setStatus("error");
      toast.error(err.message);
    },
  });

  const confirmEmail = trpc.auth.confirmEmailUpdate.useMutation({
    onSuccess: () => {
      setStatus("success");
      toast.success("Email updated and verified!");
    },
    onError: err => {
      setStatus("error");
      toast.error(err.message);
    },
  });

  useEffect(() => {
    if (token) {
      if (type === "email_update") {
        confirmEmail.mutate({ token });
      } else {
        verify.mutate({ token });
      }
    } else {
      setStatus("error");
    }
  }, [token, type]);

  const isEmailUpdate = type === "email_update";

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
      <SEOHead noindex />
      <div className="max-w-md w-full bg-white rounded-2xl shadow-lg p-8 text-center">
        {status === "loading" && (
          <>
            <Loader2 className="w-12 h-12 text-primary animate-spin mx-auto mb-4" />
            <h1 className="text-xl font-bold">Verifying your email...</h1>
          </>
        )}
        {status === "success" && (
          <>
            <CheckCircle className="w-12 h-12 text-emerald-500 mx-auto mb-4" />
            <h1 className="text-xl font-bold text-emerald-700">
              Email Verified!
            </h1>
            <p className="text-muted-foreground mt-2 mb-6">
              {isEmailUpdate
                ? "Your email has been updated and verified. You can now log in with your new email."
                : "Your email has been successfully verified. You can now log in."}
            </p>
            <Button onClick={() => navigate("/login")} className="w-full">
              Go to Login
            </Button>
          </>
        )}
        {status === "error" && (
          <>
            <XCircle className="w-12 h-12 text-red-500 mx-auto mb-4" />
            <h1 className="text-xl font-bold text-red-700">
              Verification Failed
            </h1>
            <p className="text-muted-foreground mt-2 mb-6">
              The link is invalid or has expired.
            </p>
            <Button
              onClick={() => navigate("/login")}
              variant="outline"
              className="w-full"
            >
              Back to Login
            </Button>
          </>
        )}
      </div>
    </div>
  );
}

import { useState } from "react";
import { Link, useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import SEOHead from "@/components/SEOHead";
import { trpc } from "@/lib/trpc";
import { useCaptcha } from "@/components/Captcha";
import {
  Baby,
  Users,
  Shield,
  CheckCircle,
  Clock,
  Sparkles,
  ArrowRight,
  Mail,
  Lock,
  User,
  Star,
  Eye,
  EyeOff,
} from "lucide-react";

const BRAND_FEATURES = [
  { icon: Shield, text: "100% background-checked babysitters" },
  { icon: CheckCircle, text: "ID-verified profiles" },
  { icon: Clock, text: "Secure escrow payments" },
  { icon: Star, text: "Real reviews from verified families" },
];

export default function Login() {
  const [, navigate] = useLocation();
  const utils = trpc.useUtils();
  const { getToken } = useCaptcha();

  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginLoading, setLoginLoading] = useState(false);
  const [showResendVerification, setShowResendVerification] = useState(false);
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [resendEmail, setResendEmail] = useState("");

  const [regName, setRegName] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPassword, setRegPassword] = useState("");
  const [regRole, setRegRole] = useState<"parent" | "babysitter">("parent");
  const [regLoading, setRegLoading] = useState(false);

  const resendVerification = trpc.auth.resendVerification.useMutation({
    onSuccess: () => {
      toast.success("Verification email sent! Please check your inbox.");
      setShowResendVerification(false);
    },
    onError: err => toast.error(err.message),
  });

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginLoading(true);
    const captchaToken = await getToken("login");
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: loginEmail,
          password: loginPassword,
          captchaToken,
        }),
        credentials: "include",
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Login failed");
        return;
      }
      await utils.auth.me.invalidate();
      toast.success("Welcome back!");
      const role = data.user?.role;
      const appRole = data.user?.appRole;
      if (role === "admin") {
        navigate("/");
      } else {
        navigate(
          appRole === "babysitter" ? "/babysitter-dashboard" : "/dashboard"
        );
      }
    } catch {
      toast.error("Something went wrong");
    } finally {
      setLoginLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (regPassword.length < 8) {
      toast.error("Password must be at least 8 characters");
      return;
    }
    setRegLoading(true);
    const captchaToken = await getToken("register");
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: regEmail,
          password: regPassword,
          name: regName,
          appRole: regRole,
          captchaToken,
        }),
        credentials: "include",
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Registration failed");
        return;
      }
      await utils.auth.me.invalidate();

      if (data.needsVerification) {
        toast.success("Account created! Please verify your email.");
        toast.info(
          "A verification email has been sent. Please check your inbox."
        );
      } else {
        toast.success("Account created!");
        navigate(
          regRole === "babysitter"
            ? "/onboarding/babysitter"
            : "/onboarding/parent"
        );
      }
    } catch {
      toast.error("Something went wrong");
    } finally {
      setRegLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex">
      <SEOHead
        title="Sign In"
        description="Sign in to your BabySitter Connect account to manage bookings, messages, and more."
        path="/login"
        noindex
      />
      {/* ── Left Brand Panel ─────────────────────────────────── */}
      <div className="hidden lg:flex lg:w-[42%] relative overflow-hidden bg-gradient-to-br from-blue-600 via-blue-700 to-indigo-900">
        <div
          className="absolute inset-0 opacity-[0.04]"
          style={{
            backgroundImage:
              "url(\"data:image/svg+xml,%3Csvg width='60' height='60' viewBox='0 0 60 60' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='none' fill-rule='evenodd'%3E%3Cg fill='%23ffffff' fill-opacity='1'%3E%3Cpath d='M36 34v-4h-2v4h-4v2h4v4h2v-4h4v-2h-4zm0-30V0h-2v4h-4v2h4v4h2V6h4V4h-4zM6 34v-4H4v4H0v2h4v4h2v-4h4v-2H6zM6 4V0H4v4H0v2h4v4h2V6h4V4H6z'/%3E%3C/g%3E%3C/g%3E%3C/svg%3E\")",
          }}
        />
        <div className="relative flex flex-col justify-between p-12 w-full">
          {/* Logo */}
          <div className="flex items-center gap-3">
            <img
              src="/logo-nav.png"
              alt="BabySitter Connect"
              className="w-10 h-10 rounded-xl shadow-sm object-cover"
            />
            <span className="font-bold text-xl text-white">
              BabySitter<span className="text-blue-200">Connect</span>
            </span>
          </div>

          {/* Center content */}
          <div className="space-y-8">
            <div className="space-y-3">
              <div className="inline-flex items-center gap-1.5 bg-white/10 backdrop-blur-sm rounded-full px-4 py-1.5 text-blue-200 text-sm">
                <Sparkles className="w-3.5 h-3.5" />
                Trusted by 200,000+ families
              </div>
              <h1 className="text-3xl font-bold text-white leading-tight">
                Find trusted childcare
                <br />
                <span className="text-amber-300">with confidence</span>
              </h1>
              <p className="text-blue-200 text-base leading-relaxed max-w-md">
                Every babysitter is background-checked, ID-verified, and
                reviewed by real families. Your child's safety is our priority.
              </p>
            </div>

            {/* Feature list */}
            <div className="space-y-4">
              {BRAND_FEATURES.map((f, i) => (
                <div key={i} className="flex items-center gap-3 text-white/90">
                  <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center flex-shrink-0">
                    <f.icon className="w-4 h-4 text-amber-300" />
                  </div>
                  <span className="text-sm">{f.text}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Bottom stat */}
          <div className="flex items-center gap-6 text-white/70 text-sm">
            <span className="flex items-center gap-1.5">
              <Users className="w-4 h-4" /> 50K+ active families
            </span>
            <span className="flex items-center gap-1.5">
              <Star className="w-4 h-4" /> 4.8 avg rating
            </span>
          </div>
        </div>
      </div>

      {/* ── Right Form Panel ─────────────────────────────────── */}
      <div className="flex-1 flex items-center justify-center p-4 sm:p-6 lg:p-8">
        <div className="w-full max-w-md">
          {/* Mobile logo */}
          <div className="lg:hidden flex items-center gap-2 mb-8 justify-center">
            <img
              src="/logo-nav.png"
              alt="BabySitter Connect"
              className="w-8 h-8 rounded-lg shadow-sm object-cover"
            />
            <span className="font-bold text-lg text-foreground">
              BabySitter<span className="text-primary">Connect</span>
            </span>
          </div>

          <Card className="border-border/60 shadow-lg">
            <CardContent className="p-6 sm:p-8">
              <Tabs defaultValue="login">
                <TabsList className="w-full mb-6 bg-muted/50 p-1 rounded-xl">
                  <TabsTrigger
                    value="login"
                    className="flex-1 rounded-lg data-[state=active]:shadow-sm"
                  >
                    Sign In
                  </TabsTrigger>
                  <TabsTrigger
                    value="register"
                    className="flex-1 rounded-lg data-[state=active]:shadow-sm"
                  >
                    Create Account
                  </TabsTrigger>
                </TabsList>

                <TabsContent value="login">
                  <form onSubmit={handleLogin} className="space-y-5">
                    <div className="space-y-1.5">
                      <Label htmlFor="login-email">Email</Label>
                      <div className="relative">
                        <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                        <Input
                          id="login-email"
                          type="email"
                          placeholder="you@example.com"
                          value={loginEmail}
                          onChange={e => setLoginEmail(e.target.value)}
                          className="pl-10"
                          required
                        />
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <Label htmlFor="login-password">Password</Label>
                        <Link
                          href="/forgot-password"
                          className="text-sm text-primary hover:underline font-medium"
                        >
                          Forgot password?
                        </Link>
                      </div>
                      <div className="relative">
                        <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                        <Input
                          id="login-password"
                          type={showLoginPassword ? "text" : "password"}
                          placeholder="••••••••"
                          value={loginPassword}
                          onChange={e => setLoginPassword(e.target.value)}
                          className="pl-10 pr-10"
                          required
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setShowLoginPassword(!showLoginPassword)
                          }
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                        >
                          {showLoginPassword ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>
                    <Button
                      type="submit"
                      className="w-full py-5 text-base font-semibold"
                      disabled={loginLoading}
                    >
                      {loginLoading ? "Signing in..." : "Sign In"}
                    </Button>
                    <div className="text-center">
                      <button
                        type="button"
                        onClick={() =>
                          setShowResendVerification(!showResendVerification)
                        }
                        className="text-sm text-primary hover:underline"
                      >
                        Didn't receive verification email?
                      </button>
                    </div>
                    {showResendVerification && (
                      <div className="space-y-2 p-4 bg-muted/50 rounded-lg border border-border/50">
                        <Label htmlFor="resend-email">
                          Enter your email to resend verification
                        </Label>
                        <Input
                          id="resend-email"
                          type="email"
                          placeholder="you@example.com"
                          value={resendEmail}
                          onChange={e => setResendEmail(e.target.value)}
                        />
                        <Button
                          type="button"
                          variant="outline"
                          className="w-full"
                          disabled={resendVerification.isPending}
                          onClick={async () =>
                            resendVerification.mutate({
                              email: resendEmail,
                              captchaToken: await getToken("resend_verification"),
                            })
                          }
                        >
                          {resendVerification.isPending
                            ? "Sending..."
                            : "Resend Verification Email"}
                        </Button>
                      </div>
                    )}
                  </form>
                </TabsContent>

                <TabsContent value="register">
                  <form onSubmit={handleRegister} className="space-y-5">
                    <div className="space-y-1.5">
                      <Label htmlFor="reg-name">Full Name</Label>
                      <div className="relative">
                        <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                        <Input
                          id="reg-name"
                          placeholder="Jane Doe"
                          value={regName}
                          onChange={e => setRegName(e.target.value)}
                          className="pl-10"
                          required
                        />
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="reg-email">Email</Label>
                      <div className="relative">
                        <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                        <Input
                          id="reg-email"
                          type="email"
                          placeholder="you@example.com"
                          value={regEmail}
                          onChange={e => setRegEmail(e.target.value)}
                          className="pl-10"
                          required
                        />
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="reg-password">Password</Label>
                      <div className="relative">
                        <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                        <Input
                          id="reg-password"
                          type={showRegPassword ? "text" : "password"}
                          placeholder="Min 8 characters"
                          value={regPassword}
                          onChange={e => setRegPassword(e.target.value)}
                          className="pl-10 pr-10"
                          required
                        />
                        <button
                          type="button"
                          onClick={() => setShowRegPassword(!showRegPassword)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                        >
                          {showRegPassword ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>
                    <div className="space-y-2">
                      <Label>I am a...</Label>
                      <div className="grid grid-cols-2 gap-3">
                        <button
                          type="button"
                          onClick={() => setRegRole("parent")}
                          className={`p-3 sm:p-4 rounded-xl border-2 text-left transition-all duration-200 ${
                            regRole === "parent"
                              ? "border-primary bg-primary/5 shadow-sm"
                              : "border-border hover:border-primary/40 hover:bg-muted/30"
                          }`}
                        >
                          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-blue-100 flex items-center justify-center mb-1 sm:mb-2">
                            <Users
                              className={`w-5 h-5 ${regRole === "parent" ? "text-primary" : "text-blue-600"}`}
                            />
                          </div>
                          <div className="font-semibold text-sm">Parent</div>
                          <div className="text-xs text-muted-foreground mt-0.5">
                            I need childcare
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => setRegRole("babysitter")}
                          className={`p-3 sm:p-4 rounded-xl border-2 text-left transition-all duration-200 ${
                            regRole === "babysitter"
                              ? "border-primary bg-primary/5 shadow-sm"
                              : "border-border hover:border-primary/40 hover:bg-muted/30"
                          }`}
                        >
                          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-amber-100 flex items-center justify-center mb-1 sm:mb-2">
                            <Baby
                              className={`w-5 h-5 ${regRole === "babysitter" ? "text-primary" : "text-amber-600"}`}
                            />
                          </div>
                          <div className="font-semibold text-sm">
                            Babysitter
                          </div>
                          <div className="text-xs text-muted-foreground mt-0.5">
                            I offer childcare
                          </div>
                        </button>
                      </div>
                    </div>
                    <Button
                      type="submit"
                      className="w-full py-5 text-base font-semibold"
                      disabled={regLoading}
                    >
                      {regLoading
                        ? "Creating account..."
                        : "Create Free Account"}
                      {!regLoading && <ArrowRight className="w-4 h-4 ml-2" />}
                    </Button>
                  </form>
                </TabsContent>
              </Tabs>

              {/* Trust badges */}
              <div className="mt-6 pt-5 border-t border-border/50">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-3">
                  {[
                    { icon: Shield, text: "Background Checked" },
                    { icon: CheckCircle, text: "ID Verified" },
                    { icon: Clock, text: "Secure Payments" },
                  ].map((badge, i) => (
                    <div
                      key={i}
                      className="flex flex-row sm:flex-col items-center gap-2 sm:gap-1 text-center"
                    >
                      <badge.icon className="w-4 h-4 text-primary flex-shrink-0" />
                      <span className="text-xs sm:text-[11px] text-muted-foreground leading-tight">
                        {badge.text}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

import { useAuth } from "@/_core/hooks/useAuth";
import { getLoginUrl } from "@/const";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Baby, Heart, Shield, Star, ArrowRight } from "lucide-react";
import { useLocation } from "wouter";
import { useEffect } from "react";

export default function OnboardingRole() {
  const { isAuthenticated, user, loading } = useAuth();
  const [, navigate] = useLocation();

  useEffect(() => {
    if (!loading && isAuthenticated && user?.onboardingCompleted) {
      const isAdmin = user.role === "admin" || user.appRole === "admin";
      const path = isAdmin
        ? "/admin"
        : user.appRole === "babysitter"
          ? "/babysitter-dashboard"
          : "/dashboard";
      navigate(path);
    }
  }, [isAuthenticated, user, loading, navigate]);

  if (!isAuthenticated && !loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <div className="text-center max-w-md">
          <img
            src="/logo-nav.png"
            alt="BabySitter Connect"
            className="w-16 h-16 rounded-2xl shadow-sm object-cover mx-auto mb-6"
          />
          <h1 className="text-2xl font-bold text-foreground mb-3">
            Sign in to continue
          </h1>
          <p className="text-muted-foreground mb-6">
            Create your account or sign in to get started with BabySitter
            Connect.
          </p>
          <a href={getLoginUrl()}>
            <Button size="lg" className="w-full">
              Sign In / Create Account
            </Button>
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-slate-100 flex items-center justify-center p-4">
      <div className="w-full max-w-2xl">
        {/* Header */}
        <div className="text-center mb-10">
          <img
            src="/logo-nav.png"
            alt="BabySitter Connect"
            className="w-16 h-16 rounded-2xl shadow-sm object-cover mx-auto mb-4"
          />
          <h1 className="text-3xl font-bold text-foreground mb-3">
            Welcome to BabySitter Connect
          </h1>
          <p className="text-muted-foreground text-lg">
            How would you like to use the platform?
          </p>
        </div>

        {/* Role Cards */}
        <div className="grid sm:grid-cols-2 gap-6">
          {/* Parent Card */}
          <Card
            className="cursor-pointer border-2 border-border hover:border-primary hover:shadow-xl transition-all duration-200 group"
            onClick={() => navigate("/onboarding/parent")}
          >
            <CardContent className="p-8 text-center">
              <div className="w-16 h-16 rounded-2xl bg-blue-50 flex items-center justify-center mx-auto mb-5 group-hover:bg-blue-100 transition-colors">
                <Heart className="w-8 h-8 text-blue-600" />
              </div>
              <h2 className="text-xl font-bold text-foreground mb-3">
                I'm a Parent
              </h2>
              <p className="text-muted-foreground text-sm leading-relaxed mb-6">
                Find trusted, verified babysitters for your children. Search,
                book, and pay — all in one place.
              </p>
              <ul className="text-sm text-left space-y-2 mb-6">
                {[
                  "Search verified babysitters",
                  "Book with confidence",
                  "Secure payments",
                  "Real reviews",
                ].map(item => (
                  <li
                    key={item}
                    className="flex items-center gap-2 text-muted-foreground"
                  >
                    <Shield className="w-4 h-4 text-emerald-500 flex-shrink-0" />
                    {item}
                  </li>
                ))}
              </ul>
              <Button className="w-full group-hover:bg-primary/90">
                Continue as Parent <ArrowRight className="w-4 h-4 ml-2" />
              </Button>
            </CardContent>
          </Card>

          {/* Babysitter Card */}
          <Card
            className="cursor-pointer border-2 border-border hover:border-emerald-500 hover:shadow-xl transition-all duration-200 group"
            onClick={() => navigate("/onboarding/babysitter")}
          >
            <CardContent className="p-8 text-center">
              <div className="w-16 h-16 rounded-2xl bg-emerald-50 flex items-center justify-center mx-auto mb-5 group-hover:bg-emerald-100 transition-colors">
                <Baby className="w-8 h-8 text-emerald-600" />
              </div>
              <h2 className="text-xl font-bold text-foreground mb-3">
                I'm a Babysitter
              </h2>
              <p className="text-muted-foreground text-sm leading-relaxed mb-6">
                Get discovered by families in your area. Set your schedule,
                rates, and earn on your terms.
              </p>
              <ul className="text-sm text-left space-y-2 mb-6">
                {[
                  "Set your own rates",
                  "Flexible schedule",
                  "Secure payments",
                  "Build your reputation",
                ].map(item => (
                  <li
                    key={item}
                    className="flex items-center gap-2 text-muted-foreground"
                  >
                    <Star className="w-4 h-4 text-amber-500 flex-shrink-0" />
                    {item}
                  </li>
                ))}
              </ul>
              <Button
                variant="outline"
                className="w-full border-emerald-500 text-emerald-700 hover:bg-emerald-50"
              >
                Continue as Babysitter <ArrowRight className="w-4 h-4 ml-2" />
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

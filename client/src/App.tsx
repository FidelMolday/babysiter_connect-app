import { useState, useEffect, useRef, lazy, Suspense } from "react";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import { Route, Switch, useLocation } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import { RegionProvider } from "./contexts/RegionContext";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { getSocket, disconnectSocket } from "@/lib/socket";
import PwaInstallBanner from "@/components/PwaInstallBanner";

const ChatAssistant = lazy(() =>
  import("@/components/ChatAssistant").then(m => ({ default: m.ChatAssistant }))
);

const PUBLIC_PATHS = [
  "/",
  "/login",
  "/portal",
  "/register",
  "/search",
  "/babysitter/",
  "/about",
  "/privacy",
  "/terms",
  "/forgot-password",
  "/reset-password",
  "/verify-email",
];

// Pages
import Home from "./pages/Home";
import BabysitterVerification from "./pages/BabysitterVerification";
import OnboardingRole from "./pages/OnboardingRole";
import OnboardingParent from "./pages/OnboardingParent";
import OnboardingBabysitter from "./pages/OnboardingBabysitter";
import SearchBabysitters from "./pages/SearchBabysitters";
import BabysitterProfile from "./pages/BabysitterProfile";
import ParentDashboard from "./pages/ParentDashboard";
import BookingHistory from "./pages/BookingHistory";
import BookingDetail from "./pages/BookingDetail";
import Favorites from "./pages/Favorites";
import ParentSettings from "./pages/ParentSettings";
import BabysitterDashboard from "./pages/BabysitterDashboard";
import BabysitterProfileEdit from "./pages/BabysitterProfileEdit";
import BabysitterAvailability from "./pages/BabysitterAvailability";
import PayoutSetup from "./pages/PayoutSetup";
import BabysitterEarnings from "./pages/BabysitterEarnings";
import BabysitterJobRequests from "./pages/BabysitterJobRequests";
import PayoutSettings from "./pages/PayoutSettings";
import Chat from "./pages/Chat";
import AdminDashboard from "./pages/AdminDashboard";
import AdminUsers from "./pages/AdminUsers";
import AdminVerifications from "./pages/AdminVerifications";
import AdminBookings from "./pages/AdminBookings";
import AdminSupport from "./pages/AdminSupport";
import AdminUserDetail from "./pages/AdminUserDetail";
import AdminAnnouncements from "./pages/AdminAnnouncements";
import AdminDisputeDetail from "./pages/AdminDisputeDetail";
import AdminNewsletter from "./pages/AdminNewsletter";
import Notifications from "./pages/Notifications";
import Login from "./pages/Login";
import PortalLogin from "./pages/PortalLogin";
import VerifyEmail from "./pages/VerifyEmail";
import ResetPassword from "./pages/ResetPassword";
import ForgotPassword from "./pages/ForgotPassword";
import Support from "./pages/Support";
import About from "./pages/About";
import Privacy from "./pages/Privacy";
import Terms from "./pages/Terms";

function RouteLoadingIndicator() {
  const [loc] = useLocation();
  const [active, setActive] = useState(false);
  const initialized = useRef(false);

  useEffect(() => {
    if (!initialized.current) {
      initialized.current = true;
      return;
    }
    setActive(true);
    const t = setTimeout(() => setActive(false), 500);
    return () => clearTimeout(t);
  }, [loc]);

  return (
    <div className="fixed top-0 left-0 right-0 z-[9999] h-[2px] pointer-events-none">
      <div
        className="h-full bg-primary transition-all duration-[500ms] ease-in-out"
        style={{ width: active ? "100%" : "0%" }}
      />
    </div>
  );
}

function Router() {
  return (
    <Switch>
      {/* Public */}
      <Route path="/" component={Home} />
      <Route path="/search" component={SearchBabysitters} />
      <Route path="/babysitter/:userId" component={BabysitterProfile} />

      {/* Onboarding */}
      <Route path="/onboarding" component={OnboardingRole} />
      <Route path="/onboarding/parent" component={OnboardingParent} />
      <Route path="/onboarding/babysitter" component={OnboardingBabysitter} />

      {/* Parent */}
      <Route path="/dashboard" component={ParentDashboard} />
      <Route path="/bookings" component={BookingHistory} />
      <Route path="/bookings/:id" component={BookingDetail} />
      <Route path="/favorites" component={Favorites} />
      <Route path="/settings" component={ParentSettings} />

      {/* Babysitter */}
      <Route path="/babysitter-dashboard" component={BabysitterDashboard} />
      <Route
        path="/babysitter-dashboard/profile"
        component={BabysitterProfileEdit}
      />
      <Route
        path="/babysitter-dashboard/verification"
        component={BabysitterVerification}
      />
      <Route
        path="/babysitter-dashboard/payout-settings"
        component={PayoutSettings}
      />
      <Route
        path="/babysitter-dashboard/availability"
        component={BabysitterAvailability}
      />
      <Route
        path="/babysitter-dashboard/earnings"
        component={BabysitterEarnings}
      />
      <Route path="/babysitter/payout-setup" component={PayoutSetup} />
      <Route
        path="/babysitter-dashboard/jobs"
        component={BabysitterJobRequests}
      />

      {/* Shared */}
      <Route path="/chat/:bookingId" component={Chat} />
      <Route path="/notifications" component={Notifications} />
      <Route path="/support" component={Support} />
      <Route path="/about" component={About} />
      <Route path="/privacy" component={Privacy} />
      <Route path="/terms" component={Terms} />

      {/* Admin */}
      <Route path="/admin" component={AdminDashboard} />
      <Route path="/admin/users" component={AdminUsers} />
      <Route path="/admin/verifications" component={AdminVerifications} />
      <Route path="/admin/bookings" component={AdminBookings} />
      <Route path="/admin/support" component={AdminSupport} />
      <Route path="/admin/users/:userId" component={AdminUserDetail} />
      <Route path="/admin/announcements" component={AdminAnnouncements} />
      <Route path="/admin/disputes/:bookingId" component={AdminDisputeDetail} />
      <Route path="/admin/newsletter" component={AdminNewsletter} />

      <Route path="/verify-email" component={VerifyEmail} />
      <Route path="/reset-password" component={ResetPassword} />
      <Route path="/forgot-password" component={ForgotPassword} />
      <Route path="/login" component={Login} />
      <Route path="/portal" component={PortalLogin} />

      <Route path="/404" component={NotFound} />
      <Route component={NotFound} />
    </Switch>
  );
}

function SitterActivityPing() {
  const { isAuthenticated } = useAuth();
  const pingMut = trpc.babysitters.ping.useMutation();
  useEffect(() => {
    if (!isAuthenticated) return;
    pingMut.mutate();
    const interval = setInterval(() => {
      pingMut.mutate();
    }, 60_000);
    return () => clearInterval(interval);
  }, [isAuthenticated]);
  return null;
}

function FcmRegistration() {
  const { isAuthenticated } = useAuth();
  const register = trpc.notifications.registerDeviceToken.useMutation();
  useEffect(() => {
    if (!isAuthenticated) return;
    let cancelled = false;
    (async () => {
      try {
        const { getFcmToken } = await import("@/lib/firebase");
        const token = await getFcmToken();
        if (token && !cancelled) register.mutate({ token });
      } catch {
        /* FCM not available */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated]);
  return null;
}

function SocketManager() {
  const { isAuthenticated } = useAuth();
  useEffect(() => {
    if (isAuthenticated) {
      getSocket();
    } else {
      disconnectSocket();
    }
  }, [isAuthenticated]);
  return null;
}

function AuthRedirect() {
  const { user, loading } = useAuth();
  const [loc, navigate] = useLocation();
  useEffect(() => {
    if (loading) return;
    if (user) return;
    const isPublic = PUBLIC_PATHS.some(p => loc.startsWith(p));
    if (isPublic) return;
    navigate("/login");
  }, [user, loading, loc, navigate]);
  return null;
}

function AnalyticsTracker() {
  const [loc] = useLocation();
  const tracked = useRef("");
  useEffect(() => {
    if (tracked.current === loc) return;
    tracked.current = loc;
    import("@/lib/firebase")
      .then(({ logPageView }) => logPageView(loc))
      .catch(() => {});
  }, [loc]);
  return null;
}

function App() {
  return (
    <ErrorBoundary>
      <RegionProvider>
      <ThemeProvider defaultTheme="light">
        <TooltipProvider>
          <Toaster richColors position="top-right" />
          <RouteLoadingIndicator />
          <AnalyticsTracker />
          <SitterActivityPing />
          <ErrorBoundary>
            <Router />
          </ErrorBoundary>
          <Suspense fallback={null}>
            <ChatAssistant />
          </Suspense>
          <PwaInstallBanner />
          <FcmRegistration />
          <SocketManager />
          <AuthRedirect />
        </TooltipProvider>
      </ThemeProvider>
      </RegionProvider>
    </ErrorBoundary>
  );
}

export default App;

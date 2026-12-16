import { useState, useEffect } from "react";
import DashboardLayout from "@/components/DashboardLayout";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  Bell,
  BellOff,
  BellRing,
  CheckCheck,
  CalendarPlus,
  CheckCircle,
  XCircle,
  Ban,
  MessageCircle,
  Star,
  ShieldCheck,
  Megaphone,
  KeyRound,
  PlayCircle,
  StopCircle,
  ClipboardList,
  AlertTriangle,
  Navigation,
  CreditCard,
  Scale,
  DollarSign,
  Mail,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import SEOHead from "@/components/SEOHead";

const TYPE_CONFIG: Record<string, { icon: any; color: string }> = {
  booking_request: { icon: CalendarPlus, color: "bg-amber-100 text-amber-700" },
  booking_confirmed: {
    icon: CheckCircle,
    color: "bg-emerald-100 text-emerald-700",
  },
  booking_declined: { icon: XCircle, color: "bg-red-100 text-red-700" },
  booking_cancelled: { icon: Ban, color: "bg-red-100 text-red-700" },
  new_message: { icon: MessageCircle, color: "bg-blue-100 text-blue-700" },
  review_prompt: { icon: Star, color: "bg-amber-100 text-amber-700" },
  verification_update: {
    icon: ShieldCheck,
    color: "bg-emerald-100 text-emerald-700",
  },
  broadcast: { icon: Megaphone, color: "bg-purple-100 text-purple-700" },
  session_pin: { icon: KeyRound, color: "bg-indigo-100 text-indigo-700" },
  session_start: { icon: PlayCircle, color: "bg-emerald-100 text-emerald-700" },
  session_end: { icon: StopCircle, color: "bg-blue-100 text-blue-700" },
  session_summary: {
    icon: ClipboardList,
    color: "bg-slate-100 text-slate-700",
  },
  emergency_alert: { icon: AlertTriangle, color: "bg-red-100 text-red-700" },
  sitter_en_route: { icon: Navigation, color: "bg-blue-100 text-blue-700" },
  payout_processed: {
    icon: CreditCard,
    color: "bg-emerald-100 text-emerald-700",
  },
  dispute_resolved: { icon: Scale, color: "bg-purple-100 text-purple-700" },
  payment_failed: { icon: DollarSign, color: "bg-red-100 text-red-700" },
  system_alert: { icon: AlertTriangle, color: "bg-amber-100 text-amber-700" },
  email_verified: { icon: Mail, color: "bg-emerald-100 text-emerald-700" },
};

export default function Notifications() {
  const { isAuthenticated } = useAuth();
  const { data: notifications, isLoading } = trpc.notifications.list.useQuery(
    undefined,
    { enabled: isAuthenticated }
  );
  const utils = trpc.useUtils();
  const markRead = trpc.notifications.markRead.useMutation({
    onSuccess: () => utils.notifications.list.invalidate(),
  });
  const markAllRead = trpc.notifications.markAllRead.useMutation({
    onSuccess: () => {
      toast.success("All notifications marked as read");
      utils.notifications.list.invalidate();
    },
  });
  const unreadCount = notifications?.filter((n: any) => !n.isRead).length ?? 0;

  const [pushStatus, setPushStatus] = useState<
    "checking" | "granted" | "denied" | "default" | "unsupported"
  >("checking");
  const [enabling, setEnabling] = useState(false);
  const registerDevice = trpc.notifications.registerDeviceToken.useMutation({
    onSuccess: () => toast.success("Push notifications enabled"),
  });

  useEffect(() => {
    if (!("Notification" in window)) {
      setPushStatus("unsupported");
      return;
    }
    setPushStatus(Notification.permission as "granted" | "denied" | "default");
  }, []);

  const handleEnablePush = async () => {
    setEnabling(true);
    try {
      const { getFcmToken } = await import("@/lib/firebase");
      const token = await getFcmToken();
      if (token) {
        registerDevice.mutate({ token });
        setPushStatus("granted");
      } else {
        setPushStatus(
          Notification.permission as "granted" | "denied" | "default"
        );
        if (Notification.permission === "denied") {
          toast.error("Notifications are blocked in your browser settings");
        }
      }
    } catch {
      setPushStatus("denied");
    } finally {
      setEnabling(false);
    }
  };

  return (
    <DashboardLayout>
      <SEOHead noindex />
      <div className="container py-8 max-w-2xl">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-6">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold flex items-center gap-2">
              <Bell className="w-6 h-6 text-primary" />
              Notifications
            </h1>
            {unreadCount > 0 && (
              <p className="text-sm text-muted-foreground mt-1">
                {unreadCount} unread
              </p>
            )}
          </div>
          {unreadCount > 0 && (
            <Button
              variant="outline"
              size="sm"
              className="gap-2 w-full sm:w-auto"
              onClick={() => markAllRead.mutate()}
            >
              <CheckCheck className="w-4 h-4" />
              Mark All Read
            </Button>
          )}
        </div>
        {pushStatus !== "checking" &&
          pushStatus !== "granted" &&
          pushStatus !== "unsupported" && (
            <Card className="mb-6 border-blue-200 bg-blue-50">
              <CardContent className="p-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 text-blue-800">
                  <BellRing className="w-5 h-5 flex-shrink-0" />
                  <div>
                    <p className="text-sm font-medium">Push notifications</p>
                    <p className="text-xs text-blue-600">
                      {pushStatus === "denied"
                        ? "Blocked in browser settings — update site permissions to enable"
                        : "Get notified even when you're not on the site"}
                    </p>
                  </div>
                </div>
                {pushStatus === "default" && (
                  <Button
                    size="sm"
                    className="shrink-0"
                    onClick={handleEnablePush}
                    disabled={enabling}
                  >
                    {enabling ? "Enabling..." : "Enable"}
                  </Button>
                )}
              </CardContent>
            </Card>
          )}
        {isLoading ? (
          <div className="space-y-3">
            {[1, 2, 3, 4].map(i => (
              <div key={i} className="h-16 bg-muted rounded-xl animate-pulse" />
            ))}
          </div>
        ) : !notifications || notifications.length === 0 ? (
          <div className="text-center py-20">
            <BellOff className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
            <h3 className="text-lg font-semibold mb-2">No notifications</h3>
            <p className="text-muted-foreground">You're all caught up!</p>
          </div>
        ) : (
          <div className="space-y-2">
            {notifications.map((n: any) => (
              <div
                key={n.id}
                className={`flex gap-4 p-4 rounded-xl border cursor-pointer transition-colors ${n.isRead ? "bg-white border-border" : "bg-blue-50 border-blue-200"}`}
                onClick={() => {
                  if (!n.isRead) markRead.mutate({ id: n.id });
                }}
              >
                <div
                  className={cn(
                    "w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0",
                    TYPE_CONFIG[n.type]?.color ??
                      "bg-muted text-muted-foreground"
                  )}
                >
                  {(() => {
                    const Icon = TYPE_CONFIG[n.type]?.icon ?? Bell;
                    return <Icon className="size-4" />;
                  })()}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-semibold text-sm">{n.title}</div>
                    {!n.isRead && (
                      <Badge className="bg-blue-500 text-white text-xs flex-shrink-0">
                        New
                      </Badge>
                    )}
                  </div>
                  <p className="text-sm text-muted-foreground mt-0.5">
                    {n.message}
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    {new Date(n.createdAt).toLocaleString()}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}

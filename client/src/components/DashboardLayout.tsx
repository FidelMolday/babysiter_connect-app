import { useAuth } from "@/_core/hooks/useAuth";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";
import { getLoginUrl } from "@/const";
import { useIsMobile } from "@/hooks/useMobile";
import {
  LayoutDashboard,
  LogOut,
  PanelLeft,
  Calendar,
  Heart,
  Search,
  Briefcase,
  Clock,
  DollarSign,
  Edit,
  Shield,
  Star,
  LifeBuoy,
  Bell,
} from "lucide-react";
import { CSSProperties, useEffect, useRef, useState } from "react";
import { useLocation, Link } from "wouter";
import { DashboardLayoutSkeleton } from "./DashboardLayoutSkeleton";
import { Button } from "./ui/button";
import { trpc } from "@/lib/trpc";
import { onNotificationNew, offNotificationNew, getSocket } from "@/lib/socket";
import { toast } from "sonner";

const SIDEBAR_WIDTH_KEY = "sidebar-width";
const DEFAULT_WIDTH = 280;
const MIN_WIDTH = 200;
const MAX_WIDTH = 480;

const PARENT_MENU_ITEMS = [
  { icon: LayoutDashboard, label: "Dashboard", path: "/dashboard" },
  { icon: Search, label: "Find Babysitters", path: "/search" },
  { icon: Calendar, label: "My Bookings", path: "/bookings" },
  { icon: Heart, label: "Favorites", path: "/favorites" },
  { icon: Bell, label: "Notifications", path: "/notifications" },
  { icon: LifeBuoy, label: "Support", path: "/support" },
];

const BABYSITTER_MENU_ITEMS = [
  { icon: LayoutDashboard, label: "Dashboard", path: "/babysitter-dashboard" },
  { icon: Edit, label: "My Profile", path: "/babysitter-dashboard/profile" },
  {
    icon: Calendar,
    label: "Availability",
    path: "/babysitter-dashboard/availability",
  },
  {
    icon: Briefcase,
    label: "Job Requests",
    path: "/babysitter-dashboard/jobs",
  },
  {
    icon: DollarSign,
    label: "Earnings",
    path: "/babysitter-dashboard/earnings",
  },
  {
    icon: Shield,
    label: "Verification",
    path: "/babysitter-dashboard/verification",
  },
  { icon: Bell, label: "Notifications", path: "/notifications" },
  { icon: LifeBuoy, label: "Support", path: "/support" },
];

export default function DashboardLayout({
  children,
  role,
}: {
  children: React.ReactNode;
  role?: "parent" | "babysitter";
}) {
  const { loading, user } = useAuth();
  const effectiveRole = role ?? (
    user?.role === "admin" ? "parent" : (user?.appRole as "parent" | "babysitter")
  );

  const [sidebarWidth, setSidebarWidth] = useState(() => {
    const saved = localStorage.getItem(`${SIDEBAR_WIDTH_KEY}-${effectiveRole}`);
    return saved ? parseInt(saved, 10) : DEFAULT_WIDTH;
  });

  useEffect(() => {
    if (effectiveRole) {
      localStorage.setItem(
        `${SIDEBAR_WIDTH_KEY}-${effectiveRole}`,
        sidebarWidth.toString()
      );
    }
  }, [sidebarWidth, effectiveRole]);

  if (loading) {
    return <DashboardLayoutSkeleton />;
  }

  if (!user) {
    return <>{children}</>;
  }

  const menuItems =
    effectiveRole === "parent" ? PARENT_MENU_ITEMS : BABYSITTER_MENU_ITEMS;

  return (
    <SidebarProvider
      style={{ "--sidebar-width": `${sidebarWidth}px` } as CSSProperties}
    >
      <DashboardLayoutContent
        setSidebarWidth={setSidebarWidth}
        menuItems={menuItems}
        effectiveRole={effectiveRole ?? "parent"}
      >
        {children}
      </DashboardLayoutContent>
    </SidebarProvider>
  );
}

type DashboardLayoutContentProps = {
  children: React.ReactNode;
  setSidebarWidth: (width: number) => void;
  menuItems: typeof PARENT_MENU_ITEMS;
  effectiveRole: string;
};

function DashboardLayoutContent({
  children,
  setSidebarWidth,
  menuItems,
  effectiveRole,
}: DashboardLayoutContentProps) {
  const { user, logout } = useAuth();
  const [location, setLocation] = useLocation();

  const handleLogout = async () => {
    await logout();
    setLocation("/");
  };
  const { state, toggleSidebar } = useSidebar();
  const isCollapsed = state === "collapsed";
  const [isResizing, setIsResizing] = useState(false);
  const sidebarRef = useRef<HTMLDivElement>(null);
  const activeMenuItem = menuItems.find(item => item.path === location);
  const isMobile = useIsMobile();

  const { data: notifications, refetch } = trpc.notifications.list.useQuery(
    undefined,
    {
      enabled: !!user,
      refetchInterval: 30000,
    }
  );

  const unreadCount = notifications?.filter((n: any) => !n.isRead).length ?? 0;

  useEffect(() => {
    if (!user) return;

    const handleNotification = (data: any) => {
      refetch();
      if (data.type === "new_message") {
        toast.info(data.message, {
          action: {
            label: "View",
            onClick: () => setLocation(`/chat/${data.relatedId}`),
          },
        });
      }
      if (data.type === "session_start" || data.type === "session_end") {
        refetch();
      }
    };

    const handleSessionStarted = (data: any) => {
      toast.info("Session has started!", {
        action: {
          label: "View",
          onClick: () => setLocation(`/bookings/${data.bookingId}`),
        },
      });
    };

    const handleSessionEnded = (data: any) => {
      toast.info("Session has ended.", {
        action: {
          label: "View",
          onClick: () => setLocation(`/bookings/${data.bookingId}`),
        },
      });
    };

    const handleEmergencyAlert = (data: any) => {
      toast.error(`Emergency alert from ${data.babysitterName}!`, {
        duration: 10000,
        action: {
          label: "View",
          onClick: () => setLocation(`/bookings/${data.bookingId}`),
        },
      });
    };

    onNotificationNew(handleNotification);
    const socket = getSocket();
    socket.on("session:started", handleSessionStarted);
    socket.on("session:ended", handleSessionEnded);
    socket.on("emergency:alert", handleEmergencyAlert);

    return () => {
      offNotificationNew();
      socket.off("session:started", handleSessionStarted);
      socket.off("session:ended", handleSessionEnded);
      socket.off("emergency:alert", handleEmergencyAlert);
    };
  }, [user, refetch, setLocation]);

  useEffect(() => {
    if (isCollapsed) setIsResizing(false);
  }, [isCollapsed]);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isResizing) return;
      const sidebarLeft = sidebarRef.current?.getBoundingClientRect().left ?? 0;
      const newWidth = e.clientX - sidebarLeft;
      if (newWidth >= MIN_WIDTH && newWidth <= MAX_WIDTH) {
        setSidebarWidth(newWidth);
      }
    };
    const handleMouseUp = () => setIsResizing(false);
    if (isResizing) {
      document.addEventListener("mousemove", handleMouseMove);
      document.addEventListener("mouseup", handleMouseUp);
      document.body.style.cursor = "col-resize";
      document.body.style.userSelect = "none";
    }
    return () => {
      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseup", handleMouseUp);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };
  }, [isResizing, setSidebarWidth]);

  return (
    <>
      <div className="relative" ref={sidebarRef}>
        <Sidebar
          collapsible="icon"
          className="border-r-0"
          disableTransition={isResizing}
        >
          <SidebarHeader className="h-16 justify-center">
            <div className="flex items-center gap-3 px-2 transition-all w-full">
              <button
                onClick={toggleSidebar}
                className="h-8 w-8 flex items-center justify-center hover:bg-accent rounded-lg transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring shrink-0"
                aria-label="Toggle navigation"
              >
                <PanelLeft className="h-4 w-4 text-muted-foreground" />
              </button>
              {!isCollapsed ? (
                <Link href="/" className="flex items-center gap-2 min-w-0">
                  <img
                    src="/logo-nav.png"
                    alt="BabySitter Connect"
                    className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg shadow-sm object-cover flex-shrink-0"
                  />
                  <span className="font-bold text-sm truncate">
                    BabySitter<span className="text-primary">Connect</span>
                  </span>
                </Link>
              ) : null}
            </div>
          </SidebarHeader>

          <SidebarContent className="gap-0">
            <div className="px-4 py-2">
              {!isCollapsed && (
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                  {effectiveRole === "parent" ? "Parent" : "Babysitter"}
                </p>
              )}
            </div>
            <SidebarMenu className="px-2 py-1">
              {menuItems.map(item => {
                const isActive = location === item.path;
                const isNotifications = item.path === "/notifications";
                return (
                  <SidebarMenuItem key={item.path}>
                    <SidebarMenuButton
                      isActive={isActive}
                      onClick={() => setLocation(item.path)}
                      tooltip={
                        isNotifications && unreadCount > 0
                          ? `${item.label} (${unreadCount})`
                          : item.label
                      }
                      className={`h-10 transition-all font-normal ${
                        isActive
                          ? "bg-primary/10 text-primary font-semibold"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {isNotifications && unreadCount > 0 ? (
                        <div className="relative">
                          <item.icon
                            className={`h-4 w-4 ${isActive ? "text-primary" : ""}`}
                          />
                          <span className="absolute -top-1.5 -right-1.5 w-2 h-2 bg-destructive rounded-full" />
                        </div>
                      ) : (
                        <item.icon
                          className={`h-4 w-4 ${isActive ? "text-primary" : ""}`}
                        />
                      )}
                      <span>{item.label}</span>
                      {isNotifications && unreadCount > 0 && (
                        <span className="ml-auto bg-destructive text-destructive-foreground text-xs font-medium rounded-full min-w-5 h-5 flex items-center justify-center px-1">
                          {unreadCount > 9 ? "9+" : unreadCount}
                        </span>
                      )}
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarContent>

          <SidebarFooter className="p-3 border-t border-border/50">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="flex items-center gap-3 rounded-lg px-1 py-1.5 hover:bg-accent/50 transition-colors w-full text-left group-data-[collapsible=icon]:justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  <Avatar className="h-9 w-9 border shrink-0">
                    <AvatarFallback className="text-xs font-medium bg-primary/10 text-primary">
                      {user?.name?.charAt(0).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex-1 min-w-0 group-data-[collapsible=icon]:hidden">
                    <p className="text-sm font-medium truncate leading-none">
                      {user?.name || "-"}
                    </p>
                    <p className="text-xs text-muted-foreground truncate mt-1">
                      {user?.email || "-"}
                    </p>
                  </div>
                  {!isCollapsed && user?.appRole && (
                    <Badge
                      variant="secondary"
                      className="text-[10px] px-1.5 py-0 capitalize"
                    >
                      {user.appRole}
                    </Badge>
                  )}
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuItem asChild>
                  <Link
                    href="/settings"
                    className="cursor-pointer flex items-center gap-2"
                  >
                    <LayoutDashboard className="h-4 w-4" />
                    Settings
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={handleLogout}
                  className="cursor-pointer text-destructive focus:text-destructive"
                >
                  <LogOut className="mr-2 h-4 w-4" />
                  <span>Sign out</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarFooter>
        </Sidebar>
        <div
          className={`absolute top-0 right-0 w-1 h-full cursor-col-resize hover:bg-primary/20 transition-colors ${isCollapsed ? "hidden" : ""}`}
          onMouseDown={() => {
            if (isCollapsed) return;
            setIsResizing(true);
          }}
          style={{ zIndex: 50 }}
        />
      </div>

      <SidebarInset>
        <div className="flex border-b h-14 items-center justify-between bg-background/95 px-2 backdrop-blur supports-[backdrop-filter]:backdrop-blur sticky top-0 z-40">
          <div className="flex items-center gap-2">
            <SidebarTrigger className="h-9 w-9 rounded-lg bg-background" />
            <div className="flex items-center gap-3">
              <div className="flex flex-col gap-1">
                <span className="tracking-tight text-foreground text-sm font-medium">
                  {activeMenuItem?.label ?? "Menu"}
                </span>
              </div>
            </div>
          </div>
          <Link href="/notifications">
            <Button
              variant="ghost"
              size="icon"
              className="relative min-w-11 min-h-11"
            >
              <Bell className="h-5 w-5" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 w-5 h-5 bg-destructive text-white text-xs rounded-full flex items-center justify-center font-medium">
                  {unreadCount > 9 ? "9+" : unreadCount}
                </span>
              )}
            </Button>
          </Link>
        </div>
        <main className="flex-1 p-4 md:p-6 lg:p-8">{children}</main>
      </SidebarInset>
    </>
  );
}

import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
import {
  Bell,
  ChevronDown,
  Heart,
  Home,
  LifeBuoy,
  LogOut,
  Menu,
  MessageCircle,
  Search,
  Settings,
  Shield,
  User,
  X,
  Baby,
} from "lucide-react";
import { useState, useEffect } from "react";
import { Link, useLocation } from "wouter";
import { onNotificationNew, offNotificationNew } from "@/lib/socket";
import { toast } from "sonner";

export default function Navbar() {
  const { user, isAuthenticated, logout } = useAuth();
  const [location, navigate] = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  const { data: notifications, refetch } = trpc.notifications.list.useQuery(
    undefined,
    {
      enabled: isAuthenticated,
      refetchInterval: 30000,
    }
  );

  const unreadCount = notifications?.filter((n: any) => !n.isRead).length ?? 0;

  useEffect(() => {
    if (!isAuthenticated) return;

    const handleNotification = (data: any) => {
      refetch();
      if (data.type === "new_message") {
        toast.info(data.message, {
          action: {
            label: "View",
            onClick: () => navigate(`/chat/${data.relatedId}`),
          },
        });
      }
    };

    onNotificationNew(handleNotification);
    return () => offNotificationNew();
  }, [isAuthenticated, refetch, navigate]);

  const isAdmin = user?.role === "admin" || user?.appRole === "admin";
  const isBabysitter = !isAdmin && user?.appRole === "babysitter";
  const isParent = !isAdmin && (user?.appRole === "parent" || !user?.appRole);

  const handleLogout = async () => {
    await logout();
    navigate("/");
  };

  const dashboardPath = isAdmin
    ? "/admin"
    : isBabysitter
      ? "/babysitter-dashboard"
      : "/dashboard";

  const navLinks = [
    { href: "/search", label: "Find Babysitters", icon: Search },
    ...(isAuthenticated
      ? [{ href: dashboardPath, label: "Dashboard", icon: Home }]
      : []),
    ...(isAuthenticated && !isBabysitter && !isAdmin
      ? [{ href: "/favorites", label: "Favorites", icon: Heart }]
      : []),
  ];

  return (
    <nav className="sticky top-0 z-50 bg-white/95 backdrop-blur-sm border-b border-border shadow-sm">
      <div className="container">
        <div className="flex items-center justify-between h-16">
          {/* Logo */}
          <Link href="/" className="flex items-center gap-2 flex-shrink-0">
            <img
              src="/logo-nav.png"
              alt="BabySitter Connect"
              className="w-10 h-10 sm:w-12 sm:h-12 rounded-lg shadow-sm object-cover"
            />
            <span className="font-bold text-lg text-foreground hidden sm:block">
              BabySitter<span className="text-primary">Connect</span>
            </span>
          </Link>

          {/* Desktop Nav */}
          <div className="hidden md:flex items-center gap-1">
            {navLinks.map(link => {
              const isActive = location === link.href;
              return (
                <Link key={link.href} href={link.href}>
                  <Button
                    variant="ghost"
                    size="sm"
                    className={`gap-2 relative ${
                      isActive
                        ? "text-primary font-semibold"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <link.icon className="w-4 h-4" />
                    {link.label}
                    {isActive && (
                      <span className="absolute -bottom-[1px] left-1/2 -translate-x-1/2 w-8 h-0.5 bg-primary rounded-full" />
                    )}
                  </Button>
                </Link>
              );
            })}
          </div>

          {/* Right side */}
          <div className="flex items-center gap-2">
            {/* Quick search (desktop) */}
            <Link href="/search" className="hidden md:flex">
              <Button
                variant="ghost"
                size="icon"
                className="text-muted-foreground min-w-11 min-h-11"
              >
                <Search className="w-5 h-5" />
              </Button>
            </Link>

            {isAuthenticated ? (
              <>
                {/* Notifications */}
                <Link href="/notifications">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="relative min-w-11 min-h-11"
                  >
                    <Bell className="w-5 h-5" />
                    {unreadCount > 0 && (
                      <span className="absolute -top-1 -right-1 w-5 h-5 bg-destructive text-white text-xs rounded-full flex items-center justify-center font-medium animate-in zoom-in duration-200">
                        {unreadCount > 9 ? "9+" : unreadCount}
                      </span>
                    )}
                  </Button>
                </Link>

                {/* User Menu */}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" className="gap-2 px-2">
                      <Avatar className="w-8 h-8">
                        <AvatarImage src={user?.profilePhotoUrl ?? undefined} />
                        <AvatarFallback className="bg-primary text-white text-sm font-semibold">
                          {user?.name?.charAt(0)?.toUpperCase() ?? "U"}
                        </AvatarFallback>
                      </Avatar>
                      <span className="hidden sm:block text-sm font-medium max-w-24 truncate">
                        {user?.name ?? "Account"}
                      </span>
                      <ChevronDown className="w-4 h-4 text-muted-foreground" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-56">
                    <DropdownMenuLabel>
                      <div className="flex flex-col gap-0.5">
                        <span className="font-semibold">{user?.name}</span>
                        <span className="text-xs text-muted-foreground font-normal">
                          {user?.email}
                        </span>
                        {user?.appRole && (
                          <Badge
                            variant="secondary"
                            className="w-fit text-xs mt-1 capitalize"
                          >
                            {user.appRole}
                          </Badge>
                        )}
                      </div>
                    </DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem asChild>
                      <Link
                        href={dashboardPath}
                        className="flex items-center gap-2 cursor-pointer"
                      >
                        <Home className="w-4 h-4" />
                        Dashboard
                      </Link>
                    </DropdownMenuItem>
                    {!isBabysitter && !isAdmin && (
                      <>
                        <DropdownMenuItem asChild>
                          <Link
                            href="/bookings"
                            className="flex items-center gap-2 cursor-pointer"
                          >
                            <MessageCircle className="w-4 h-4" />
                            My Bookings
                          </Link>
                        </DropdownMenuItem>
                        <DropdownMenuItem asChild>
                          <Link
                            href="/favorites"
                            className="flex items-center gap-2 cursor-pointer"
                          >
                            <Heart className="w-4 h-4" />
                            Favorites
                          </Link>
                        </DropdownMenuItem>
                      </>
                    )}
                    {isBabysitter && (
                      <>
                        <DropdownMenuItem asChild>
                          <Link
                            href="/babysitter-dashboard/jobs"
                            className="flex items-center gap-2 cursor-pointer"
                          >
                            <MessageCircle className="w-4 h-4" />
                            Job Requests
                          </Link>
                        </DropdownMenuItem>
                        <DropdownMenuItem asChild>
                          <Link
                            href="/babysitter-dashboard/earnings"
                            className="flex items-center gap-2 cursor-pointer"
                          >
                            <Settings className="w-4 h-4" />
                            Earnings
                          </Link>
                        </DropdownMenuItem>
                      </>
                    )}
                    {isAdmin && (
                      <DropdownMenuItem asChild>
                        <Link
                          href="/admin"
                          className="flex items-center gap-2 cursor-pointer"
                        >
                          <Shield className="w-4 h-4" />
                          Admin Panel
                        </Link>
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuSeparator />
                    <DropdownMenuItem asChild>
                      <Link
                        href="/settings"
                        className="flex items-center gap-2 cursor-pointer"
                      >
                        <User className="w-4 h-4" />
                        Profile Settings
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                      <Link
                        href="/support"
                        className="flex items-center gap-2 cursor-pointer"
                      >
                        <LifeBuoy className="w-4 h-4" />
                        Help & Support
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onClick={handleLogout}
                      className="text-destructive focus:text-destructive cursor-pointer"
                    >
                      <LogOut className="w-4 h-4 mr-2" />
                      Sign Out
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </>
            ) : (
              <div className="flex items-center gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => navigate("/login")}
                >
                  Sign In
                </Button>
                <Button
                  size="sm"
                  className="hidden sm:flex"
                  onClick={() => navigate("/login")}
                >
                  Get Started
                </Button>
              </div>
            )}

            {/* Mobile menu toggle */}
            <Button
              variant="ghost"
              size="icon"
              className="md:hidden min-w-11 min-h-11"
              onClick={() => setMobileOpen(!mobileOpen)}
            >
              {mobileOpen ? (
                <X className="w-5 h-5" />
              ) : (
                <Menu className="w-5 h-5" />
              )}
            </Button>
          </div>
        </div>

        {/* Mobile Menu */}
        {mobileOpen && (
          <div className="md:hidden border-t border-border py-3 space-y-1 animate-in slide-in-from-top-2 duration-200">
            <Link href="/search" onClick={() => setMobileOpen(false)}>
              <Button variant="ghost" className="w-full justify-start gap-2">
                <Search className="w-4 h-4" /> Find Babysitters
              </Button>
            </Link>
            {isAuthenticated && (
              <>
                <Link href={dashboardPath} onClick={() => setMobileOpen(false)}>
                  <Button
                    variant="ghost"
                    className="w-full justify-start gap-2"
                  >
                    <Home className="w-4 h-4" /> Dashboard
                  </Button>
                </Link>
                {!isBabysitter && (
                  <Link href="/bookings" onClick={() => setMobileOpen(false)}>
                    <Button
                      variant="ghost"
                      className="w-full justify-start gap-2"
                    >
                      <MessageCircle className="w-4 h-4" /> My Bookings
                    </Button>
                  </Link>
                )}
                <Link
                  href="/notifications"
                  onClick={() => setMobileOpen(false)}
                >
                  <Button
                    variant="ghost"
                    className="w-full justify-start gap-2"
                  >
                    <Bell className="w-4 h-4" /> Notifications
                    {unreadCount > 0 && (
                      <Badge className="ml-auto">{unreadCount}</Badge>
                    )}
                  </Button>
                </Link>
                <Link href="/support" onClick={() => setMobileOpen(false)}>
                  <Button
                    variant="ghost"
                    className="w-full justify-start gap-2"
                  >
                    <LifeBuoy className="w-4 h-4" /> Help & Support
                  </Button>
                </Link>
              </>
            )}
            {!isAuthenticated && (
              <>
                <Link href="/login" onClick={() => setMobileOpen(false)}>
                  <Button
                    variant="ghost"
                    className="w-full justify-start gap-2"
                  >
                    Sign In
                  </Button>
                </Link>
                <Link href="/login" onClick={() => setMobileOpen(false)}>
                  <Button className="w-full justify-start gap-2">
                    <Baby className="w-4 h-4" /> Get Started
                  </Button>
                </Link>
              </>
            )}
          </div>
        )}
      </div>
    </nav>
  );
}

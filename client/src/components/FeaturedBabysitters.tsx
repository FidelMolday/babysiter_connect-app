import { useState, useEffect } from "react";
import { trpc } from "@/lib/trpc";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Star, Heart, Shield, Clock } from "lucide-react";
import { useLocation } from "wouter";
import { formatPrice } from "@/lib/utils";
import { detectUserCurrency } from "@/lib/currency";
import { useAuth } from "@/_core/hooks/useAuth";
import { toast } from "sonner";

function getDayAvail(slots: any[]): boolean[] {
  const avail = [false, false, false, false, false, false, false];
  for (const s of slots) {
    if (s.dayOfWeek !== null && s.isRecurring) {
      const idx = s.dayOfWeek === 0 ? 6 : s.dayOfWeek - 1;
      avail[idx] = true;
    }
  }
  return avail;
}

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function Card({
  result,
  viewerCurrency,
}: {
  result: any;
  viewerCurrency: string;
}) {
  const { isAuthenticated } = useAuth();
  const [, navigate] = useLocation();
  const addFav = trpc.favorites.add.useMutation();
  const removeFav = trpc.favorites.remove.useMutation();
  const { profile, user } = result;
  const [isFav, setIsFav] = useState(result.isFavorite ?? false);
  const [favLoading, setFavLoading] = useState(false);
  const isVerified = profile?.verificationStatus === "verified";
  const rating = Number(profile?.averageRating ?? 0);
  const reviews = profile?.totalReviews ?? 0;
  const isKenyan = profile?.country === "Kenya" || profile?.country === "KE";
  const hourlyRate = Number(profile?.hourlyRate ?? 0);
  const dailyRate = Number(profile?.dailyRate ?? 0);
  const monthlyRate = Number(profile?.monthlyRate ?? 0);
  const yearsExp = Number(profile?.yearsExperience ?? 0);
  const completedBookings = result.completedBookings ?? 0;
  const avgResponseMin = profile?.averageResponseMinutes ?? null;
  const rawLastActive = profile?.lastActiveAt ?? null;
  const lastActiveAt = rawLastActive
    ? new Date(
        rawLastActive.includes("T")
          ? rawLastActive
          : rawLastActive.replace(" ", "T") + "Z"
      )
    : null;
  const now = Date.now();
  const isOnline = lastActiveAt && now - lastActiveAt.getTime() < 5 * 60 * 1000;
  const isRecentlyActive =
    lastActiveAt && now - lastActiveAt.getTime() < 60 * 60 * 1000;
  const nameInitial = user.name?.charAt(0) ?? "?";

  const servicesList: string[] = (() => {
    try {
      return JSON.parse(profile?.servicesOffered ?? "[]");
    } catch {
      return [];
    }
  })();
  const langList: string[] = (() => {
    try {
      return JSON.parse(profile?.languages ?? "[]");
    } catch {
      return [];
    }
  })();
  const dayAvail = getDayAvail(result.availabilitySlots ?? []);
  const age = profile?.dateOfBirth
    ? new Date().getFullYear() - new Date(profile.dateOfBirth).getFullYear()
    : null;

  return (
    <div className="flex flex-col border border-border rounded-xl overflow-hidden hover:shadow-lg hover:border-primary/20 transition-all duration-200 cursor-pointer bg-white group">
      <div
        className="relative w-full h-48 sm:h-56 bg-muted overflow-hidden flex-shrink-0"
        onClick={() => navigate(`/babysitter/${user.id}`)}
      >
        {user.profilePhotoUrl ? (
          <img
            src={user.profilePhotoUrl}
            alt={user.name}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center bg-primary/5">
            <span className="text-5xl font-bold text-primary/30">
              {nameInitial}
            </span>
          </div>
        )}

        <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5 bg-white/90 backdrop-blur-sm rounded-full px-2.5 py-1 text-xs font-medium shadow-sm">
          <span
            className={`w-2 h-2 rounded-full ${isOnline ? "bg-green-500" : "bg-gray-300"}`}
          />
          {isOnline ? "Online" : isRecentlyActive ? "Away" : "Offline"}
        </div>

        <button
          onClick={async e => {
            e.stopPropagation();
            if (!isAuthenticated) {
              toast.error("Please sign in to save favorites");
              return;
            }
            if (favLoading) return;
            setFavLoading(true);
            try {
              if (isFav) {
                await removeFav.mutateAsync({ babysitterId: user.id });
                setIsFav(false);
              } else {
                await addFav.mutateAsync({ babysitterId: user.id });
                setIsFav(true);
              }
            } catch {
              toast.error("Failed to update favorite");
            } finally {
              setFavLoading(false);
            }
          }}
          className="absolute top-2.5 right-2.5 bg-white/90 backdrop-blur-sm rounded-full p-2 shadow-sm hover:bg-white transition-colors"
        >
          <Heart
            className={`w-4 h-4 ${favLoading ? "opacity-50" : ""} ${isFav ? "fill-red-500 text-red-500" : "text-gray-500"}`}
          />
        </button>

        {isKenyan ? (
          dailyRate > 0 && (
            <div className="absolute bottom-2.5 left-2.5 bg-black/70 text-white text-sm font-bold px-3 py-1 rounded-full backdrop-blur-sm">
              {formatPrice(dailyRate, viewerCurrency, true, undefined, "KES")}
              <span className="font-normal text-xs text-white/80">/day</span>
            </div>
          )
        ) : (
          hourlyRate > 0 && (
            <div className="absolute bottom-2.5 left-2.5 bg-black/70 text-white text-sm font-bold px-3 py-1 rounded-full backdrop-blur-sm">
              {formatPrice(hourlyRate, viewerCurrency, true)}
              <span className="font-normal text-xs text-white/80">/hr</span>
            </div>
          )
        )}
      </div>

      <div
        className="flex flex-col flex-1 p-4"
        onClick={() => navigate(`/babysitter/${user.id}`)}
      >
        <div className="flex items-center gap-1.5 mb-2 flex-wrap">
          <h3 className="font-bold text-base truncate text-foreground group-hover:text-primary transition-colors">
            {user.name}
          </h3>
          {isVerified && (
            <Shield className="w-4 h-4 text-emerald-500 flex-shrink-0" />
          )}
          {yearsExp > 0 && (
            <span className="text-[11px] text-muted-foreground bg-muted px-1.5 py-0.5 rounded">
              {yearsExp}yr
            </span>
          )}
          {age && (
            <span className="text-[11px] text-muted-foreground bg-muted px-1.5 py-0.5 rounded">
              {age}yo
            </span>
          )}
          {completedBookings > 0 && (
            <span className="text-[11px] text-muted-foreground bg-muted px-1.5 py-0.5 rounded">
              {completedBookings} jobs
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 mb-2 text-sm">
          <div className="flex items-center gap-1">
            <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
            <span className="font-semibold">
              {rating > 0 ? rating.toFixed(1) : "\u2014"}
            </span>
            {reviews > 0 && (
              <span className="text-muted-foreground">({reviews})</span>
            )}
          </div>
        </div>

        {avgResponseMin != null && (
          <div className="flex items-center gap-1 text-xs text-muted-foreground mb-2.5">
            <Clock className="w-3 h-3" />
            <span>
              Responds in ~
              {avgResponseMin < 60
                ? `${Math.round(avgResponseMin)}m`
                : `${Math.round(avgResponseMin / 60)}h`}
            </span>
          </div>
        )}

        <div className="flex flex-wrap gap-1 mb-3">
          {isVerified && (
            <span className="inline-flex items-center gap-0.5 text-[11px] text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded font-medium">
              <Shield className="w-3 h-3" />
              Verified
            </span>
          )}
        </div>

        <div className="mb-3">
          <div className="flex items-center gap-1">
            {DAYS.map((day, i) => (
              <div
                key={day}
                className="flex flex-col items-center gap-0.5"
                title={day}
              >
                <span className="text-[10px] text-muted-foreground uppercase">
                  {day.slice(0, 2)}
                </span>
                <div
                  className={`w-3.5 h-3.5 rounded-[3px] ${dayAvail[i] ? "bg-emerald-400" : "bg-gray-200"}`}
                />
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap gap-1 mb-3">
          {servicesList.slice(0, 3).map((s: string, i: number) => (
            <Badge
              key={i}
              variant="outline"
              className="text-[10px] px-1.5 py-0 h-5 text-muted-foreground"
            >
              {s}
            </Badge>
          ))}
          {servicesList.length > 3 && (
            <Badge
              variant="outline"
              className="text-[10px] px-1.5 py-0 h-5 text-muted-foreground"
            >
              +{servicesList.length - 3}
            </Badge>
          )}
          {langList.length > 0 && (
            <Badge
              variant="outline"
              className="text-[10px] px-1.5 py-0 h-5 text-muted-foreground"
            >
              {langList[0]}
            </Badge>
          )}
        </div>

        <div className="flex-1" />

        <div className="flex items-center gap-2 text-sm mb-3 pt-2 border-t border-border">
          {isKenyan ? (
            <>
              {dailyRate > 0 && (
                <span className="font-bold text-foreground">
                  {formatPrice(dailyRate, viewerCurrency, true, undefined, "KES")}
                  <span className="font-normal text-xs text-muted-foreground">/day</span>
                </span>
              )}
              {monthlyRate > 0 && (
                <span className="text-muted-foreground text-xs">
                  {formatPrice(monthlyRate, viewerCurrency, true, undefined, "KES")}
                  <span className="text-muted-foreground">/mo</span>
                </span>
              )}
            </>
          ) : (
            <>
              {hourlyRate > 0 && (
                <span className="font-bold text-foreground">
                  {formatPrice(hourlyRate, viewerCurrency, true)}
                  <span className="font-normal text-xs text-muted-foreground">/hr</span>
                </span>
              )}
              {dailyRate > 0 && (
                <span className="text-muted-foreground text-xs">
                  {formatPrice(dailyRate, viewerCurrency, true)}
                  <span className="text-muted-foreground">/day</span>
                </span>
              )}
            </>
          )}
        </div>

        <Button
          size="sm"
          className="w-full h-9 text-xs"
          onClick={e => {
            e.stopPropagation();
            navigate(`/babysitter/${user.id}`);
          }}
        >
          View Profile
        </Button>
      </div>
    </div>
  );
}

export default function FeaturedBabysitters() {
  const [viewerCurrency, setViewerCurrency] = useState("USD");
  const [userCountry, setUserCountry] = useState<string | undefined>();
  const { user } = useAuth();
  const isAdmin = user?.appRole === "admin" || user?.role === "admin";
  useEffect(() => {
    detectUserCurrency()
      .then(setViewerCurrency)
      .catch(() => {});
    import("@/lib/currency")
      .then(mod => mod.detectUserCountry())
      .then(setUserCountry)
      .catch(() => {});
  }, []);

  const { data: babysitters, isLoading } = trpc.babysitters.search.useQuery(
    { limit: 10, ...(isAdmin ? {} : { country: userCountry }) },
    { enabled: true }
  );

  if (isLoading) {
    return (
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
        {[1, 2, 3].map(i => (
          <div
            key={i}
            className="flex flex-col border border-border rounded-xl overflow-hidden bg-white"
          >
            <div className="w-full h-48 sm:h-56 bg-muted animate-pulse" />
            <div className="p-4 space-y-3">
              <div className="h-5 bg-muted rounded animate-pulse w-3/4" />
              <div className="h-4 bg-muted rounded animate-pulse w-1/3" />
              <div className="h-4 bg-muted rounded animate-pulse w-1/2" />
              <div className="h-9 bg-muted rounded animate-pulse" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (!babysitters || babysitters.length === 0) {
    return (
      <div className="text-center py-12 bg-white rounded-xl border border-dashed border-border">
        <Heart className="w-12 h-12 text-muted-foreground mx-auto mb-3" />
        <p className="text-muted-foreground">
          No featured babysitters available at the moment.
        </p>
      </div>
    );
  }

  return (
    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
      {babysitters.map((result: any) => (
        <Card
          key={result.user.id}
          result={result}
          viewerCurrency={viewerCurrency}
        />
      ))}
    </div>
  );
}

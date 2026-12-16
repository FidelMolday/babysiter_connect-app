import { useState, useMemo, useEffect } from "react";
import { useLocation } from "wouter";
import DashboardLayout from "@/components/DashboardLayout";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Slider } from "@/components/ui/slider";
import { Checkbox } from "@/components/ui/checkbox";
import SEOHead from "@/components/SEOHead";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Filter,
  Heart,
  MapPin,
  Search,
  Star,
  SlidersHorizontal,
  Shield,
  Clock,
  ChevronDown,
  X,
  Navigation,
} from "lucide-react";
import { useAuth } from "@/_core/hooks/useAuth";
import { toast } from "sonner";
import { formatPrice } from "@/lib/utils";
import { detectUserCurrency } from "@/lib/currency";
import LocationSearch from "@/components/LocationSearch";
import MapView from "@/components/Map";

type SortOption =
  | "recommended"
  | "rating"
  | "price-asc"
  | "price-desc"
  | "distance"
  | "experience";

const SORT_OPTIONS: { value: SortOption; label: string }[] = [
  { value: "recommended", label: "Recommended" },
  { value: "rating", label: "Highest Rated" },
  { value: "price-asc", label: "Price: Low to High" },
  { value: "price-desc", label: "Price: High to Low" },
  { value: "distance", label: "Nearest First" },
  { value: "experience", label: "Most Experienced" },
];

const RECENT_SEARCHES_KEY = "recentSearches";

function getRecentSearches(): string[] {
  try {
    const stored = localStorage.getItem(RECENT_SEARCHES_KEY);
    return stored ? JSON.parse(stored) : [];
  } catch {
    return [];
  }
}

function addRecentSearch(city: string) {
  if (!city) return;
  try {
    const existing = getRecentSearches().filter(
      s => s.toLowerCase() !== city.toLowerCase()
    );
    const updated = [city, ...existing].slice(0, 5);
    localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(updated));
  } catch {
    /* ignore */
  }
}

function BabysitterCard({
  result,
  onFavorite,
  viewerCurrency,
}: {
  result: any;
  onFavorite?: (id: number, newState: boolean) => void;
  viewerCurrency: string;
}) {
  const [, navigate] = useLocation();
  const { isAuthenticated } = useAuth();
  const { profile, user } = result;
  const addFav = trpc.favorites.add.useMutation();
  const removeFav = trpc.favorites.remove.useMutation();
  const [isFav, setIsFav] = useState(result.isFavorite ?? false);
  const [favLoading, setFavLoading] = useState(false);
  const isVerified = profile?.verificationStatus === "verified";
  const rating = Number(profile?.averageRating ?? 0);
  const reviews = profile?.totalReviews ?? 0;
  const isKenyan = profile?.country === "Kenya" || profile?.country === "KE";
  const hourlyRate = Number(profile?.hourlyRate ?? 0);
  const dailyRate = Number(profile?.dailyRate ?? 0);
  const monthlyRate = Number(profile?.monthlyRate ?? 0);
  const primaryRate = isKenyan ? dailyRate : hourlyRate;
  const yearsExp = Number(profile?.yearsExperience ?? 0);
  const distanceKm = result.distanceKm;
  const completedBookings = result.completedBookings ?? 0;
  const certList: string[] = (() => {
    try {
      return JSON.parse(profile?.certifications ?? "[]");
    } catch {
      return [];
    }
  })();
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
  const availability: string[] = (() => {
    try {
      return JSON.parse(profile?.availability ?? "[]");
    } catch {
      return [];
    }
  })();
  const rawLastActive = profile?.lastActiveAt ?? null;
  const lastActiveAt = rawLastActive
    ? new Date(
        rawLastActive.includes("T")
          ? rawLastActive
          : rawLastActive.replace(" ", "T") + "Z"
      )
    : null;
  const avgResponseMin = profile?.averageResponseMinutes ?? null;
  const now = Date.now();
  const isOnline = lastActiveAt && now - lastActiveAt.getTime() < 5 * 60 * 1000;
  const isRecentlyActive =
    lastActiveAt && now - lastActiveAt.getTime() < 60 * 60 * 1000;
  const nameInitial = user.name?.charAt(0) ?? "?";
  const age = profile?.dateOfBirth
    ? new Date().getFullYear() - new Date(profile.dateOfBirth).getFullYear()
    : null;

  const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

  return (
    <div className="flex flex-col border border-border rounded-xl overflow-hidden hover:shadow-lg hover:border-primary/20 transition-all duration-200 cursor-pointer bg-white group">
      {/* Photo */}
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

        {/* Online indicator */}
        <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5 bg-white/90 backdrop-blur-sm rounded-full px-2.5 py-1 text-xs font-medium shadow-sm">
          <span
            className={`w-2 h-2 rounded-full ${isOnline ? "bg-green-500" : "bg-gray-300"}`}
          />
          {isOnline ? "Online" : isRecentlyActive ? "Away" : "Offline"}
        </div>

        {/* Favorite button */}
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
                onFavorite?.(user.id, false);
              } else {
                await addFav.mutateAsync({ babysitterId: user.id });
                setIsFav(true);
                onFavorite?.(user.id, true);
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

        {/* Price badge */}
        {primaryRate > 0 && (
          <div className="absolute bottom-2.5 left-2.5 bg-black/70 text-white text-sm font-bold px-3 py-1 rounded-full backdrop-blur-sm">
            {formatPrice(primaryRate, viewerCurrency, true, undefined, isKenyan ? "KES" : undefined)}
            <span className="font-normal text-xs text-white/80">
              {isKenyan ? "/day" : "/hr"}
            </span>
          </div>
        )}
      </div>

      {/* Content */}
      <div
        className="flex flex-col flex-1 p-4"
        onClick={() => navigate(`/babysitter/${user.id}`)}
      >
        {/* Name + badges */}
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

        {/* Rating + distance */}
        <div className="flex items-center gap-1.5 mb-2 text-sm">
          <div className="flex items-center gap-1">
            <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
            <span className="font-semibold">
              {rating > 0 ? rating.toFixed(1) : "—"}
            </span>
            {reviews > 0 && (
              <span className="text-muted-foreground">({reviews})</span>
            )}
          </div>
          {distanceKm != null && (
            <>
              <span className="text-muted-foreground">·</span>
              <span className="text-muted-foreground">
                {distanceKm < 1
                  ? `${Math.round(distanceKm * 1000)}m`
                  : `${distanceKm.toFixed(1)}km`}
              </span>
            </>
          )}
        </div>

        {/* Response time */}
        {avgResponseMin != null && avgResponseMin > 0 && (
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

        {/* Verifications */}
        <div className="flex flex-wrap gap-1 mb-3">
          {isVerified && (
            <span className="inline-flex items-center gap-0.5 text-[11px] text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded font-medium">
              <Shield className="w-3 h-3" />
              Verified
            </span>
          )}
          {profile?.backgroundCheck === "completed" && (
            <span className="inline-flex items-center gap-0.5 text-[11px] text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded font-medium">
              ✓ Background Check
            </span>
          )}
          {profile?.firstAidCertified && (
            <span className="inline-flex items-center gap-0.5 text-[11px] text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded font-medium">
              ✓ First Aid/CPR
            </span>
          )}
        </div>

        {/* Weekly availability dots */}
        {availability.length > 0 && (
          <div className="mb-3">
            <div className="flex items-center gap-1">
              {DAYS.map((day, i) => {
                const avail = availability[i] === "available";
                return (
                  <div
                    key={day}
                    className="flex flex-col items-center gap-0.5"
                    title={day}
                  >
                    <span className="text-[10px] text-muted-foreground uppercase">
                      {day.slice(0, 2)}
                    </span>
                    <div
                      className={`w-3.5 h-3.5 rounded-[3px] ${avail ? "bg-emerald-400" : "bg-gray-200"}`}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Skill chips */}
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
          {certList.length > 0 &&
            servicesList.length === 0 &&
            certList.slice(0, 3).map((c: string, i: number) => (
              <Badge
                key={i}
                variant="outline"
                className="text-[10px] px-1.5 py-0 h-5 text-muted-foreground"
              >
                {c}
              </Badge>
            ))}
          {langList.length > 0 && (
            <Badge
              variant="outline"
              className="text-[10px] px-1.5 py-0 h-5 text-muted-foreground"
            >
              {langList[0]}
            </Badge>
          )}
        </div>

        {/* Spacer */}
        <div className="flex-1" />

        {/* Pricing */}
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

        {/* View Profile button */}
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

function FilterPanel({
  filters,
  onChange,
}: {
  filters: any;
  onChange: (f: any) => void;
}) {
  return (
    <div className="space-y-6">
      {/* Hourly Rate */}
      <div>
        <Label className="mb-3 block text-sm font-medium">Hourly Rate</Label>
        <div className="flex items-center justify-between text-sm text-muted-foreground mb-2">
          <span>${filters.minRate}</span>
          <span>${filters.maxRate}+</span>
        </div>
        <Slider
          min={10}
          max={100}
          step={5}
          value={[filters.minRate, filters.maxRate]}
          onValueChange={([min, max]: [number, number]) =>
            onChange({ ...filters, minRate: min, maxRate: max })
          }
          className="mt-2"
        />
      </div>

      {/* Minimum Rating */}
      <div>
        <Label className="mb-3 block text-sm font-medium">Minimum Rating</Label>
        <div className="grid grid-cols-3 gap-2">
          {[0, 3, 4, 4.5, 5].map(rating => (
            <Button
              key={rating}
              variant={filters.minRating === rating ? "default" : "outline"}
              size="sm"
              className="text-xs h-8"
              onClick={() => onChange({ ...filters, minRating: rating })}
            >
              {rating === 0 ? "Any" : `${rating}+`}
            </Button>
          ))}
        </div>
      </div>

      {/* Experience Level */}
      <div>
        <Label className="mb-3 block text-sm font-medium">Experience</Label>
        <div className="grid grid-cols-2 gap-2">
          {[
            { value: 0, label: "Any" },
            { value: 2, label: "2+ years" },
            { value: 5, label: "5+ years" },
          ].map(opt => (
            <Button
              key={opt.value}
              variant={
                filters.yearsExperience === opt.value ? "default" : "outline"
              }
              size="sm"
              className="text-xs h-8"
              onClick={() =>
                onChange({
                  ...filters,
                  yearsExperience:
                    filters.yearsExperience === opt.value ? 0 : opt.value,
                })
              }
            >
              {opt.label}
            </Button>
          ))}
        </div>
      </div>

      {/* Age Groups */}
      <div>
        <Label className="mb-3 block text-sm font-medium">Age Groups</Label>
        <div className="space-y-2">
          {[
            { value: "infant", label: "Infant (0-1)" },
            { value: "toddler", label: "Toddler (1-3)" },
            { value: "preschool", label: "Preschool (3-5)" },
            { value: "school-age", label: "School-age (5+)" },
          ].map(age => (
            <div key={age.value} className="flex items-center gap-2">
              <Checkbox
                id={`age-${age.value}`}
                checked={filters.ageGroups.includes(age.value)}
                onCheckedChange={checked => {
                  const next = checked
                    ? [...filters.ageGroups, age.value]
                    : filters.ageGroups.filter((a: string) => a !== age.value);
                  onChange({ ...filters, ageGroups: next });
                }}
              />
              <label
                htmlFor={`age-${age.value}`}
                className="text-sm cursor-pointer"
              >
                {age.label}
              </label>
            </div>
          ))}
        </div>
      </div>

      {/* Special Needs */}
      <div>
        <div className="flex items-center gap-2">
          <Checkbox
            id="special-needs-filter"
            checked={filters.specialNeeds}
            onCheckedChange={checked =>
              onChange({ ...filters, specialNeeds: checked === true })
            }
          />
          <label
            htmlFor="special-needs-filter"
            className="text-sm cursor-pointer"
          >
            Has special needs experience
          </label>
        </div>
      </div>

      <Button
        variant="outline"
        size="sm"
        className="w-full"
        onClick={() =>
          onChange({
            minRate: 10,
            maxRate: 100,
            minRating: 0,
            certifications: [],
            languages: [],
            specialNeeds: false,
            yearsExperience: 0,
            ageGroups: [],
            includeUnverified: false,
          })
        }
      >
        Clear All Filters
      </Button>
    </div>
  );
}

export default function SearchBabysitters() {
  const params = new URLSearchParams(window.location.search);
  const [city, setCity] = useState(params.get("city") ?? "");
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(
    params.has("lat") && params.has("lng")
      ? { lat: Number(params.get("lat")), lng: Number(params.get("lng")) }
      : null
  );
  const [resolvedLocation, setResolvedLocation] = useState<string | null>(
    params.get("loc") ?? null
  );
  const [showRecentSearches, setShowRecentSearches] = useState(false);
  const [userCountry, setUserCountry] = useState<string | undefined>();
  const radii = [50, 100, 200, 500];

  // Detect viewer's country on mount
  useEffect(() => {
    import("@/lib/currency")
      .then(mod => mod.detectUserCountry())
      .then(setUserCountry)
      .catch(() => {});
  }, []);

  const [radiusIndex, setRadiusIndex] = useState(() => {
    const p = new URLSearchParams(window.location.search);
    return p.has("radius") ? radii.indexOf(Number(p.get("radius"))) : 0;
  });
  const radiusKm = radii[radiusIndex];
  const [isLocating, setIsLocating] = useState(false);
  const [viewMode, setViewMode] = useState<"card" | "list" | "map">(
    params.get("view") === "list" ? "list" : "card"
  );
  const [sortBy, setSortBy] = useState<SortOption>(
    (params.get("sort") as SortOption) ?? "recommended"
  );
  const initFiltersFromUrl = () => {
    const p = new URLSearchParams(window.location.search);
    return {
      minRate: p.has("minRate") ? Number(p.get("minRate")) : 10,
      maxRate: p.has("maxRate") ? Number(p.get("maxRate")) : 100,
      minRating: p.has("minRating") ? Number(p.get("minRating")) : 0,
      certifications: p.get("certifications")?.split(",").filter(Boolean) ?? [],
      languages: p.get("languages")?.split(",").filter(Boolean) ?? [],
      specialNeeds: p.get("specialNeeds") === "true",
      yearsExperience: p.has("exp") ? Number(p.get("exp")) : 0,
      ageGroups: p.get("ageGroups")?.split(",").filter(Boolean) ?? [],
      includeUnverified: p.get("includeUnverified") === "true",
    };
  };
  const [filters, setFilters] = useState(initFiltersFromUrl);

  // Sync state to URL query params
  useEffect(() => {
    const p = new URLSearchParams();
    if (city) p.set("city", city);
    if (coords) {
      p.set("lat", String(coords.lat));
      p.set("lng", String(coords.lng));
    }
    if (resolvedLocation) p.set("loc", resolvedLocation);
    if (radiusIndex > 0) p.set("radius", String(radii[radiusIndex]));
    if (viewMode !== "card") p.set("view", viewMode);
    if (sortBy !== "recommended") p.set("sort", sortBy);
    if (filters.minRate > 10) p.set("minRate", String(filters.minRate));
    if (filters.maxRate < 100) p.set("maxRate", String(filters.maxRate));
    if (filters.minRating > 0) p.set("minRating", String(filters.minRating));
    if (filters.certifications.length > 0)
      p.set("certifications", filters.certifications.join(","));
    if (filters.languages.length > 0)
      p.set("languages", filters.languages.join(","));
    if (filters.specialNeeds) p.set("specialNeeds", "true");
    if (filters.yearsExperience > 0)
      p.set("exp", String(filters.yearsExperience));
    if (filters.ageGroups.length > 0)
      p.set("ageGroups", filters.ageGroups.join(","));
    if (filters.includeUnverified) p.set("includeUnverified", "true");
    const qs = p.toString();
    // Only push if params actually changed to avoid loops
    const current = window.location.search.replace(/^\?/, "");
    if (qs !== current) {
      navigate("/search" + (qs ? "?" + qs : ""), { replace: true });
    }
  }, [city, coords, resolvedLocation, radiusIndex, viewMode, sortBy, filters]);

  const [, navigate] = useLocation();
  const { isAuthenticated, user } = useAuth();
  const isAdmin = user?.appRole === "admin" || user?.role === "admin";

  const queryInput = useMemo(() => {
    const input: Record<string, any> = {
      limit: 50,
      offset: 0,
    };

    if (city) {
      input.city = city;
    } else if (coords) {
      // Geographic proximity search (Near Me mode)
      input.lat = coords.lat;
      input.lng = coords.lng;
      input.radiusKm = radiusKm;
    }

    if (filters.minRate > 10) input.minRate = filters.minRate;
    if (filters.maxRate < 100) input.maxRate = filters.maxRate;
    if (filters.minRating > 0) input.minRating = filters.minRating;
    if (filters.certifications.length > 0)
      input.certifications = filters.certifications;
    if (filters.languages.length > 0) input.languages = filters.languages;
    if (filters.specialNeeds) input.specialNeeds = true;
    if (filters.yearsExperience > 0)
      input.yearsExperience = filters.yearsExperience;
    if (filters.ageGroups.length > 0) input.ageGroups = filters.ageGroups;
    if (filters.includeUnverified) input.includeUnverified = true;

    if (userCountry && !isAdmin) {
      input.country = userCountry;
    }

    return input;
  }, [city, filters, userCountry, isAdmin]);

  const {
    data: results,
    isLoading,
    refetch,
  } = trpc.babysitters.search.useQuery(queryInput);

  // Client-side sorting
  const sortedResults = useMemo(() => {
    if (!results) return [];
    const sorted = [...results];
    const getRate = (p: any) => {
      const c = p?.country;
      if (c === "Kenya" || c === "KE") return Number(p?.dailyRate ?? 0);
      return Number(p?.hourlyRate ?? 0);
    };
    switch (sortBy) {
      case "rating":
        sorted.sort(
          (a: any, b: any) =>
            Number(b.profile?.averageRating ?? 0) -
            Number(a.profile?.averageRating ?? 0)
        );
        break;
      case "price-asc":
        sorted.sort(
          (a: any, b: any) =>
            getRate(a.profile) - getRate(b.profile)
        );
        break;
      case "price-desc":
        sorted.sort(
          (a: any, b: any) =>
            getRate(b.profile) - getRate(a.profile)
        );
        break;
      case "distance":
        sorted.sort(
          (a: any, b: any) =>
            (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity)
        );
        break;
      case "experience":
        sorted.sort(
          (a: any, b: any) =>
            Number(b.profile?.yearsExperience ?? 0) -
            Number(a.profile?.yearsExperience ?? 0)
        );
        break;
    }
    return sorted;
  }, [results, sortBy]);

  // Auto-geocode city name when typed (no suggestion selected) for map display
  useEffect(() => {
    if (!city || coords) return;
    const controller = new AbortController();
    const timeout = setTimeout(async () => {
      try {
        const params = new URLSearchParams({ q: city, limit: "1" });
        if (geoBias.lat != null && geoBias.lng != null) {
          params.set("lat", String(geoBias.lat));
          params.set("lon", String(geoBias.lng));
        }
        const res = await fetch(`https://photon.komoot.io/api/?${params}`, {
          signal: controller.signal,
        });
        const data = await res.json();
        const feature = data.features?.[0];
        if (feature) {
          const [lng, lat] = feature.geometry.coordinates;
          setCoords({ lat, lng });
          const p = feature.properties;
          setResolvedLocation(
            p.formatted ||
              [p.city, p.state, p.country].filter(Boolean).join(", ")
          );
        }
      } catch {
        /* ignore abort / network errors */
      }
    }, 200);
    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [city, coords]);

  // Auto-expand search radius if no results found (Near Me only)
  useEffect(() => {
    if (city || !coords) return;
    if (results && results.length === 0 && radiusIndex < radii.length - 1) {
      const timer = setTimeout(() => {
        setRadiusIndex(prev => prev + 1);
      }, 2000);
      return () => clearTimeout(timer);
    }
  }, [results, coords, radiusIndex, radii.length, city]);

  // Show top-rated babysitters by default when no search is performed
  const { data: topRated, isLoading: isLoadingTop } =
    trpc.babysitters.search.useQuery(
      {
        limit: 12,
        minRating: 4,
        includeUnverified: false,
        ...(userCountry && !isAdmin ? { country: userCountry } : {}),
      },
      { enabled: !city && !coords }
    );

  // Sort top-rated for consistency
  const sortedTopRated = useMemo(() => {
    if (!topRated) return [];
    const sorted = [...topRated];
    const getRate = (p: any) => {
      const c = p?.country;
      if (c === "Kenya" || c === "KE") return Number(p?.dailyRate ?? 0);
      return Number(p?.hourlyRate ?? 0);
    };
    switch (sortBy) {
      case "rating":
        sorted.sort(
          (a: any, b: any) =>
            Number(b.profile?.averageRating ?? 0) -
            Number(a.profile?.averageRating ?? 0)
        );
        break;
      case "price-asc":
        sorted.sort(
          (a: any, b: any) =>
            getRate(a.profile) - getRate(b.profile)
        );
        break;
      case "price-desc":
        sorted.sort(
          (a: any, b: any) =>
            getRate(b.profile) - getRate(a.profile)
        );
        break;
      case "experience":
        sorted.sort(
          (a: any, b: any) =>
            Number(b.profile?.yearsExperience ?? 0) -
            Number(a.profile?.yearsExperience ?? 0)
        );
        break;
    }
    return sorted;
  }, [topRated, sortBy]);

  const [viewerCurrency, setViewerCurrency] = useState("USD");
  useEffect(() => {
    detectUserCurrency()
      .then(setViewerCurrency)
      .catch(() => setViewerCurrency("USD"));
  }, []);

  // Location bias for Photon geocoding — prefers user's country/region
  const geoBias = useMemo(() => {
    const lat: number | undefined =
      user?.locationLat != null
        ? Number(user.locationLat)
        : viewerCurrency === "KES"
          ? -1.286389
          : undefined;
    const lng: number | undefined =
      user?.locationLng != null
        ? Number(user.locationLng)
        : viewerCurrency === "KES"
          ? 36.817223
          : undefined;
    return { lat, lng };
  }, [user?.locationLat, user?.locationLng, viewerCurrency]);

  // Map markers
  const markers = useMemo(() => {
    const list: Array<{
      id: string;
      position: { lat: number; lng: number };
      title?: string;
      rate?: string;
      onClick?: () => void;
      variant?: "babysitter" | "user";
    }> = [];

    const userLat = user?.locationLat != null ? Number(user.locationLat) : null;
    const userLng = user?.locationLng != null ? Number(user.locationLng) : null;

    if (userLat !== null && userLng !== null) {
      list.push({
        id: "user-home",
        position: { lat: userLat, lng: userLng },
        title: "Your Location",
        variant: "user" as const,
      });
    }

    // When Near Me is active, show a "You are here" marker at GPS coords
    if (!city && coords) {
      list.push({
        id: "user-gps",
        position: coords,
        title: "You are here",
        variant: "user" as const,
      });
    }

    const dataToShow = results && results.length > 0 ? results : topRated || [];

    if (dataToShow.length > 0) {
      const babysitterMarkers = dataToShow
        .filter(
          (r: any) =>
            r.profile?.locationLat != null &&
            r.profile?.locationLng != null &&
            r.profile?.verificationStatus === "verified"
        )
        .map((r: any) => {
          const rating = Number(r.profile?.averageRating ?? 0);
          const reviews = r.profile?.totalReviews ?? 0;
          const yearsExp = Number(r.profile?.yearsExperience ?? 0);
          const isKenyanSitter = r.profile?.country === "Kenya" || r.profile?.country === "KE";
          const primaryRate = isKenyanSitter
            ? formatPrice(r.profile.dailyRate || 0, viewerCurrency, true, undefined, "KES")
            : formatPrice(r.profile.hourlyRate || 0, viewerCurrency, true);
          const rateLabel = isKenyanSitter ? "/day" : "/hr";
          const stars =
            "★".repeat(Math.round(rating)) + "☆".repeat(5 - Math.round(rating));
          return {
            id: String(r.user.id),
            position: {
              lat: Number(r.profile.locationLat),
              lng: Number(r.profile.locationLng),
            },
            title: r.user.name,
            rate: primaryRate,
            photoUrl: r.user.profilePhotoUrl || undefined,
            onClick: () => navigate(`/babysitter/${r.user.id}`),
            variant: "babysitter" as const,
            popupContent: `
              <div style="padding:2px;min-width:160px;font-family:-apple-system,BlinkMacSystemFont,sans-serif;line-height:1.4;">
                <div style="font-weight:600;font-size:14px;margin-bottom:1px;">${r.user.name}</div>
                <div style="font-size:12px;color:#64748b;margin-bottom:1px;">
                  ${stars} ${rating.toFixed(1)} (${reviews})
                </div>
                <div style="font-size:13px;font-weight:500;color:#0f172a;margin-bottom:4px;">
                  ${primaryRate}${rateLabel}${yearsExp > 0 ? ` &middot; ${yearsExp}yr` : ""}
                </div>
                <a href="/babysitter/${r.user.id}"
                   style="display:inline-block;padding:5px 14px;background:#3b82f6;color:#fff;text-decoration:none;border-radius:6px;font-size:12px;font-weight:500;">
                  View Profile &rarr;
                </a>
              </div>
            `,
          };
        });
      list.push(...babysitterMarkers);
    }

    return list;
  }, [results, topRated, user, navigate, viewerCurrency, coords, city]);

  const babysitterMarker = markers.find(m => m.variant === "babysitter");
  const userMarker = markers.find(m => m.id === "user-home");

  const isNearMe = !city && !!coords;

  const mapCenter = useMemo(() => {
    // For city text search: center on sitter markers (source of truth), fall back to geocode
    if (city && babysitterMarker) return babysitterMarker.position;
    // For Near Me: center on GPS coordinates
    if (coords) return coords;
    if (babysitterMarker) return babysitterMarker.position;
    if (userMarker) return userMarker.position;
    return { lat: 40.7128, lng: -74.006 };
  }, [coords, babysitterMarker, userMarker, city]);

  const mapZoom = useMemo(() => {
    if (isNearMe) {
      const r = results?.[0]?.searchRadius || radiusKm;
      if (r >= 500) return 6;
      if (r >= 200) return 7;
      if (r >= 100) return 8;
      if (r >= 50) return 10;
      return 11;
    }
    if (city || coords) return 11;
    if (babysitterMarker) return 10;
    return 4;
  }, [isNearMe, results, radiusKm, city, coords, babysitterMarker]);

  const handleLocationSelect = (
    lat: number,
    lng: number,
    label: string,
    data?: any
  ) => {
    const rawName = data?.properties?.city || data?.properties?.name || label;
    const cityName = rawName.split(",")[0].trim();
    setCity(cityName);
    setCoords({ lat, lng });
    setRadiusIndex(0);
    addRecentSearch(label);
    const p = data?.properties;
    setResolvedLocation(
      p?.formatted ||
        [p?.city, p?.state, p?.country].filter(Boolean).join(", ") ||
        label
    );
  };

  const handleNearMe = () => {
    if (!navigator.geolocation) {
      toast.error("Geolocation is not supported by your browser");
      return;
    }
    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      async pos => {
        const { latitude, longitude } = pos.coords;
        setCity("");
        setCoords({ lat: latitude, lng: longitude });
        setRadiusIndex(0);
        setSortBy("distance");
        setResolvedLocation("Your Location");
        // Reverse geocode to show a better label
        try {
          const res = await fetch(
            `https://photon.komoot.io/reverse?lat=${latitude}&lon=${longitude}`
          );
          const data = await res.json();
          if (data.features?.[0]) {
            const p = data.features[0].properties;
            setResolvedLocation(
              p.formatted ||
                [p.name, p.city, p.state].filter(Boolean).join(", ") ||
                "Your Location"
            );
          }
        } catch {
          /* keep default label */
        }
        setIsLocating(false);
        toast.success("Showing babysitters near your location");
      },
      err => {
        setIsLocating(false);
        switch (err.code) {
          case err.PERMISSION_DENIED:
            toast.error(
              "Please allow location access to find babysitters near you"
            );
            break;
          case err.POSITION_UNAVAILABLE:
            toast.error(
              "Unable to detect your location. Try searching for a city instead."
            );
            break;
          default:
            toast.error("Location request timed out. Try again.");
        }
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 }
    );
  };

  const recentSearches = getRecentSearches();

  const displayedResults =
    results && results.length > 0 ? sortedResults : sortedTopRated;

  const pageContent = (
    <>
      <SEOHead
        title="Find Babysitters"
        description="Search verified babysitters near you. Filter by location, rate, experience, and availability."
        path="/search"
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "WebSite",
            url: "https://babysitterconnect.tech",
            potentialAction: {
              "@type": "SearchAction",
              target: {
                "@type": "EntryPoint",
                urlTemplate:
                  "https://babysitterconnect.tech/search?city={search_term_string}",
              },
              "query-input": "required name=search_term_string",
            },
          }),
        }}
      />
      <div className="bg-gradient-to-r from-blue-600 via-blue-700 to-indigo-800 py-8 sm:py-10">
        <div className="container px-4 sm:px-6">
          <h1 className="text-xl sm:text-2xl md:text-3xl font-bold text-white mb-4 sm:mb-6">
            Find Trusted Babysitters
          </h1>
          <div className="flex flex-col sm:flex-row gap-3 max-w-2xl relative">
            <LocationSearch
              value={city}
              onChange={val => {
                setCity(val);
                setCoords(null);
                setResolvedLocation(null);
                setShowRecentSearches(val.length === 0);
              }}
              onLocationSelect={handleLocationSelect}
              placeholder="Enter city or suburb..."
              inputClassName="text-white placeholder:text-white/60"
              biasLat={coords?.lat ?? geoBias.lat}
              biasLng={coords?.lng ?? geoBias.lng}
            />
            <Button
              onClick={() => refetch()}
              className="bg-white text-blue-700 hover:bg-blue-50 w-full sm:w-auto h-11 px-6 font-semibold"
            >
              <Search className="w-4 h-4 mr-2" />
              Search
            </Button>

            {/* Recent searches dropdown */}
            {showRecentSearches && recentSearches.length > 0 && !city && (
              <div className="absolute top-full left-0 right-0 sm:right-auto sm:w-[calc(100%-8rem)] mt-1 bg-white rounded-xl border border-border shadow-lg z-50 p-2">
                <div className="flex items-center justify-between px-2 py-1 mb-1">
                  <span className="text-xs font-medium text-muted-foreground">
                    Recent searches
                  </span>
                  <button
                    onClick={() => {
                      localStorage.removeItem(RECENT_SEARCHES_KEY);
                      setShowRecentSearches(false);
                    }}
                    className="text-xs text-muted-foreground hover:text-foreground"
                  >
                    Clear
                  </button>
                </div>
                {recentSearches.map((s, i) => (
                  <button
                    key={i}
                    className="w-full text-left px-2 py-2 rounded-lg text-sm hover:bg-muted/50 transition-colors flex items-center gap-2"
                    onClick={() => {
                      setCity(s);
                      setShowRecentSearches(false);
                    }}
                  >
                    <Clock className="w-3.5 h-3.5 text-muted-foreground" />
                    {s}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Near Me CTA — shown when no search is active */}
      {!city && !coords && !isLoading && (
        <div className="container px-4 sm:px-6 -mt-2 mb-4">
          <div className="bg-white rounded-xl border border-border/80 shadow-sm overflow-hidden">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between p-4 sm:p-5 gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-blue-50 flex items-center justify-center flex-shrink-0">
                  <Navigation className="w-5 h-5 text-blue-600" />
                </div>
                <div>
                  <p className="font-semibold text-sm sm:text-base text-foreground">
                    Babysitters Near You
                  </p>
                  <p className="text-xs sm:text-sm text-muted-foreground">
                    Find verified babysitters closest to your current location
                  </p>
                </div>
              </div>
              <Button
                onClick={handleNearMe}
                disabled={isLocating}
                className="bg-blue-600 hover:bg-blue-700 text-white w-full sm:w-auto h-11 px-6 font-semibold gap-2 shrink-0"
              >
                {isLocating ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />{" "}
                    Locating...
                  </>
                ) : (
                  <>
                    <Navigation className="w-4 h-4" /> Find Near Me
                  </>
                )}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Country filter badge */}
      {userCountry && (
        <div className="container px-4 sm:px-6 mb-2">
          <div className="flex items-center gap-2 text-xs text-muted-foreground bg-muted/30 rounded-lg px-3 py-1.5 w-fit">
            <MapPin className="w-3 h-3" />
            Showing babysitters in{" "}
            <span className="font-semibold text-foreground">
              {userCountry === "KE" ? "Kenya" : "the United States"}
            </span>
          </div>
        </div>
      )}

      <div className="container py-6 sm:py-8 px-4 sm:px-6">
        <div className="flex flex-col sm:flex-row gap-4 sm:gap-8">
          {/* Filters - Desktop */}
          <aside className="hidden md:block w-56 lg:w-64 flex-shrink-0">
            <div className="bg-white rounded-xl border border-border p-4 md:p-6 sticky top-24">
              <div className="flex items-center gap-2 mb-5">
                <SlidersHorizontal className="w-4 h-4 text-primary" />
                <h2 className="font-semibold">Filters</h2>
              </div>
              <FilterPanel filters={filters} onChange={setFilters} />
            </div>
          </aside>

          <div className="flex-1 min-w-0">
            {/* Results toolbar */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between mb-4 sm:mb-6 gap-3">
              <div>
                <h2 className="font-semibold text-base sm:text-lg">
                  {isLoading
                    ? "Searching..."
                    : `${results?.length ?? 0} babysitters found`}
                  {city && (
                    <span className="text-muted-foreground font-normal">
                      {" "}
                      in {city}
                    </span>
                  )}
                  {!city && coords && (
                    <span className="text-muted-foreground font-normal">
                      {" "}
                      near you
                    </span>
                  )}
                </h2>
                <p className="text-sm text-muted-foreground mt-0.5">
                  All babysitters are background-checked and verified
                </p>
              </div>
              <div className="flex items-center gap-2 w-full sm:w-auto">
                {/* Sort */}
                <Select
                  value={sortBy}
                  onValueChange={(v: SortOption) => setSortBy(v)}
                >
                  <SelectTrigger className="w-[150px] h-9 text-sm">
                    <SelectValue placeholder="Sort by" />
                  </SelectTrigger>
                  <SelectContent>
                    {SORT_OPTIONS.map(opt => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                {/* View toggle */}
                <div className="flex border rounded-lg overflow-hidden flex-shrink-0">
                  <button
                    onClick={() => setViewMode("card")}
                    className={`px-3 py-1.5 text-sm font-medium transition-colors ${viewMode === "card" ? "bg-primary text-white" : "bg-white text-muted-foreground hover:bg-muted"}`}
                  >
                    Card
                  </button>
                  <button
                    onClick={() => setViewMode("list")}
                    className={`px-3 py-1.5 text-sm font-medium transition-colors ${viewMode === "list" ? "bg-primary text-white" : "bg-white text-muted-foreground hover:bg-muted"}`}
                  >
                    List
                  </button>
                  <button
                    onClick={() => setViewMode("map")}
                    className={`px-3 py-1.5 text-sm font-medium transition-colors ${viewMode === "map" ? "bg-primary text-white" : "bg-white text-muted-foreground hover:bg-muted"}`}
                  >
                    Map
                  </button>
                </div>

                {/* Mobile filters */}
                <Sheet>
                  <SheetTrigger asChild>
                    <Button
                      variant="outline"
                      size="sm"
                      className="lg:hidden gap-2"
                    >
                      <Filter className="w-4 h-4" />
                      Filters
                    </Button>
                  </SheetTrigger>
                  <SheetContent>
                    <SheetHeader>
                      <SheetTitle>Filter Results</SheetTitle>
                    </SheetHeader>
                    <div className="mt-6">
                      <FilterPanel filters={filters} onChange={setFilters} />
                    </div>
                  </SheetContent>
                </Sheet>
              </div>
            </div>

            {/* Loading Skeleton — card mode */}
            {isLoading && viewMode === "card" && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div
                    key={i}
                    className="border border-border rounded-xl overflow-hidden"
                  >
                    <div className="w-full h-48 bg-muted animate-pulse" />
                    <div className="p-4 space-y-3">
                      <div className="h-5 bg-muted rounded animate-pulse w-3/4" />
                      <div className="h-4 bg-muted rounded animate-pulse w-1/2" />
                      <div className="flex gap-1.5">
                        <div className="h-8 w-16 bg-muted rounded animate-pulse" />
                        <div className="h-8 w-20 bg-muted rounded animate-pulse" />
                      </div>
                      <div className="h-4 bg-muted rounded animate-pulse w-1/3" />
                      <div className="h-9 bg-muted rounded animate-pulse w-full mt-2" />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Loading Skeleton — list mode */}
            {isLoading && viewMode === "list" && (
              <div className="grid grid-cols-1 gap-3">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div
                    key={i}
                    className="flex gap-4 p-4 border border-border rounded-xl"
                  >
                    <div className="w-16 h-16 rounded-full bg-muted animate-pulse flex-shrink-0" />
                    <div className="flex-1 space-y-2">
                      <div className="h-5 bg-muted rounded animate-pulse w-32" />
                      <div className="h-4 bg-muted rounded animate-pulse w-24" />
                      <div className="h-4 bg-muted rounded animate-pulse w-20" />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Expanded Search Notice */}
            {!isLoading &&
              results &&
              results.length > 0 &&
              (city || coords) &&
              results[0]?.searchRadius > (radiusKm || 50) && (
                <div className="mb-4 p-3 bg-amber-50 border border-amber-200 rounded-lg flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-amber-600 flex-shrink-0" />
                  <p className="text-sm text-amber-800">
                    {city
                      ? `No babysitters found in ${city}. Showing babysitters within ${results[0].searchRadius}km instead.`
                      : `No babysitters found near your location. Showing babysitters within ${results[0].searchRadius}km instead.`}
                  </p>
                </div>
              )}

            {/* No Results Fallback */}
            {!isLoading && (!results || results.length === 0) && (
              <div className="space-y-6 sm:space-y-10">
                <div className="text-center py-12 bg-muted/20 rounded-2xl border border-dashed border-border">
                  <div className="w-16 h-16 rounded-full bg-muted flex items-center justify-center mx-auto mb-4">
                    <Search className="w-8 h-8 text-muted-foreground" />
                  </div>
                  <h3 className="text-lg font-semibold mb-2">
                    No babysitters found
                  </h3>
                  <p className="text-muted-foreground mb-6 max-w-sm mx-auto text-sm">
                    {city
                      ? `No babysitters found in ${city} within ${radiusKm}km. `
                      : coords
                        ? `No babysitters found near your location within ${radiusKm}km. `
                        : "Search for a city above to see babysitters near you"}
                    {(city || coords) && radiusIndex < radii.length - 1 && (
                      <span>
                        Expanding search to {radii[radiusIndex + 1]}km
                        automatically...
                      </span>
                    )}
                  </p>
                  {(city || coords) && radiusIndex < radii.length - 1 && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setRadiusIndex(prev => prev + 1)}
                    >
                      Search Within {radii[radiusIndex + 1]}km
                    </Button>
                  )}
                  <div className="flex flex-col sm:flex-row gap-3 justify-center mt-4">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setFilters({
                          minRate: 10,
                          maxRate: 100,
                          minRating: 0,
                          certifications: [],
                          languages: [],
                          specialNeeds: false,
                          yearsExperience: 0,
                          ageGroups: [],
                          includeUnverified: false,
                        });
                        setCity("");
                        setCoords(null);
                        setRadiusIndex(0);
                      }}
                    >
                      Clear All Filters
                    </Button>
                    {(city || coords) && (
                      <Button
                        size="sm"
                        onClick={() => setRadiusIndex(prev => prev + 1)}
                      >
                        Expand Search Radius
                      </Button>
                    )}
                  </div>
                </div>

                {sortedTopRated.length > 0 && (
                  <div>
                    <div className="flex items-center gap-2 mb-6">
                      <div className="w-8 h-8 rounded-lg bg-amber-100 flex items-center justify-center">
                        <Star className="w-4 h-4 text-amber-600 fill-amber-600" />
                      </div>
                      <h3 className="text-xl font-bold">
                        Top-Rated Babysitters on the Platform
                      </h3>
                    </div>
                    <div className="grid grid-cols-1 gap-3">
                      {sortedTopRated.map((result: any) => (
                        <BabysitterCard
                          key={result.user.id}
                          result={result}
                          viewerCurrency={viewerCurrency}
                        />
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Card View */}
            {!isLoading &&
              results &&
              results.length > 0 &&
              viewMode === "card" && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                  {sortedResults.map((result: any) => (
                    <BabysitterCard
                      key={result.user.id}
                      result={result}
                      viewerCurrency={viewerCurrency}
                    />
                  ))}
                </div>
              )}

            {/* List View */}
            {!isLoading &&
              results &&
              results.length > 0 &&
              viewMode === "list" && (
                <div className="space-y-3">
                  {sortedResults.map((result: any) => (
                    <BabysitterCard
                      key={result.user.id}
                      result={result}
                      viewerCurrency={viewerCurrency}
                    />
                  ))}
                </div>
              )}

            {/* Map View */}
            {viewMode === "map" && (
              <div className="mt-0 relative">
                {resolvedLocation && (
                  <div className="absolute top-3 left-3 z-10 bg-white/90 backdrop-blur-sm rounded-lg shadow-md px-3 py-1.5 text-sm font-medium flex items-center gap-1.5 border border-border/50">
                    <MapPin className="w-3.5 h-3.5 text-primary flex-shrink-0" />
                    {resolvedLocation}
                  </div>
                )}
                <MapView
                  initialCenter={mapCenter}
                  initialZoom={mapZoom}
                  markers={markers}
                  className="h-[400px] sm:h-[500px] md:h-[600px] rounded-xl overflow-hidden shadow-lg border border-border/50"
                  showSatelliteToggle={true}
                  enable3D={true}
                  searchRadius={
                    isNearMe
                      ? {
                          center: coords,
                          radiusKm: results?.[0]?.searchRadius || radiusKm,
                        }
                      : null
                  }
                />
                {!city && markers.length > 0 && (
                  <p className="text-center text-sm text-muted-foreground mt-3">
                    Showing all babysitters. Search for a city to narrow
                    results.
                  </p>
                )}
                {results &&
                  results.length > 0 &&
                  markers.filter(m => m.variant === "babysitter").length ===
                    0 && (
                    <div className="mt-4 p-4 bg-amber-50 border border-amber-200 rounded-lg">
                      <p className="text-sm text-amber-800">
                        <strong>
                          {results.length} verified babysitter(s) found
                        </strong>{" "}
                        but they haven't set their location on the map yet. They
                        will appear here once they update their profile with
                        location coordinates.
                      </p>
                    </div>
                  )}
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );

  return isAdmin ? pageContent : <DashboardLayout>{pageContent}</DashboardLayout>;
}

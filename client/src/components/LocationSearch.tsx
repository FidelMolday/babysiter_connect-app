import { useState, useRef, useEffect, useCallback } from "react";
import { Input } from "@/components/ui/input";
import { MapPin, Navigation } from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { Button } from "./ui/button";

interface Props {
  value: string;
  onChange: (value: string) => void;
  onLocationSelect: (
    lat: number,
    lng: number,
    label: string,
    data?: PhotonSuggestion
  ) => void;
  placeholder?: string;
  showLocateMe?: boolean;
  inputClassName?: string;
  biasLat?: number;
  biasLng?: number;
}

interface PhotonSuggestion {
  geometry: {
    type: string;
    coordinates: [number, number];
  };
  properties: {
    osm_id: number;
    osm_type: string;
    country: string;
    city?: string;
    name: string;
    state?: string;
    formatted?: string;
    osm_key: string;
    osm_value: string;
    county?: string;
    postcode?: string;
    countrycode: string;
  };
}

export default function LocationSearch({
  value,
  onChange,
  onLocationSelect,
  placeholder,
  showLocateMe = true,
  inputClassName = "",
  biasLat,
  biasLng,
}: Props) {
  const [inputValue, setInputValue] = useState(value);
  const [suggestions, setSuggestions] = useState<PhotonSuggestion[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setInputValue(value);
  }, [value]);

  // Cleanup debounce timer on unmount
  useEffect(() => {
    return () => {
      if (debounceTimer.current) {
        clearTimeout(debounceTimer.current);
      }
    };
  }, []);

  const doSearch = useCallback(
    async (query: string) => {
      if (query.length < 2) {
        setSuggestions([]);
        return;
      }

      setIsLoading(true);
      try {
        const params = new URLSearchParams({
          q: query,
          limit: "5",
        });
        if (biasLat != null && biasLng != null) {
          params.set("lat", String(biasLat));
          params.set("lon", String(biasLng));
        }
        const response = await fetch(
          `https://photon.komoot.io/api/?${params.toString()}`
        );
        const data = await response.json();

        if (data.features && Array.isArray(data.features)) {
          setSuggestions(data.features.map((f: any) => f));
        } else {
          setSuggestions([]);
        }
      } catch (err) {
        console.error("[LocationSearch] Photon search failed:", err);
        setSuggestions([]);
      } finally {
        setIsLoading(false);
      }
    },
    [biasLat, biasLng]
  );

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setInputValue(val);
    onChange(val);

    // Debounce search (300ms)
    if (debounceTimer.current) clearTimeout(debounceTimer.current);
    debounceTimer.current = setTimeout(() => {
      doSearch(val);
    }, 300);
  };

  const handleSelect = (suggestion: PhotonSuggestion) => {
    const [lng, lat] = suggestion.geometry.coordinates;
    const props = suggestion.properties;
    const label = props.formatted || props.name;

    setInputValue(label);
    onChange(label);
    onLocationSelect(lat, lng, label, suggestion);
    setSuggestions([]);
  };

  const handleLocateMe = () => {
    if (!navigator.geolocation) {
      toast.error("Geolocation is not supported by your browser");
      return;
    }

    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      async position => {
        const { latitude, longitude } = position.coords;
        try {
          // Reverse geocode using Photon
          const response = await fetch(
            `https://photon.komoot.io/reverse?lat=${latitude}&lon=${longitude}`
          );
          const data = await response.json();

          if (data.features?.[0]) {
            const props = data.features[0].properties;
            const address =
              props.formatted ||
              `${props.name}, ${props.city || ""}, ${props.state || ""}`.trim();
            setInputValue(address);
            onChange(address);
            onLocationSelect(latitude, longitude, address, data.features[0]);
            toast.success("Location detected!");
          } else {
            onLocationSelect(latitude, longitude, `Current Location`);
          }
        } catch (err) {
          console.error("[LocationSearch] Reverse geocoding failed:", err);
          onLocationSelect(latitude, longitude, `Current Location`);
        } finally {
          setIsLocating(false);
        }
      },
      error => {
        setIsLocating(false);
        switch (error.code) {
          case error.PERMISSION_DENIED:
            toast.error(
              "Please allow location access in your browser settings"
            );
            break;
          case error.POSITION_UNAVAILABLE:
            toast.error("Location information is unavailable");
            break;
          case error.TIMEOUT:
            toast.error("Location request timed out");
            break;
          default:
            toast.error("An unknown error occurred detecting your location");
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  // Close suggestions on click outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (inputRef.current && !inputRef.current.contains(e.target as Node)) {
        setSuggestions([]);
      }
    };
    document.addEventListener("click", handleClickOutside);
    return () => document.removeEventListener("click", handleClickOutside);
  }, []);

  return (
    <div className="relative flex-1 flex gap-2" ref={inputRef}>
      <div className="relative flex-1">
        <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground z-10" />
        <Input
          value={inputValue}
          onChange={handleInputChange}
          placeholder={placeholder ?? "Search city, zip code, or address..."}
          className={`pl-9 h-11 ${inputClassName}`}
          autoComplete="off"
        />

        {/* Suggestions dropdown */}
        {suggestions.length > 0 && (
          <div className="absolute top-full left-0 right-0 mt-1 bg-background border border-border rounded-lg shadow-lg z-50 max-h-[300px] overflow-y-auto">
            {suggestions.map((s, i) => (
              <div
                key={`${s.properties.osm_id}-${i}`}
                className="px-4 py-2.5 hover:bg-muted/50 cursor-pointer text-sm transition-colors border-b border-border/50 last:border-0"
                onClick={() => handleSelect(s)}
              >
                <div className="font-medium text-foreground">
                  {s.properties.name}
                </div>
                <div className="text-xs text-muted-foreground">
                  {s.properties.city && `${s.properties.city}, `}
                  {s.properties.state} {s.properties.country}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Loading indicator */}
        {(isLoading || isLocating) && (
          <div className="absolute right-3 top-1/2 -translate-y-1/2">
            <div className="w-4 h-4 border-2 border-primary border-t-transparent rounded-full animate-spin" />
          </div>
        )}
      </div>

      {showLocateMe && (
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="h-11 w-11 shrink-0 bg-white hover:bg-muted"
          onClick={handleLocateMe}
          title="Use current location"
          disabled={isLocating}
        >
          <Navigation
            className={cn("w-4 h-4", isLocating ? "animate-pulse" : "")}
          />
        </Button>
      )}
    </div>
  );
}

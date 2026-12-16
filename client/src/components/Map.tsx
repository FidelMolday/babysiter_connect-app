import { useEffect, useRef, useCallback, useState } from "react";
import { cn } from "@/lib/utils";
import { Layers, Map as MapIcon, Navigation, ExternalLink } from "lucide-react";
import { toast } from "sonner";

// Type definitions for Google Maps and Leaflet
declare global {
  interface Window {
    google: any;
    L: any;
  }
}

interface MapProps {
  className?: string;
  initialCenter?: { lat: number; lng: number } | undefined;
  initialZoom?: number;
  onMapReady?: (map: any) => void;
  markers?: Array<{
    id: string;
    position: { lat: number; lng: number };
    title?: string;
    rate?: string | number;
    onClick?: () => void;
    variant?: "babysitter" | "user";
    popupContent?: string;
    photoUrl?: string;
    heading?: number;
  }>;
  route?: Array<{ lat: number; lng: number }>;
  onBoundsChanged?: (bounds: {
    north: number;
    south: number;
    east: number;
    west: number;
  }) => void;
  showDirections?: boolean;
  directionProfile?: "driving" | "walking" | "cycling";
  onDirectionsReady?: (directions: {
    setWaypoints: (waypoints: [number, number][]) => void;
  }) => void;
  showUserLocation?: boolean;
  onUserLocationChange?: (location: { lat: number; lng: number }) => void;
  showSatelliteToggle?: boolean;
  enable3D?: boolean;
  searchRadius?: {
    center: { lat: number; lng: number };
    radiusKm: number;
  } | null;
  externalNavDestination?: { lat: number; lng: number };
}

const DEFAULT_CENTER = { lat: -1.286389, lng: 36.817223 }; // Default to Nairobi
const DEFAULT_ZOOM = 12;
const GOOGLE_MAPS_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || "";

export default function MapView({
  className,
  initialCenter = DEFAULT_CENTER,
  initialZoom = DEFAULT_ZOOM,
  onMapReady,
  markers = [],
  route,
  onBoundsChanged,
  showDirections = false,
  directionProfile = "driving",
  onDirectionsReady,
  showUserLocation = false,
  onUserLocationChange,
  showSatelliteToggle = false,
  enable3D = false,
  searchRadius,
  externalNavDestination,
}: MapProps) {
  const [mapEngine, setMapEngine] = useState<"google" | "leaflet" | "loading">(
    "loading"
  );
  const [viewMode, setViewMode] = useState<"streets" | "satellite" | "hybrid">(
    "streets"
  );
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<any>(null);
  const engineMarkersRef = useRef<any[]>([]);
  const engineRouteRef = useRef<any>(null);
  const userLocationMarkerRef = useRef<any>(null);
  const pulseFrameRef = useRef<number | null>(null);
  const pulseActiveRef = useRef(false);
  const leafletTileLayerRef = useRef<any>(null);
  const infoWindowRef = useRef<any>(null);
  const radiusCircleRef = useRef<any>(null);
  const liveMarkerRef = useRef<any>(null);
  const liveMarkerIdRef = useRef<string | null>(null);

  const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);

  // Helper to create a Leaflet tile layer with referrerPolicy override
  // (OSM blocks tiles without a Referer; the page policy strips it otherwise)
  const createTileLayer = (L: any, url: string, opts: Record<string, any>) => {
    const layer = L.tileLayer(url, opts);
    const origCreateTile = L.GridLayer.prototype._createTile;
    layer._createTile = function (coords: any, done: any) {
      const tile = origCreateTile.call(this, coords, done);
      tile.referrerPolicy = "strict-origin-when-cross-origin";
      return tile;
    };
    return layer;
  };

  // Function to update map type (streets/satellite/hybrid)
  const updateMapType = (mode: string) => {
    if (!mapInstanceRef.current) return;
    const map = mapInstanceRef.current;
    if (mapEngine === "google") {
      if (mode === "satellite" || mode === "hybrid") {
        map.setMapTypeId("satellite");
      } else {
        map.setMapTypeId("roadmap");
      }
    } else if (mapEngine === "leaflet") {
      const L = window.L;
      if (!L) return;
      if (leafletTileLayerRef.current) {
        map.removeLayer(leafletTileLayerRef.current);
        leafletTileLayerRef.current = null;
      }
      if (mode === "satellite") {
        leafletTileLayerRef.current = createTileLayer(
          L,
          "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
          { attribution: "&copy; Esri", maxZoom: 19 }
        ).addTo(map);
      } else {
        leafletTileLayerRef.current = createTileLayer(
          L,
          "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
          { attribution: "&copy; OpenStreetMap" }
        ).addTo(map);
      }
    }
  };

  const clearMarkers = useCallback(() => {
    pulseActiveRef.current = false;
    if (pulseFrameRef.current) {
      cancelAnimationFrame(pulseFrameRef.current);
      pulseFrameRef.current = null;
    }
    if (infoWindowRef.current) {
      infoWindowRef.current.close();
    }
    engineMarkersRef.current.forEach(m => {
      if (m?.setMap) m.setMap(null);
      else if (m?.remove) m.remove();
    });
    engineMarkersRef.current = [];
  }, []);

  const clearRoute = useCallback(() => {
    if (mapEngine === "google") {
      if (engineRouteRef.current) engineRouteRef.current.setMap(null);
    } else if (mapEngine === "leaflet") {
      if (engineRouteRef.current) engineRouteRef.current.remove();
    }
    engineRouteRef.current = null;
  }, [mapEngine]);

  // Handle External Navigation
  const openExternalDirections = useCallback(
    (
      origin: { lat: number; lng: number },
      dest: { lat: number; lng: number }
    ) => {
      const url = `https://www.google.com/maps/dir/?api=1&origin=${origin.lat},${origin.lng}&destination=${dest.lat},${dest.lng}&travelmode=${directionProfile}`;

      if (isMobile) {
        if (window.confirm("Open directions in the Google Maps app?")) {
          const w = window.open(url, "_blank", "noopener,noreferrer");
          if (w) w.opener = null;
          return true;
        }
      } else {
        window.open(url, "_blank");
        return true;
      }
      return false;
    },
    [directionProfile, isMobile]
  );

  useEffect(() => {
    if (!mapContainerRef.current) return;

    let cancelled = false;

    const loadLeaflet = async () => {
      if (!window.L) {
        if (!document.querySelector('link[href*="leaflet"]')) {
          const link = document.createElement("link");
          link.rel = "stylesheet";
          link.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
          document.head.appendChild(link);
        }
        await new Promise<void>(resolve => {
          const script = document.createElement("script");
          script.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
          script.onload = () => resolve();
          document.head.appendChild(script);
        });
      }
      if (!window.L?.Routing) {
        if (!document.querySelector('link[href*="leaflet-routing-machine"]')) {
          const link = document.createElement("link");
          link.rel = "stylesheet";
          link.href =
            "https://unpkg.com/leaflet-routing-machine@3.2.12/dist/leaflet-routing-machine.css";
          document.head.appendChild(link);
        }
        await new Promise<void>(resolve => {
          const script = document.createElement("script");
          script.src =
            "https://unpkg.com/leaflet-routing-machine@3.2.12/dist/leaflet-routing-machine.js";
          script.onload = () => resolve();
          document.head.appendChild(script);
        });
      }
    };

    const loadGoogleMaps = async () => {
      if (!window.google) {
        return new Promise<void>((resolve, reject) => {
          const script = document.createElement("script");
          script.src = `https://maps.googleapis.com/maps/api/js?key=${GOOGLE_MAPS_KEY}&libraries=places`;
          script.async = true;
          script.defer = true;
          script.onload = () => resolve();
          script.onerror = () => reject(new Error("Google Maps load failed"));
          document.head.appendChild(script);
        });
      }
    };

    // Intercept console.error to detect BillingNotEnabledMapError
    // Google Maps logs this error asynchronously after map creation
    const origConsoleError = console.error;
    let gmapsBillingError: Error | null = null;
    console.error = function (...args: any[]) {
      const msg = args.join(" ");
      if (msg.includes("BillingNotEnabledMapError") || msg.includes("Google Maps JavaScript API error")) {
        gmapsBillingError = new Error("Google Maps billing not enabled");
      }
      origConsoleError.apply(console, args);
    };

    const checkDomBillingError = () => {
      if (!mapContainerRef.current) return false;
      const el = mapContainerRef.current.querySelector(
        '[class*="gm-billing"], [class*="gm-err-"], .gm-err'
      );
      return !!el;
    };

    const initEngine = async () => {
      try {
        if (
          GOOGLE_MAPS_KEY &&
          GOOGLE_MAPS_KEY !== "undefined" &&
          GOOGLE_MAPS_KEY.length > 10
        ) {
            try {
              await loadGoogleMaps();
              if (cancelled) return;
              setMapEngine("google");
              initGoogleMap();

              // Poll for billing error indicators for up to 5 seconds
              // Catches BillingNotEnabledMapError via console.error intercept
              // and DOM element detection
              for (let i = 0; i < 10 && !cancelled; i++) {
                await new Promise(r => setTimeout(r, 500));
                if (gmapsBillingError || checkDomBillingError()) {
                  throw gmapsBillingError || new Error("Google Maps billing not enabled");
                }
              }
            } catch (gErr) {
              console.warn("[MapView] Google Maps failed:", gErr);
              throw gErr; // Fall through to Leaflet
            }
        } else {
          console.log(
            "[MapView] No valid Google Maps Key found, using Leaflet fallback"
          );
          throw new Error("No Google Maps Key");
        }
        } catch (err) {
        console.warn("[MapView] Falling back to Leaflet:", err);
        // Clean up any partial Google Maps state (e.g. billing watermark)
        mapInstanceRef.current = null;
        engineMarkersRef.current = [];
        if (engineRouteRef.current) {
          if (engineRouteRef.current.remove) engineRouteRef.current.remove();
          else engineRouteRef.current.setMap?.(null);
          engineRouteRef.current = null;
        }
        if (mapContainerRef.current) {
          mapContainerRef.current.innerHTML = "";
        }
        try {
          await loadLeaflet();
          if (cancelled) return;
          setMapEngine("leaflet");
          initLeafletMap();
        } catch (lErr) {
          console.error("[MapView] Both map engines failed to load:", lErr);
          setMapEngine("loading");
          toast.error(
            "Failed to load map engine. Please check your internet connection."
          );
        }
      } finally {
        console.error = origConsoleError;
      }
    };

    const initGoogleMap = () => {
      const google = window.google;
      if (!google || !google.maps) throw new Error("Google Maps not available");

      const mapTypeId =
        viewMode === "satellite" || viewMode === "hybrid"
          ? "satellite"
          : "roadmap";
      const mapOptions: any = {
        center: { lat: initialCenter.lat, lng: initialCenter.lng },
        zoom: initialZoom,
        mapTypeId: mapTypeId,
        disableDefaultUI: false,
        zoomControl: true,
        mapTypeControl: false,
        streetViewControl: false,
        fullscreenControl: true,
        mapId: import.meta.env.VITE_GOOGLE_MAPS_ID || undefined,
        styles:
          viewMode === "streets"
            ? [
                {
                  featureType: "poi",
                  elementType: "labels",
                  stylers: [{ visibility: "off" }],
                },
              ]
            : [],
      };

      if (enable3D) {
        mapOptions.tilt = 45;
        mapOptions.heading = 0;
        mapOptions.rotateControl = true;
        mapOptions.tiltControl = true;
      }
      const map = new google.maps.Map(mapContainerRef.current!, mapOptions);
      mapInstanceRef.current = map;

      if (onMapReady) onMapReady(map);

      map.addListener("click", () => {
        if (infoWindowRef.current) {
          infoWindowRef.current.close();
        }
      });

      if (onBoundsChanged) {
        map.addListener("idle", () => {
          const bounds = map.getBounds();
          if (bounds) {
            const ne = bounds.getNorthEast();
            const sw = bounds.getSouthWest();
            onBoundsChanged({
              north: ne.lat(),
              south: sw.lat(),
              east: ne.lng(),
              west: sw.lng(),
            });
          }
        });
      }

      if (showDirections && onDirectionsReady) {
        onDirectionsReady({
          setWaypoints: (waypoints: [number, number][]) => {
            if (waypoints.length < 2) return;
            const origin = { lat: waypoints[0][1], lng: waypoints[0][0] };
            const dest = { lat: waypoints[1][1], lng: waypoints[1][0] };

            const directionsService = new google.maps.DirectionsService();
            if (engineRouteRef.current) {
              engineRouteRef.current.setMap(null);
            }
            const directionsRenderer = new google.maps.DirectionsRenderer({
              map,
            });
            engineRouteRef.current = directionsRenderer;

            directionsService.route(
              {
                origin,
                destination: dest,
                travelMode:
                  directionProfile.toUpperCase() === "CYCLING"
                    ? google.maps.TravelMode.BICYCLING
                    : google.maps.TravelMode[
                        directionProfile.toUpperCase() as keyof typeof google.maps.TravelMode
                      ],
              },
              (response: any, status: string) => {
                if (status === "OK") {
                  directionsRenderer.setDirections(response);
                }
              }
            );
          },
        });
      }
    };

    const initLeafletMap = () => {
      const L = window.L;
      const map = L.map(mapContainerRef.current!).setView(
        [initialCenter.lat, initialCenter.lng],
        initialZoom
      );

      // Choose tile layer based on view mode
      if (viewMode === "satellite") {
        leafletTileLayerRef.current = createTileLayer(
          L,
          "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
          { attribution: "&copy; Esri", maxZoom: 19 }
        ).addTo(map);
      } else {
        leafletTileLayerRef.current = createTileLayer(
          L,
          "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
          { attribution: "&copy; OpenStreetMap" }
        ).addTo(map);
      }

      mapInstanceRef.current = map;
      if (onMapReady) onMapReady(map);

      if (onBoundsChanged) {
        map.on("moveend", () => {
          const bounds = map.getBounds();
          onBoundsChanged({
            north: bounds.getNorth(),
            south: bounds.getSouth(),
            east: bounds.getEast(),
            west: bounds.getWest(),
          });
        });
      }

      if (showDirections && onDirectionsReady) {
        onDirectionsReady({
          setWaypoints: async (waypoints: [number, number][]) => {
            if (waypoints.length < 2) return;
            if (engineRouteRef.current) {
              if (engineRouteRef.current.remove) engineRouteRef.current.remove();
              else engineRouteRef.current.setMap?.(null);
            }
            const latlngs = waypoints.map(
              w => L.latLng(w[1], w[0])
            );
            engineRouteRef.current = L.Routing.control({
              waypoints: latlngs,
              routeWhileDragging: false,
              showAlternatives: false,
              fitSelectedRoutes: true,
              lineOptions: {
                styles: [{ color: "#3b82f6", weight: 5 }],
              },
              createMarker: () => null,
            }).addTo(map);
          },
        });
      }
    };

    initEngine();

    return () => {
      cancelled = true;
      console.error = origConsoleError;
      if (pulseFrameRef.current) {
        cancelAnimationFrame(pulseFrameRef.current);
        pulseFrameRef.current = null;
      }
      if (radiusCircleRef.current) {
        if (window.google) {
          radiusCircleRef.current.setMap(null);
        } else if (window.L) {
          radiusCircleRef.current.remove();
        }
        radiusCircleRef.current = null;
      }
      if (engineRouteRef.current) {
        if (engineRouteRef.current.remove) engineRouteRef.current.remove();
        else engineRouteRef.current.setMap?.(null);
        engineRouteRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!mapInstanceRef.current || mapEngine === "loading") return;

    if (mapEngine === "google") {
      const google = window.google;
      if (google && google.maps) {
        mapInstanceRef.current.setCenter({
          lat: initialCenter.lat,
          lng: initialCenter.lng,
        });
        mapInstanceRef.current.setZoom(initialZoom);
      }
    } else if (mapEngine === "leaflet") {
      const L = window.L;
      if (L) {
        mapInstanceRef.current.setView(
          [initialCenter.lat, initialCenter.lng],
          initialZoom
        );
      }
    }
  }, [initialCenter.lat, initialCenter.lng, initialZoom, mapEngine]);

  // Clear route when showDirections toggles off
  useEffect(() => {
    if (!showDirections) clearRoute();
  }, [showDirections, clearRoute]);

  // Update map type when viewMode changes
  useEffect(() => {
    updateMapType(viewMode);
  }, [viewMode, mapEngine]);

  // Update Markers
  useEffect(() => {
    if (!mapInstanceRef.current || mapEngine === "loading") return;

    const google = window.google;
    const L = window.L;

    // If live marker already exists, update it in-place for smooth animation
    const liveMarker = markers.find(
      m =>
        m.id && (m.id.includes("live-sitter") || m.id.includes("sitter-live"))
    );
    if (
      liveMarker &&
      liveMarkerIdRef.current === liveMarker.id &&
      liveMarkerRef.current
    ) {
      const pos = new (mapEngine === "google" ? google.maps : L).LatLng(
        liveMarker.position.lat,
        liveMarker.position.lng
      );
      if (mapEngine === "google") {
        liveMarkerRef.current.setPosition(pos);
      } else {
        liveMarkerRef.current.setLatLng(pos);
      }
      return;
    }

    // If live marker id changed or doesn't exist, clear and rebuild all
    clearMarkers();
    liveMarkerIdRef.current = null;
    liveMarkerRef.current = null;

    markers.forEach(m => {
      const isUser = m.variant === "user";
      const label = m.rate
        ? typeof m.rate === "number"
          ? `$${m.rate}`
          : m.rate
        : isUser
          ? "You"
          : "Sitter";

      if (mapEngine === "google") {
        const w = isUser ? 40 : 36;
        const h = isUser ? 54 : 50;
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d")!;
        const cx = w / 2;

        if (isUser) {
          // Red pin with pulse (unchanged)
          const color = "#ef4444",
            darkColor = "#dc2626";
          const topY = 8,
            pr = 16,
            bottomY = h - 8;

          ctx.shadowColor = "rgba(0,0,0,0.3)";
          ctx.shadowBlur = 6;
          ctx.shadowOffsetY = 2;

          const gradient = ctx.createRadialGradient(
            cx - 3,
            topY + 3,
            2,
            cx,
            topY,
            pr
          );
          gradient.addColorStop(0, color);
          gradient.addColorStop(1, darkColor);

          ctx.beginPath();
          ctx.arc(cx, topY + pr, pr, 0, Math.PI * 2);
          ctx.fillStyle = gradient;
          ctx.fill();

          ctx.beginPath();
          ctx.moveTo(cx, bottomY);
          ctx.lineTo(cx - pr * 0.6, topY + pr + 2);
          ctx.lineTo(cx + pr * 0.6, topY + pr + 2);
          ctx.closePath();
          ctx.fillStyle = gradient;
          ctx.fill();

          ctx.strokeStyle = "#ffffff";
          ctx.lineWidth = 2;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(cx - 2, topY + pr - 2, pr * 0.4, 0, Math.PI * 2);
          ctx.fillStyle = "rgba(255,255,255,0.3)";
          ctx.fill();

          pulseActiveRef.current = true;
          const pulse = () => {
            if (!pulseActiveRef.current) return;
            ctx.clearRect(0, 0, w, h);
            ctx.beginPath();
            const pulseR = pr + ((Date.now() % 1000) / 1000) * 10;
            ctx.arc(cx, topY + pr, pulseR, 0, Math.PI * 2);
            ctx.strokeStyle = `rgba(239, 68, 68, ${1 - (Date.now() % 1000) / 1000})`;
            ctx.lineWidth = 2;
            ctx.stroke();
            ctx.shadowColor = "rgba(0,0,0,0.3)";
            ctx.shadowBlur = 6;
            ctx.shadowOffsetY = 2;
            const g = ctx.createRadialGradient(
              cx - 3,
              topY + 3,
              2,
              cx,
              topY,
              pr
            );
            g.addColorStop(0, color);
            g.addColorStop(1, darkColor);
            ctx.beginPath();
            ctx.arc(cx, topY + pr, pr, 0, Math.PI * 2);
            ctx.fillStyle = g;
            ctx.fill();
            ctx.beginPath();
            ctx.moveTo(cx, bottomY);
            ctx.lineTo(cx - pr * 0.6, topY + pr + 2);
            ctx.lineTo(cx + pr * 0.6, topY + pr + 2);
            ctx.closePath();
            ctx.fillStyle = g;
            ctx.fill();
            ctx.strokeStyle = "#ffffff";
            ctx.lineWidth = 2;
            ctx.stroke();
            pulseFrameRef.current = requestAnimationFrame(pulse);
          };
          pulse();
        } else if (m.photoUrl) {
          // Professional photo marker — rate badge above, circular photo, subtle point
          const pw = 46,
            ph = 66;
          canvas.width = pw;
          canvas.height = ph;
          const pr = 17; // photo radius
          const photoCY = 28;
          const badgeH = 18;
          const badgeY = 2;

          // Helper: draw the full marker (called for placeholder and after photo load)
          const drawPhotoMarker = (photoLoaded: HTMLImageElement | null) => {
            ctx.clearRect(0, 0, pw, ph);

            // Shadow beneath the whole marker
            ctx.save();
            ctx.shadowColor = "rgba(0,0,0,0.35)";
            ctx.shadowBlur = 8;
            ctx.shadowOffsetY = 3;

            // Rate badge (pill above photo)
            const badgeText = String(label);
            ctx.font =
              "bold 10px -apple-system, BlinkMacSystemFont, sans-serif";
            const badgeTextW = ctx.measureText(badgeText).width;
            const badgeW = Math.min(badgeTextW + 14, pw - 4);
            const badgeX = (pw - badgeW) / 2;

            ctx.beginPath();
            const r = badgeH / 2;
            ctx.moveTo(badgeX + r, badgeY);
            ctx.lineTo(badgeX + badgeW - r, badgeY);
            ctx.arcTo(badgeX + badgeW, badgeY, badgeX + badgeW, badgeY + r, r);
            ctx.lineTo(badgeX + badgeW, badgeY + badgeH - r);
            ctx.arcTo(
              badgeX + badgeW,
              badgeY + badgeH,
              badgeX + badgeW - r,
              badgeY + badgeH,
              r
            );
            ctx.lineTo(badgeX + r, badgeY + badgeH);
            ctx.arcTo(badgeX, badgeY + badgeH, badgeX, badgeY + badgeH - r, r);
            ctx.lineTo(badgeX, badgeY + r);
            ctx.arcTo(badgeX, badgeY, badgeX + r, badgeY, r);
            ctx.closePath();
            ctx.fillStyle = "#3b82f6";
            ctx.fill();

            ctx.shadowBlur = 0;
            ctx.shadowOffsetY = 0;

            ctx.fillStyle = "#fff";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(badgeText, pw / 2, badgeY + badgeH / 2);
            ctx.restore();

            // Photo circle shadow
            ctx.save();
            ctx.shadowColor = "rgba(0,0,0,0.25)";
            ctx.shadowBlur = 5;
            ctx.shadowOffsetY = 2;

            if (photoLoaded) {
              // Clip circle and draw photo
              ctx.save();
              ctx.beginPath();
              ctx.arc(pw / 2, photoCY, pr - 1.5, 0, Math.PI * 2);
              ctx.clip();
              const s = (pr - 1.5) * 2;
              ctx.drawImage(
                photoLoaded,
                pw / 2 - (pr - 1.5),
                photoCY - (pr - 1.5),
                s,
                s
              );
              ctx.restore();
            } else {
              // Placeholder gray circle
              ctx.beginPath();
              ctx.arc(pw / 2, photoCY, pr, 0, Math.PI * 2);
              ctx.fillStyle = "#e2e8f0";
              ctx.fill();
            }

            // White border around photo
            ctx.beginPath();
            ctx.arc(pw / 2, photoCY, pr, 0, Math.PI * 2);
            ctx.strokeStyle = "#fff";
            ctx.lineWidth = 3;
            ctx.stroke();

            ctx.restore();

            // Small pin point at bottom
            ctx.beginPath();
            ctx.moveTo(pw / 2, ph - 3);
            ctx.lineTo(pw / 2 - 5, photoCY + pr - 1);
            ctx.lineTo(pw / 2 + 5, photoCY + pr - 1);
            ctx.closePath();
            ctx.fillStyle = "#3b82f6";
            ctx.fill();
            ctx.strokeStyle = "#fff";
            ctx.lineWidth = 1.5;
            ctx.stroke();
          };

          // Draw placeholder
          drawPhotoMarker(null);

          const marker = new google.maps.Marker({
            position: m.position,
            map: mapInstanceRef.current,
            title: m.title,
            icon: {
              url: canvas.toDataURL(),
              anchor: new google.maps.Point(pw / 2, ph),
            },
          });

          if (m.popupContent) {
            marker.addListener("click", () => {
              if (!infoWindowRef.current)
                infoWindowRef.current = new google.maps.InfoWindow({
                  maxWidth: 280,
                });
              infoWindowRef.current.setContent(m.popupContent);
              infoWindowRef.current.open(mapInstanceRef.current, marker);
            });
          } else if (m.onClick) {
            marker.addListener("click", m.onClick);
          }
          engineMarkersRef.current.push(marker);
          if (
            m.id &&
            (m.id.includes("live-sitter") || m.id.includes("sitter-live"))
          ) {
            liveMarkerRef.current = marker;
            liveMarkerIdRef.current = m.id;
          }

          // Load photo asynchronously
          const img = new Image();
          img.crossOrigin = "anonymous";
          img.onload = () => {
            drawPhotoMarker(img);
            marker.setIcon({
              url: canvas.toDataURL(),
              anchor: new google.maps.Point(pw / 2, ph),
            });
          };
          img.onerror = () => {
            drawPhotoMarker(null);
            marker.setIcon({
              url: canvas.toDataURL(),
              anchor: new google.maps.Point(pw / 2, ph),
            });
          };
          img.src = m.photoUrl;
          return; // Skip standard marker creation below
        } else {
          // Blue pin
          const color = "#3b82f6",
            darkColor = "#2563eb";
          const topY = 6,
            pr = 14,
            bottomY = h - 6;

          ctx.shadowColor = "rgba(0,0,0,0.3)";
          ctx.shadowBlur = 6;
          ctx.shadowOffsetY = 2;

          const gradient = ctx.createRadialGradient(
            cx - 3,
            topY + 3,
            2,
            cx,
            topY,
            pr
          );
          gradient.addColorStop(0, color);
          gradient.addColorStop(1, darkColor);

          ctx.beginPath();
          ctx.arc(cx, topY + pr, pr, 0, Math.PI * 2);
          ctx.fillStyle = gradient;
          ctx.fill();

          ctx.beginPath();
          ctx.moveTo(cx, bottomY);
          ctx.lineTo(cx - pr * 0.6, topY + pr + 2);
          ctx.lineTo(cx + pr * 0.6, topY + pr + 2);
          ctx.closePath();
          ctx.fillStyle = gradient;
          ctx.fill();

          ctx.strokeStyle = "#ffffff";
          ctx.lineWidth = 2;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(cx - 2, topY + pr - 2, pr * 0.4, 0, Math.PI * 2);
          ctx.fillStyle = "rgba(255,255,255,0.3)";
          ctx.fill();
        }

        // Create standard marker (user or blue pin)
        if (!isUser || !m.photoUrl) {
          const topY = isUser ? 8 : 6;
          const pr = isUser ? 16 : 14;
          const marker = new google.maps.Marker({
            position: m.position,
            map: mapInstanceRef.current,
            title: m.title,
            icon: {
              url: canvas.toDataURL(),
              anchor: new google.maps.Point(cx, h),
              labelOrigin: new google.maps.Point(cx, topY + pr),
            },
            label: isUser
              ? {
                  text: String(label),
                  color: "white",
                  fontSize: "12px",
                  fontWeight: "bold",
                  className: "marker-label",
                }
              : undefined,
          });

          if (m.popupContent) {
            marker.addListener("click", () => {
              if (!infoWindowRef.current)
                infoWindowRef.current = new google.maps.InfoWindow({
                  maxWidth: 280,
                });
              infoWindowRef.current.setContent(m.popupContent);
              infoWindowRef.current.open(mapInstanceRef.current, marker);
            });
          } else if (m.onClick) {
            marker.addListener("click", m.onClick);
          }
          engineMarkersRef.current.push(marker);
          if (
            m.id &&
            (m.id.includes("live-sitter") || m.id.includes("sitter-live"))
          ) {
            liveMarkerRef.current = marker;
            liveMarkerIdRef.current = m.id;
          }
        }
      } else {
        // Leaflet marker
        const L = window.L;
        const color = isUser ? "#ef4444" : "#3b82f6";
        const darkColor = isUser ? "#dc2626" : "#2563eb";
        let html: string;

        if (m.variant === "babysitter" && m.photoUrl) {
          html = `
            <div style="position:relative;transform:translate(-50%,-100%);display:flex;flex-direction:column;align-items:center;filter:drop-shadow(0 3px 6px rgba(0,0,0,0.3));">
              <div style="font-size:10px;font-weight:bold;background:#3b82f6;color:white;padding:2px 8px;border-radius:10px;white-space:nowrap;box-shadow:0 2px 4px rgba(0,0,0,0.2);margin-bottom:2px;line-height:16px;">${label}</div>
              <div style="width:36px;height:36px;border-radius:50%;border:3px solid white;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,0.3);">
                <img src="${m.photoUrl}" style="width:100%;height:100%;object-fit:cover;" onerror="this.parentElement.style.background='#3b82f6'" />
              </div>
              <div style="width:0;height:0;border-left:6px solid transparent;border-right:6px solid transparent;border-top:9px solid #3b82f6;margin-top:-2px;filter:drop-shadow(0 1px 2px rgba(0,0,0,0.3));"></div>
            </div>
          `;
        } else {
          html = `
            <div style="position:relative;transform:translate(-50%,-100%);">
              <div style="position:absolute;top:2px;left:2px;width:${isUser ? "32px" : "28px"};height:${isUser ? "32px" : "28px"};border-radius:50% 50% 50% 0;background:rgba(0,0,0,0.2);transform:rotate(-45deg);filter:blur(3px);"></div>
              <div style="position:relative;width:${isUser ? "32px" : "28px"};height:${isUser ? "42px" : "36px"};background:linear-gradient(135deg,${color} 0%,${darkColor} 100%);border-radius:50% 50% 50% 0;transform:rotate(-45deg);border:2px solid white;box-shadow:0 3px 8px rgba(0,0,0,0.3);">
                <div style="position:absolute;top:20%;left:20%;width:30%;height:30%;background:rgba(255,255,255,0.3);border-radius:50%;"></div>
              </div>
              <div style="position:absolute;top:${isUser ? "-8px" : "-6px"};left:50%;transform:translateX(-50%);background:${color};color:white;padding:2px 8px;border-radius:10px;font-size:${isUser ? "11px" : "10px"};font-weight:bold;white-space:nowrap;box-shadow:0 2px 4px rgba(0,0,0,0.2);z-index:10;">${label}</div>
            </div>
          `;
        }

        const iSize = isUser ? [40, 54] : m.photoUrl ? [36, 62] : [34, 46];
        const iAnchor = isUser ? [20, 54] : m.photoUrl ? [18, 62] : [17, 46];
        const icon = L.divIcon({
          className: "custom-marker",
          html,
          iconSize: iSize as [number, number],
          iconAnchor: iAnchor as [number, number],
        });

        const marker = L.marker([m.position.lat, m.position.lng], {
          icon,
        }).addTo(mapInstanceRef.current);
        if (m.popupContent) {
          marker.bindPopup(m.popupContent, {
            maxWidth: 280,
            className: "leaflet-custom-popup",
          });
        } else if (m.onClick) {
          marker.on("click", m.onClick);
        }
        engineMarkersRef.current.push(marker);
        if (
          m.id &&
          (m.id.includes("live-sitter") || m.id.includes("sitter-live"))
        ) {
          liveMarkerRef.current = marker;
          liveMarkerIdRef.current = m.id;
        }
      }
    });
  }, [mapEngine, markers]);

  // Search Radius Circle
  useEffect(() => {
    if (!mapInstanceRef.current || mapEngine === "loading") return;

    // Clear old circle
    if (radiusCircleRef.current) {
      if (mapEngine === "google") {
        radiusCircleRef.current.setMap(null);
      } else if (mapEngine === "leaflet") {
        radiusCircleRef.current.remove();
      }
      radiusCircleRef.current = null;
    }

    if (!searchRadius) return;

    const { center, radiusKm } = searchRadius;
    const radiusMeters = radiusKm * 1000;

    if (mapEngine === "google") {
      const google = window.google;
      if (!google) return;
      radiusCircleRef.current = new google.maps.Circle({
        center,
        radius: radiusMeters,
        fillColor: "#3b82f6",
        fillOpacity: 0.12,
        strokeColor: "#3b82f6",
        strokeOpacity: 0.5,
        strokeWeight: 3,
        clickable: false,
        map: mapInstanceRef.current,
      });
    } else if (mapEngine === "leaflet") {
      const L = window.L;
      if (!L) return;
      radiusCircleRef.current = L.circle([center.lat, center.lng], {
        radius: radiusMeters,
        color: "#3b82f6",
        fillColor: "#3b82f6",
        fillOpacity: 0.12,
        weight: 3,
        opacity: 0.5,
        interactive: false,
      }).addTo(mapInstanceRef.current);
    }
  }, [searchRadius, mapEngine]);

  return (
    <div
      className={cn(
        "relative w-full h-full min-h-[300px] md:min-h-[400px]",
        className
      )}
    >
      <div
        ref={mapContainerRef}
        className="w-full h-full rounded-xl overflow-hidden shadow-lg border border-border/50"
      />

      {mapEngine !== "loading" && isMobile && showDirections && (
        <div className="absolute bottom-6 right-6">
          <button
            onClick={() => {
              if (externalNavDestination) {
                if (navigator.geolocation) {
                  navigator.geolocation.getCurrentPosition(p => {
                    openExternalDirections(
                      { lat: p.coords.latitude, lng: p.coords.longitude },
                      externalNavDestination
                    );
                  });
                }
              } else {
                const sitter = markers.find(m => m.variant === "babysitter");
                if (sitter && navigator.geolocation) {
                  navigator.geolocation.getCurrentPosition(p => {
                    openExternalDirections(
                      { lat: p.coords.latitude, lng: p.coords.longitude },
                      sitter.position
                    );
                  });
                }
              }
            }}
            className="bg-primary text-white p-3 rounded-full shadow-xl active:scale-95 transition-transform flex items-center gap-2 font-semibold text-sm"
          >
            <Navigation className="w-5 h-5" />
            Navigate
          </button>
        </div>
      )}

      {mapEngine !== "loading" && showSatelliteToggle && (
        <div className="absolute top-4 right-4 flex flex-col gap-2 z-20">
          {/* Satellite/Streets Toggle */}
          <button
            onClick={() => {
              if (!mapInstanceRef.current) return;
              const isSatelliteOrHybrid =
                viewMode === "satellite" || viewMode === "hybrid";
              const newMode = isSatelliteOrHybrid ? "streets" : "satellite";
              if (mapEngine === "google") {
                const map = mapInstanceRef.current;
                map.setMapTypeId(
                  newMode === "satellite" ? "satellite" : "roadmap"
                );
              }
              setViewMode(newMode);
            }}
            className={cn(
              "px-4 py-2 rounded-lg text-sm font-medium shadow-lg transition-all duration-300 backdrop-blur-md",
              viewMode === "satellite" || viewMode === "hybrid"
                ? "bg-white text-gray-800 hover:bg-gray-100"
                : "bg-gray-800/90 text-white hover:bg-gray-700/90"
            )}
            title={
              viewMode === "satellite" || viewMode === "hybrid"
                ? "Switch to Streets"
                : "Switch to Satellite"
            }
          >
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4" />
              {viewMode === "satellite" || viewMode === "hybrid"
                ? "Streets"
                : "Satellite"}
            </div>
          </button>

          {/* 3D Toggle */}
          {enable3D &&
            mapEngine === "google" &&
            (viewMode === "satellite" || viewMode === "hybrid") && (
              <button
                onClick={() => {
                  if (mapInstanceRef.current) {
                    const map = mapInstanceRef.current;
                    const newTilt = map.getTilt() > 0 ? 0 : 45;
                    map.setTilt(newTilt);
                    if (newTilt > 0) {
                      map.setHeading(map.getHeading() + 45);
                    }
                  }
                }}
                className="px-4 py-2 rounded-lg text-sm font-semibold shadow-lg bg-blue-600 text-white hover:bg-blue-700 transition-all duration-300 backdrop-blur-md"
                title="Toggle 3D Buildings"
              >
                <div className="flex items-center gap-2">
                  <MapIcon className="w-4 h-4" />
                  3D
                </div>
              </button>
            )}
        </div>
      )}
    </div>
  );
}

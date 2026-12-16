/**
 * Geoapify Map API Utilities
 * Free tier: 3000 requests/day, 30 req/min
 * Fallback to Google Maps if Geoapify fails
 */

const GEOAPIFY_BASE = "https://api.geoapify.com";
const GOOGLE_MAPS_BASE = "https://maps.googleapis.com/maps/api";

export interface PlaceResult {
  place_id: string;
  display_name: string;
  formatted?: string;
  lat: number;
  lng: number;
  address?: {
    city?: string;
    state?: string;
    country?: string;
  };
}

export interface LocationCoordinates {
  lat: number;
  lng: number;
}

export interface DirectionsResult {
  distance: string;
  duration: string;
  path: LocationCoordinates[];
}

/**
 * Search places with autocomplete using Geoapify
 * Falls back to Google Places if Geoapify fails
 */
export async function searchPlaces(
  input: string,
  apiKey: string,
  googleKey?: string
): Promise<PlaceResult[]> {
  try {
    // Try Geoapify first
    const res = await fetch(
      `${GEOAPIFY_BASE}/v1/geocode/autocomplete?text=${encodeURIComponent(input)}&apiKey=${apiKey}&limit=5&type=city`
    );

    if (res.ok) {
      const data = await res.json();
      return (data.features || []).map((f: any) => ({
        place_id: f.properties.place_id || f.properties.osm_id || f.id,
        display_name: f.properties.formatted || f.properties.name || "",
        formatted: f.properties.formatted,
        lat: f.geometry.coordinates[1],
        lng: f.geometry.coordinates[0],
        address: f.properties.address,
      }));
    }

    throw new Error(`Geoapify failed: ${res.status}`);
  } catch (error) {
    console.warn("[Maps] Geoapify failed, trying Google fallback...", error);

    // Fallback to Google Maps if key provided
    if (googleKey) {
      try {
        const inputParam = encodeURIComponent(JSON.stringify({ input: input }));
        const res = await fetch(
          `/api/trpc/maps.autocomplete?batch=1&input=${inputParam}`
        );
        const [batchRes] = await res.json();
        const data = batchRes.result.data;

        if (data.status === "OK") {
          return (data.predictions || []).map((p: any) => ({
            place_id: p.place_id,
            display_name: p.description,
            formatted: p.structured_formatting?.main_text,
            lat: 0,
            lng: 0,
          }));
        }
      } catch (googleError) {
        console.error("[Maps] Google fallback also failed:", googleError);
      }
    }

    return [];
  }
}

/**
 * Get place details by place_id using Geoapify
 * Falls back to Google Places if needed
 */
export async function getPlaceDetails(
  placeId: string,
  apiKey: string,
  googleKey?: string
): Promise<LocationCoordinates | null> {
  try {
    // Try Geoapify first
    const res = await fetch(
      `${GEOAPIFY_BASE}/v2/places/${placeId}?apiKey=${apiKey}`
    );

    if (res.ok) {
      const data = await res.json();
      const feature = data.features?.[0];
      if (feature) {
        return {
          lat: feature.geometry.coordinates[1],
          lng: feature.geometry.coordinates[0],
        };
      }
    }

    throw new Error(`Geoapify failed: ${res.status}`);
  } catch (error) {
    console.warn("[Maps] Geoapify failed, trying Google fallback...", error);

    if (googleKey) {
      try {
        const inputParam = encodeURIComponent(JSON.stringify({ placeId }));
        const res = await fetch(
          `/api/trpc/maps.details?batch=1&input=${inputParam}`
        );
        const [batchRes] = await res.json();
        const data = batchRes.result.data;

        if (data.status === "OK" && data.result?.geometry?.location) {
          return {
            lat: data.result.geometry.location.lat,
            lng: data.result.geometry.location.lng,
          };
        }
      } catch (googleError) {
        console.error("[Maps] Google fallback also failed:", googleError);
      }
    }

    return null;
  }
}

/**
 * Geocode address to coordinates using Geoapify
 * Falls back to Google Geocoder if needed
 */
export async function geocode(
  address: string,
  apiKey: string,
  googleKey?: string
): Promise<LocationCoordinates | null> {
  try {
    const res = await fetch(
      `${GEOAPIFY_BASE}/v1/geocode/search?text=${encodeURIComponent(address)}&apiKey=${apiKey}&limit=1`
    );

    if (res.ok) {
      const data = await res.json();
      const feature = data.features?.[0];
      if (feature) {
        return {
          lat: feature.geometry.coordinates[1],
          lng: feature.geometry.coordinates[0],
        };
      }
    }

    throw new Error(`Geoapify failed: ${res.status}`);
  } catch (error) {
    console.warn("[Maps] Geoapify failed, trying Google fallback...", error);

    if (googleKey) {
      try {
        const inputParam = encodeURIComponent(JSON.stringify({ address }));
        const res = await fetch(
          `/api/trpc/maps.geocode?batch=1&input=${inputParam}`
        );
        const [batchRes] = await res.json();
        const data = batchRes.result.data;

        if (data.status === "OK" && data.results?.[0]?.geometry?.location) {
          return {
            lat: data.results[0].geometry.location.lat,
            lng: data.results[0].geometry.location.lng,
          };
        }
      } catch (googleError) {
        console.error("[Maps] Google fallback also failed:", googleError);
      }
    }

    return null;
  }
}

/**
 * Reverse geocode coordinates to address using Geoapify
 */
export async function reverseGeocode(
  lat: number,
  lng: number,
  apiKey: string
): Promise<string | null> {
  try {
    const res = await fetch(
      `${GEOAPIFY_BASE}/v1/geocode/reverse?lat=${lat}&lon=${lng}&apiKey=${apiKey}`
    );

    if (res.ok) {
      const data = await res.json();
      return data.features?.[0]?.properties?.formatted || null;
    }

    return null;
  } catch (error) {
    console.error("[Maps] Reverse geocoding failed:", error);
    return null;
  }
}

/**
 * Decodes Google's encoded polyline format into an array of coordinates
 */
export function decodePolyline(encoded: string): LocationCoordinates[] {
  const points: LocationCoordinates[] = [];
  let index = 0;
  const len = encoded.length;
  let lat = 0,
    lng = 0;

  while (index < len) {
    let b,
      shift = 0,
      result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    const dlat = result & 1 ? ~(result >> 1) : result >> 1;
    lat += dlat;

    shift = 0;
    result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    const dlng = result & 1 ? ~(result >> 1) : result >> 1;
    lng += dlng;

    points.push({ lat: lat / 1e5, lng: lng / 1e5 });
  }
  return points;
}

/**
 * Get directions between two points using Geoapify (OSRM)
 * Falls back to Google Directions if needed
 */
export async function getDirections(
  origin: LocationCoordinates,
  destination: LocationCoordinates,
  apiKey: string,
  googleKey?: string
): Promise<DirectionsResult | null> {
  try {
    const res = await fetch(
      `${GEOAPIFY_BASE}/v1/routing?waypoints=${origin.lat},${origin.lng}|${destination.lat},${destination.lng}&mode=drive&apiKey=${apiKey}`
    );

    if (res.ok) {
      const data = await res.json();
      const route = data.features?.[0];
      if (route?.properties) {
        return {
          distance:
            route.properties.distance?.text ||
            `${route.properties.distance?.value || 0}m`,
          duration:
            route.properties.time?.text ||
            `${route.properties.time?.value || 0}s`,
          path:
            route.geometry?.coordinates[0]?.map((c: [number, number]) => ({
              lng: c[0],
              lat: c[1],
            })) || [],
        };
      }
    }

    throw new Error(`Geoapify failed: ${res.status}`);
  } catch (error) {
    console.warn("[Maps] Geoapify failed, trying Google fallback...", error);

    if (googleKey) {
      try {
        const inputParam = encodeURIComponent(
          JSON.stringify({
            origin: `${origin.lat},${origin.lng}`,
            destination: `${destination.lat},${destination.lng}`,
          })
        );
        const res = await fetch(
          `/api/trpc/maps.directions?batch=1&input=${inputParam}`
        );
        const [batchRes] = await res.json();
        const data = batchRes.result.data;

        if (data.status === "OK" && data.routes?.[0]) {
          return {
            distance: data.routes[0].legs[0].distance.text,
            duration: data.routes[0].legs[0].duration.text,
            path: decodePolyline(data.routes[0].overview_polyline.points),
          };
        }
      } catch (googleError) {
        console.error("[Maps] Google fallback also failed:", googleError);
      }
    }

    return null;
  }
}

/**
 * Calculate distance using Haversine formula (free, no API needed)
 */
export function calculateDistance(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 3959; // Earth's radius in miles
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function calculateDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  return calculateDistance(lat1, lng1, lat2, lng2) * 1.609344;
}

/**
 * Get Geoapify map tile URL for OSM-Bright style
 */
export function getOSMBrightTileUrl(apiKey: string): string {
  return `https://maps.geoapify.com/v1/tile/osm-bright/{z}/{x}/{y}.png?apiKey=${apiKey}`;
}

/**
 * Get Leaflet tile layer for Geoapify OSM-Bright
 */
export function getLeafletTileLayer(apiKey: string) {
  return {
    url: getOSMBrightTileUrl(apiKey),
    options: {
      attribution:
        '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors | © <a href="https://geoapify.com/">Geoapify</a>',
      maxZoom: 20,
    },
  };
}

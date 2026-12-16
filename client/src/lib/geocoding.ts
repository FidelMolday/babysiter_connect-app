import { geocode } from "./geoapify-maps";

export async function geocodeAddress(address: string) {
  const apiKey = import.meta.env.VITE_GEOAPIFY_API_KEY ?? "";
  return geocode(address, apiKey, import.meta.env.VITE_GOOGLE_MAPS_API_KEY);
}

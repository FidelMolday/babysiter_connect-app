import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { publicProcedure, router } from "../_core/trpc";

export const mapsRouter = router({
  autocomplete: publicProcedure
    .input(z.object({ input: z.string() }))
    .query(async ({ input }) => {
      try {
        const { makeRequest } = await import("../_core/map");
        return await makeRequest<any>("/maps/api/place/autocomplete/json", {
          input: input.input,
          types: "(cities)",
        });
      } catch (error) {
        console.error("[Maps] Autocomplete error:", error);
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to fetch place suggestions",
        });
      }
    }),
  details: publicProcedure
    .input(z.object({ placeId: z.string() }))
    .query(async ({ input }) => {
      try {
        const { makeRequest } = await import("../_core/map");
        return await makeRequest<any>("/maps/api/place/details/json", {
          place_id: input.placeId,
          fields: "geometry,formatted_address",
        });
      } catch (error) {
        console.error("[Maps] Details error:", error);
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to fetch place details",
        });
      }
    }),
  geocode: publicProcedure
    .input(z.object({ address: z.string() }))
    .query(async ({ input }) => {
      try {
        const { makeRequest } = await import("../_core/map");
        return await makeRequest<any>("/maps/api/geocode/json", {
          address: input.address,
        });
      } catch (error) {
        console.error("[Maps] Geocode error:", error);
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to geocode address",
        });
      }
    }),
  directions: publicProcedure
    .input(z.object({ origin: z.string(), destination: z.string() }))
    .query(async ({ input }) => {
      const { makeRequest } = await import("../_core/map");
      return makeRequest<any>("/maps/api/directions/json", {
        origin: input.origin,
        destination: input.destination,
      });
    }),
});

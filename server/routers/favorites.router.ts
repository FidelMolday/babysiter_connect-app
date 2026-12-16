import { z } from "zod";
import { protectedProcedure, router } from "../_core/trpc";
import {
  addFavorite,
  removeFavorite,
  getFavorites,
  getUserById,
  getBabysitterProfile,
} from "../db";

export const favoritesRouter = router({
  add: protectedProcedure
    .input(z.object({ babysitterId: z.number() }))
    .mutation(async ({ ctx, input }) => {
      await addFavorite(ctx.user.id, input.babysitterId);
      return { success: true };
    }),
  remove: protectedProcedure
    .input(z.object({ babysitterId: z.number() }))
    .mutation(async ({ ctx, input }) => {
      await removeFavorite(ctx.user.id, input.babysitterId);
      return { success: true };
    }),
  list: protectedProcedure.query(async ({ ctx }) => {
    const favs = await getFavorites(ctx.user.id);
    const enriched = await Promise.all(
      favs.map(async (f: any) => {
        const user = await getUserById(f.babysitterId);
        const profile = await getBabysitterProfile(f.babysitterId);
        return { ...f, user, profile };
      })
    );
    return enriched;
  }),
});

import { z } from "zod";
import { protectedProcedure, router } from "../_core/trpc";
import {
  getNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  upsertDeviceToken,
} from "../db";

export const notificationsRouter = router({
  list: protectedProcedure.query(async ({ ctx }) => {
    return getNotifications(ctx.user.id);
  }),
  markRead: protectedProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ ctx, input }) => {
      await markNotificationRead(input.id, ctx.user.id);
      return { success: true };
    }),
  markAllRead: protectedProcedure.mutation(async ({ ctx }) => {
    await markAllNotificationsRead(ctx.user.id);
    return { success: true };
  }),
  registerDeviceToken: protectedProcedure
    .input(z.object({ token: z.string(), platform: z.string().optional() }))
    .mutation(async ({ ctx, input }) => {
      await upsertDeviceToken(
        ctx.user.id,
        input.token,
        input.platform ?? "web"
      );
      return { success: true };
    }),
});

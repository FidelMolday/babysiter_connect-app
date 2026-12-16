import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { protectedProcedure, router } from "../_core/trpc";
import {
  getBookingById,
  getMessages,
  markMessagesRead,
  createMessage,
  createNotification,
} from "../db";
import { sanitize } from "./_shared";

export const messagesRouter = router({
  list: protectedProcedure
    .input(z.object({ bookingId: z.number() }))
    .query(async ({ ctx, input }) => {
      const booking = await getBookingById(input.bookingId);
      if (!booking) throw new TRPCError({ code: "NOT_FOUND" });
      if (
        booking.parentId !== ctx.user.id &&
        booking.babysitterId !== ctx.user.id
      ) {
        throw new TRPCError({ code: "FORBIDDEN" });
      }
      if (booking.status === "pending") {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Chat is locked until booking is confirmed",
        });
      }
      const msgs = await getMessages(input.bookingId);
      await markMessagesRead(input.bookingId, ctx.user.id);
      return msgs;
    }),

  send: protectedProcedure
    .input(z.object({ bookingId: z.number(), content: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      const booking = await getBookingById(input.bookingId);
      if (!booking) throw new TRPCError({ code: "NOT_FOUND" });
      if (
        booking.parentId !== ctx.user.id &&
        booking.babysitterId !== ctx.user.id
      ) {
        throw new TRPCError({ code: "FORBIDDEN" });
      }
      if (booking.status !== "confirmed") {
        throw new TRPCError({
          code: "FORBIDDEN",
          message:
            "Chat is only available for confirmed bookings that haven't been completed yet.",
        });
      }
      await createMessage({
        bookingId: input.bookingId,
        senderId: ctx.user.id,
        content: sanitize(input.content),
        sentAt: new Date(),
      });
      const recipientId =
        booking.parentId === ctx.user.id
          ? booking.babysitterId
          : booking.parentId;
      await createNotification({
        userId: recipientId,
        type: "new_message",
        title: "New Message",
        message: "You have a new message.",
        relatedId: input.bookingId,
      });
      return { success: true };
    }),

  markRead: protectedProcedure
    .input(z.object({ bookingId: z.number() }))
    .mutation(async ({ ctx, input }) => {
      await markMessagesRead(input.bookingId, ctx.user.id);
      return { success: true };
    }),
});

import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { protectedProcedure, publicProcedure, router } from "../_core/trpc";
import {
  getBookingById,
  createReview,
  updateBooking,
  updateBabysitterRating,
  getReviewsForBabysitter,
  upsertPlatformReview,
  getPlatformReviewByReviewer,
  getPlatformReviews,
} from "../db";

export const reviewsRouter = router({
  submit: protectedProcedure
    .input(
      z.object({
        bookingId: z.number(),
        rating: z.number().min(1).max(5),
        comment: z.string().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const booking = await getBookingById(input.bookingId);
      if (!booking) throw new TRPCError({ code: "NOT_FOUND" });
      if (booking.status !== "completed") {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Can only review completed bookings",
        });
      }
      if (
        booking.parentId !== ctx.user.id &&
        booking.babysitterId !== ctx.user.id
      ) {
        throw new TRPCError({ code: "FORBIDDEN" });
      }

      const isParent = booking.parentId === ctx.user.id;
      if (isParent && booking.reviewedByParent) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Already reviewed",
        });
      }
      if (!isParent && booking.reviewedByBabysitter) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Already reviewed",
        });
      }

      const revieweeId = isParent ? booking.babysitterId : booking.parentId;
      await createReview({
        bookingId: input.bookingId,
        reviewerId: ctx.user.id,
        revieweeId,
        rating: input.rating,
        comment: input.comment,
        isPublic: isParent ? true : false,
      });

      if (isParent) {
        await updateBooking(input.bookingId, { reviewedByParent: true });
        await updateBabysitterRating(booking.babysitterId);
      } else {
        await updateBooking(input.bookingId, { reviewedByBabysitter: true });
      }

      return { success: true };
    }),

  getForBabysitter: publicProcedure
    .input(z.object({ userId: z.number() }))
    .query(async ({ input }) => {
      return getReviewsForBabysitter(input.userId);
    }),

  submitPlatformReview: protectedProcedure
    .input(
      z.object({
        rating: z.number().min(1).max(5),
        comment: z.string().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      await upsertPlatformReview(ctx.user.id, input.rating, input.comment);
      return { success: true };
    }),

  getMyPlatformReview: protectedProcedure.query(async ({ ctx }) => {
    return getPlatformReviewByReviewer(ctx.user.id);
  }),

  getPlatformReviews: publicProcedure.query(async () => {
    return getPlatformReviews();
  }),
});

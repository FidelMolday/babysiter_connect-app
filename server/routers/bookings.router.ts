import { TRPCError } from "@trpc/server";
import { z } from "zod";
import bcrypt from "bcryptjs";
import {
  protectedProcedure,
  publicProcedure,
  adminProcedure,
  isAdmin,
  router,
} from "../_core/trpc";
import { and, eq, or } from "drizzle-orm";
import { babysitterProfiles, bookings, users } from "../../drizzle/schema";
import {
  sendBookingConfirmationEmail,
  sendReviewPromptEmail,
} from "../_core/email";
import { sendSmsSafe, sendSmsToBoth } from "../_core/sms";
import { getDb } from "../db";
import {
  getUserById,
  getAdminUsers,
  createBooking,
  getBookingsForUser,
  getBookingById,
  updateBooking,
  getBabysitterProfile,
  getBabysitterProfileById,
  createNotification,
  createNotifications,
  getActiveSessionForBabysitter,
  getActiveSessionForParent,
  createSessionEvent,
  getSessionEvents,
  getCompletedSessionsForUser,
  getSessionsAwaitingCheckIn,
  isBabysitterAvailable,
  insertGpsPoints,
  getGpsTrail,
  createRecurringChildBookings,
  createPayoutQueueEntry,
  updateBookingPayoutStatus,
  updateUser,
} from "../db";
import {
  calcBookingAmounts,
  calcHours,
  handleEmailError,
  sanitize,
  rateLimit,
} from "./_shared";
import { ENV } from "../_core/env";

export const bookingsRouter = router({
    create: protectedProcedure
      .input(
        z.object({
          babysitterId: z.number(),
          bookingType: z.enum(["hourly", "daily", "monthly"]).default("hourly"),
          sessionDate: z.string(),
          endDate: z.string().optional(),
          startTime: z.string().optional(),
          endTime: z.string().optional(),
          numberOfDays: z.number().optional(),
          parentMessage: z.string().optional(),
          repeatFrequency: z
            .enum(["none", "weekly", "biweekly", "monthly"])
            .default("none"),
          repeatInterval: z.number().default(1),
          repeatEndDate: z.string().optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        rateLimit(`booking:${ctx.user.id}`, 10, 60 * 1000);

        if (isAdmin(ctx.user)) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "Admins cannot create bookings",
          });
        }

        const db = await getDb();
        if (!db)
          throw new TRPCError({
            code: "INTERNAL_SERVER_ERROR",
            message: "Database unavailable",
          });

        const TWO_HOURS_MS = 2 * 60 * 60 * 1000;
        const THIRTY_MIN_MS = 30 * 60 * 1000;
        const FIVE_DAYS_MS = 5 * 24 * 60 * 60 * 1000;

        let bookingAmounts: any = null;

        const result = await db.transaction(async (tx: any) => {
          // Acquire row-level lock on babysitter profile to prevent concurrent bookings
          const [profile] = await tx
            .select()
            .from(babysitterProfiles)
            .where(eq(babysitterProfiles.userId, input.babysitterId))
            .for("update")
            .limit(1);

          if (!profile)
            throw new TRPCError({
              code: "NOT_FOUND",
              message: "Babysitter not found",
            });
          if (profile.verificationStatus !== "verified") {
            throw new TRPCError({
              code: "BAD_REQUEST",
              message: "Babysitter is not verified",
            });
          }

          // Kenyan sitters only offer daily/monthly bookings
          const isKenyan =
            profile.country === "Kenya" || profile.country === "KE";
          if (isKenyan && input.bookingType === "hourly") {
            throw new TRPCError({
              code: "BAD_REQUEST",
              message:
                "Hourly bookings are not available for babysitters in Kenya. Please select a daily or monthly booking.",
            });
          }

          // Fetch target babysitter's user record to verify suspension status
          const [sitterUser] = await tx
            .select()
            .from(users)
            .where(eq(users.id, input.babysitterId))
            .limit(1);

          if (!sitterUser)
            throw new TRPCError({
              code: "NOT_FOUND",
              message: "Babysitter user not found",
            });
          if (sitterUser.isSuspended) {
            throw new TRPCError({
              code: "FORBIDDEN",
              message:
                "This babysitter's account is suspended and cannot accept new bookings.",
            });
          }
          if (
            sitterUser.suspendedUntil &&
            new Date(sitterUser.suspendedUntil) > new Date()
          ) {
            throw new TRPCError({
              code: "FORBIDDEN",
              message:
                "This babysitter's account is temporarily suspended and cannot accept new bookings.",
            });
          }

          const bookingType = input.bookingType;
          let hours = 0;
          let endDate = input.endDate || input.sessionDate;

          if (bookingType === "hourly") {
            if (!input.startTime || !input.endTime) {
              throw new TRPCError({
                code: "BAD_REQUEST",
                message: "Start and end time required for hourly bookings",
              });
            }
            hours = calcHours(input.startTime, input.endTime);
            if (hours <= 0)
              throw new TRPCError({
                code: "BAD_REQUEST",
                message: "Invalid time range",
              });
          } else if (bookingType === "monthly") {
            if (!input.endDate) {
              throw new TRPCError({
                code: "BAD_REQUEST",
                message: "End date required for monthly bookings",
              });
            }
            endDate = input.endDate;
          }

          const isAvailable = await isBabysitterAvailable(
            input.babysitterId,
            input.sessionDate,
            bookingType,
            { startTime: input.startTime, endTime: input.endTime, endDate },
            tx
          );
          if (!isAvailable) {
            throw new TRPCError({
              code: "BAD_REQUEST",
              message: "Babysitter is not available at this time.",
            });
          }

          const now = new Date();
          const sessionDateTime = new Date(
            `${input.sessionDate}T${input.startTime || "00:00"}:00`
          );
          const isEmergency =
            sessionDateTime.getTime() - now.getTime() <= 24 * 60 * 60 * 1000 &&
            sessionDateTime > now;

          const babysitterCurrency = profile.currency || "USD";
          const amounts = calcBookingAmounts(
            bookingType,
            profile,
            {
              hours,
              numberOfDays: input.numberOfDays,
            },
            babysitterCurrency,
            isEmergency
          );
          bookingAmounts = amounts;
          let acceptDeadline: Date;

          if (bookingType === "hourly") {
            const sessionStart = new Date(
              `${input.sessionDate}T${input.startTime}:00`
            );
            const twoHoursFromNow = new Date(now.getTime() + TWO_HOURS_MS);
            acceptDeadline =
              sessionStart < twoHoursFromNow ? sessionStart : twoHoursFromNow;
            if (acceptDeadline <= now) {
              throw new TRPCError({
                code: "BAD_REQUEST",
                message:
                  "Session start time must be at least 2 hours from now.",
              });
            }
          } else if (bookingType === "daily") {
            const dayBefore = new Date(`${input.sessionDate}T00:00:00`);
            dayBefore.setDate(dayBefore.getDate() - 1);
            acceptDeadline =
              dayBefore > now
                ? dayBefore
                : new Date(now.getTime() + THIRTY_MIN_MS);
          } else {
            const fiveDaysBefore = new Date(
              now.getTime() + FIVE_DAYS_MS
            );
            acceptDeadline =
              fiveDaysBefore > now
                ? fiveDaysBefore
                : new Date(now.getTime() + THIRTY_MIN_MS);
          }

          const [inserted] = await tx
            .insert(bookings)
            .values({
              parentId: ctx.user.id,
              babysitterId: input.babysitterId,
              bookingType,
              sessionDate: input.sessionDate,
              endDate,
              startTime: bookingType === "hourly" ? input.startTime! : null,
              endTime: bookingType === "hourly" ? input.endTime! : null,
              totalHours:
                bookingType === "hourly" ? String(hours.toFixed(2)) : null,
              numberOfDays:
                bookingType === "monthly" ? (input.numberOfDays ?? 30) : null,
              grossAmount: String(amounts.grossAmount.toFixed(2)),
              platformFee: String(amounts.platformFee.toFixed(2)),
              totalAmount: String(amounts.totalAmount.toFixed(2)),
              babysitterPayout: String(amounts.babysitterPayout.toFixed(2)),
              parentMessage: sanitize(input.parentMessage) || null,
              acceptDeadline,
              status: "pending",
              currency: amounts.currency || "USD",
              isEmergency: isEmergency ? true : false,
            })
            .returning({ id: bookings.id });

          const bookingId = inserted.id;

          return {
            success: true,
            bookingId,
            totalAmount: amounts.totalAmount,
            isEmergency,
          };
        });

        // Create notification after successful booking transaction
        await createNotification({
          userId: input.babysitterId,
          type: "booking_request",
          title: `New ${input.bookingType} Booking Request`,
          message: `You have a new ${input.bookingType} booking request for ${input.sessionDate}`,
        });

        // SMS the babysitter about the new booking request
        const babysitterUser = await getUserById(input.babysitterId);
        const parentName = ctx.user.name ?? "A parent";
        await sendSmsSafe(
          babysitterUser?.phone,
          `BabySitter Connect: New booking request from ${parentName} for ${input.sessionDate}. Open the app to respond.`,
          "booking request to babysitter"
        );

        // Generate recurring child bookings if repeat frequency is set
        if (input.repeatFrequency !== "none" && input.repeatEndDate) {
          try {
            await createRecurringChildBookings(
              result.bookingId,
              input.sessionDate,
              input.startTime,
              input.endTime,
              input.endDate ?? null,
              input.repeatFrequency,
              input.repeatInterval,
              input.repeatEndDate,
              ctx.user.id,
              input.babysitterId,
              input.bookingType,
              Number(Number(bookingAmounts.grossAmount).toFixed(2)),
              Number(Number(bookingAmounts.platformFee).toFixed(2)),
              Number(Number(bookingAmounts.totalAmount).toFixed(2)),
              Number(Number(bookingAmounts.babysitterPayout).toFixed(2)),
              input.numberOfDays ?? null,
              bookingAmounts.currency || "USD"
            );
          } catch (e) {
            console.error("[Recurring] Failed to generate child bookings:", e);
            // Don't fail the main booking — log and continue
          }
        }

        return result;
      }),
    list: protectedProcedure
      .input(z.object({ role: z.enum(["parent", "babysitter"]).optional() }))
      .query(async ({ ctx, input }) => {
        const user = await getUserById(ctx.user.id);
        const role =
          input.role ??
          (user?.appRole === "babysitter" ? "babysitter" : "parent");
        const bookingList = await getBookingsForUser(
          ctx.user.id,
          role as "parent" | "babysitter"
        );

        // Enrich with user info
        const enriched = await Promise.all(
          bookingList.map(async (b: any) => {
            const otherUserId = role === "parent" ? b.babysitterId : b.parentId;
            const otherUser = await getUserById(otherUserId);
            const profile =
              role === "parent"
                ? await getBabysitterProfile(b.babysitterId)
                : null;
            return { ...b, otherUser, babysitterProfile: profile };
          })
        );
        return enriched;
      }),

    getById: protectedProcedure
      .input(z.object({ id: z.number() }))
      .query(async ({ ctx, input }) => {
        const booking = await getBookingById(input.id);
        if (!booking) throw new TRPCError({ code: "NOT_FOUND" });
        if (
          booking.parentId !== ctx.user.id &&
          booking.babysitterId !== ctx.user.id &&
          !isAdmin(ctx.user)
        ) {
          throw new TRPCError({ code: "FORBIDDEN" });
        }
        const parent = await getUserById(booking.parentId);
        const babysitter = await getUserById(booking.babysitterId);
        const babysitterProfile = await getBabysitterProfile(
          booking.babysitterId
        );

        let paymentAuthorized = false;
        if (booking.stripePaymentIntentId) {
          try {
            const { getPaymentIntent } = await import("../_core/stripe");
            const intent = await getPaymentIntent(
              booking.stripePaymentIntentId
            );
            paymentAuthorized =
              intent.status === "requires_capture" ||
              intent.status === "succeeded";
          } catch (error) {
            console.error("[Stripe] Failed to check payment status:", error);
          }
        }

        return {
          ...booking,
          parent: parent
            ? {
                id: parent.id,
                name: parent.name,
                profilePhotoUrl: parent.profilePhotoUrl,
                locationLat: parent.locationLat,
                locationLng: parent.locationLng,
                address: parent.address,
                city: parent.city,
              }
            : null,
          babysitter: babysitter
            ? {
                id: babysitter.id,
                name: babysitter.name,
                profilePhotoUrl: babysitter.profilePhotoUrl,
              }
            : null,
          babysitterProfile: babysitterProfile
            ? {
                id: babysitterProfile.id,
                hourlyRate: babysitterProfile.hourlyRate,
                dailyRate: babysitterProfile.dailyRate,
                monthlyRate: babysitterProfile.monthlyRate,
                locationLat: babysitterProfile.locationLat,
                locationLng: babysitterProfile.locationLng,
                address: babysitterProfile.address,
                city: babysitterProfile.city,
              }
            : null,
          paymentAuthorized,
        };
      }),

    accept: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ ctx, input }) => {
        const booking = await getBookingById(input.id);
        if (!booking) throw new TRPCError({ code: "NOT_FOUND" });
        if (booking.babysitterId !== ctx.user.id)
          throw new TRPCError({ code: "FORBIDDEN" });
        if (booking.status !== "pending")
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Booking is not pending",
          });

        // Check temporary suspension (consecutive cancellations)
        const acceptingUser = await getUserById(ctx.user.id);
        if (
          acceptingUser?.suspendedUntil &&
          new Date(acceptingUser.suspendedUntil) > new Date()
        ) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message:
              "Your account has been temporarily suspended due to consecutive cancellations. Please try again later.",
          });
        }

        // Check deadline
        if (booking.acceptDeadline && new Date() > booking.acceptDeadline) {
          await updateBooking(input.id, {
            status: "cancelled",
            cancelledBy: "system",
            cancellationReason:
              "Auto-declined: no response within the acceptance window",
          });
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Acceptance window has expired",
          });
        }

        // Verify payment was authorized/completed before accepting
        if (booking.stripePaymentIntentId) {
          try {
            const { getPaymentIntent } = await import("../_core/stripe");
            const intent = await getPaymentIntent(
              booking.stripePaymentIntentId
            );
            const isHourly = booking.bookingType === "hourly";
            const paymentReady = isHourly
              ? intent.status === "requires_capture"
              : intent.status === "succeeded";
            if (!paymentReady) {
              throw new TRPCError({
                code: "BAD_REQUEST",
                message: isHourly
                  ? "Payment has not been authorized yet. Please wait for the parent to authorize payment."
                  : "Payment has not been completed yet. Please wait for the parent to complete payment.",
              });
            }
          } catch (error: any) {
            if (error instanceof TRPCError) throw error;
            console.error("[Stripe] Failed to check payment on accept:", error);
            throw new TRPCError({
              code: "INTERNAL_SERVER_ERROR",
              message: "Failed to verify payment status.",
            });
          }
        } else {
          // No PaymentIntent at all - payment hasn't been initiated
          throw new TRPCError({
            code: "BAD_REQUEST",
            message:
              "Payment has not been initiated yet. The parent needs to set up payment first.",
          });
        }

        // Generate session PIN on booking confirmation
        const pin = Math.floor(100000 + Math.random() * 900000).toString();
        const pinHash = await bcrypt.hash(pin, 10);
        await updateBooking(input.id, {
          status: "confirmed",
          pinCode: pinHash,
          sessionStatus: "scheduled",
        });
        await createNotification({
          userId: booking.parentId,
          type: "booking_confirmed",
          title: "Booking Confirmed!",
          message: `Your ${booking.bookingType ?? "hourly"} booking for ${booking.sessionDate} has been confirmed.`,
          relatedId: input.id,
        });
        const parent = await getUserById(booking.parentId);
        const babysitter = await getUserById(booking.babysitterId);
        const sessionDateStr =
          typeof booking.sessionDate === "string"
            ? booking.sessionDate
            : booking.sessionDate?.toISOString().split("T")[0];
        const sessionTime = `${booking.startTime ?? "--:--"} - ${booking.endTime ?? "--:--"}`;
        await createNotifications([
          {
            userId: booking.babysitterId,
            type: "session_pin",
            title: "Session PIN",
            message: `Your session PIN is: ${pin}. Keep it safe! Session: ${sessionDateStr} ${sessionTime}`,
            relatedId: input.id,
          },
          {
            userId: booking.parentId,
            type: "session_pin",
            title: "Session PIN",
            message: `Your session PIN is: ${pin}. Keep it safe! Session: ${sessionDateStr} ${sessionTime}`,
            relatedId: input.id,
          },
        ]);

        // SMS the PIN to both parties
        await sendSmsToBoth(
          parent?.phone,
          babysitter?.phone,
          `BabySitter Connect: Your session PIN is ${pin}. Session date: ${sessionDateStr}.`,
          `BabySitter Connect: Session PIN is ${pin}. Session: ${sessionDateStr}.`,
          "PIN"
        );

        // Send confirmation emails
        if (parent?.email && babysitter?.name) {
          sendBookingConfirmationEmail({
            parentEmail: parent.email,
            parentName: parent.name ?? "Parent",
            babysitterName: babysitter.name,
            sessionDate: sessionDateStr ?? "",
            startTime: booking.startTime ?? "--:--",
            endTime: booking.endTime ?? "--:--",
            totalAmount: Number(booking.totalAmount),
            bookingId: booking.id,
          }).catch(error =>
            handleEmailError(
              error,
              "booking_confirmation",
              parent.email,
              booking.id
            )
          );
        }

        return { success: true };
      }),

    decline: protectedProcedure
      .input(z.object({ id: z.number(), reason: z.string().optional() }))
      .mutation(async ({ ctx, input }) => {
        const booking = await getBookingById(input.id);
        if (!booking) throw new TRPCError({ code: "NOT_FOUND" });
        if (booking.babysitterId !== ctx.user.id)
          throw new TRPCError({ code: "FORBIDDEN" });
        if (booking.status !== "pending")
          throw new TRPCError({ code: "BAD_REQUEST" });

        if (booking.stripePaymentIntentId) {
          try {
            if (booking.bookingType === "hourly") {
              const { cancelPaymentIntent } = await import("../_core/stripe");
              await cancelPaymentIntent(booking.stripePaymentIntentId);
            } else {
              const { refundPaymentIntent } = await import("../_core/stripe");
              await refundPaymentIntent(booking.stripePaymentIntentId);
            }
          } catch (error) {
            console.error(
              "[Stripe] Failed to release funds on decline:",
              error
            );
            const adminUsers = await getAdminUsers();
            for (const admin of adminUsers) {
              await createNotification({
                userId: admin.id,
                type: "system_error",
                title: "Stripe Refund Failed on Decline",
                message: `Failed to release Stripe PaymentIntent ${booking.stripePaymentIntentId} for declined booking #${input.id}. Manual intervention required.`,
                relatedId: input.id,
              });
            }
          }
        }

        await updateBooking(input.id, {
          status: "cancelled",
          cancelledBy: "babysitter",
          cancellationReason: input.reason ?? "Declined by babysitter",
        });

        // Track consecutive cancellations for auto-suspension
        try {
          const babysitterUser = await getUserById(ctx.user.id);
          const newCount = (babysitterUser?.consecutiveCancellations ?? 0) + 1;
          if (newCount >= 2) {
            const suspendedUntil = new Date(Date.now() + 48 * 60 * 60 * 1000);
            await updateUser(ctx.user.id, {
              consecutiveCancellations: newCount,
              suspendedUntil: suspendedUntil
                .toISOString()
                .slice(0, 19)
                .replace("T", " "),
            });
            await createNotification({
              userId: ctx.user.id,
              type: "broadcast",
              title: "Account Suspended",
              message:
                "Your account has been suspended for 48 hours due to 2 consecutive cancellations.",
            });
          } else {
            await updateUser(ctx.user.id, {
              consecutiveCancellations: newCount,
            });
          }
        } catch (e) {
          console.error("[Suspension] Failed to track cancellation:", e);
        }

        await createNotification({
          userId: booking.parentId,
          type: "booking_declined",
          title: "Booking Declined",
          message: `Your ${booking.bookingType ?? "hourly"} booking request for ${booking.sessionDate} was declined.`,
          relatedId: input.id,
        });
        return { success: true };
      }),

    cancel: protectedProcedure
      .input(z.object({ id: z.number(), reason: z.string().optional() }))
      .mutation(async ({ ctx, input }) => {
        const booking = await getBookingById(input.id);
        if (!booking) throw new TRPCError({ code: "NOT_FOUND" });
        if (
          booking.parentId !== ctx.user.id &&
          booking.babysitterId !== ctx.user.id
        ) {
          throw new TRPCError({ code: "FORBIDDEN" });
        }
        if (!["pending", "confirmed"].includes(booking.status ?? "")) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Cannot cancel this booking",
          });
        }

        const cancelledBy =
          booking.parentId === ctx.user.id ? "parent" : "babysitter";

        let cancellationFee: number | null = null;

        // Parent cancellation fee logic (10% if within 24h of session and policy agreed)
        if (
          cancelledBy === "parent" &&
          booking.agreedToCancellationPolicy &&
          booking.stripePaymentIntentId
        ) {
          const sessionStart = new Date(
            `${booking.sessionDate}T${booking.startTime || "00:00"}:00`
          );
          const isWithin24h =
            sessionStart.getTime() - Date.now() <= 24 * 60 * 60 * 1000 &&
            sessionStart > new Date();
          if (isWithin24h) {
            const totalAmount = Number(booking.totalAmount ?? 0);
            cancellationFee = totalAmount * 0.1;
            const remainingAmount = totalAmount - cancellationFee;
            try {
              if (booking.bookingType === "hourly") {
                const { capturePartialPaymentIntent } = await import(
                  "../_core/stripe"
                );
                await capturePartialPaymentIntent(
                  booking.stripePaymentIntentId,
                  cancellationFee
                );
              } else {
                const { refundPaymentIntent } = await import("../_core/stripe");
                await refundPaymentIntent(
                  booking.stripePaymentIntentId,
                  remainingAmount
                );
              }
              await createNotification({
                userId: booking.parentId,
                type: "booking_cancelled",
                title: "Cancellation Fee Charged",
                message: `A cancellation fee of 10% (${cancellationFee.toFixed(2)} ${booking.currency || "USD"}) has been charged due to last-minute cancellation.`,
                relatedId: input.id,
              });
            } catch (error) {
              console.error(
                "[Stripe] Failed to process cancellation fee:",
                error
              );
              const adminUsers = await getAdminUsers();
              for (const admin of adminUsers) {
                await createNotification({
                  userId: admin.id,
                  type: "system_error",
                  title: "Stripe Cancellation Fee Failed",
                  message: `Failed to process 10% cancellation fee on PaymentIntent ${booking.stripePaymentIntentId} for booking #${input.id}. Manual intervention required.`,
                  relatedId: input.id,
                });
              }
              cancellationFee = null;
            }
          } else {
            // Normal release
            if (booking.stripePaymentIntentId) {
              try {
                if (booking.bookingType === "hourly") {
                  const { cancelPaymentIntent } = await import(
                    "../_core/stripe"
                  );
                  await cancelPaymentIntent(booking.stripePaymentIntentId);
                } else {
                  const { refundPaymentIntent } = await import(
                    "../_core/stripe"
                  );
                  await refundPaymentIntent(booking.stripePaymentIntentId);
                }
              } catch (error) {
                console.error(
                  "[Stripe] Failed to release funds on cancellation:",
                  error
                );
                const adminUsers = await getAdminUsers();
                for (const admin of adminUsers) {
                  await createNotification({
                    userId: admin.id,
                    type: "system_error",
                    title: "Stripe Refund Failed on Cancel",
                    message: `Failed to release/cancel PaymentIntent ${booking.stripePaymentIntentId} for booking #${input.id}. Manual intervention required.`,
                    relatedId: input.id,
                  });
                }
              }
            }
          }
        } else if (booking.stripePaymentIntentId) {
          try {
            if (booking.bookingType === "hourly") {
              const { cancelPaymentIntent } = await import("../_core/stripe");
              await cancelPaymentIntent(booking.stripePaymentIntentId);
            } else {
              const { refundPaymentIntent } = await import("../_core/stripe");
              await refundPaymentIntent(booking.stripePaymentIntentId);
            }
          } catch (error) {
            console.error(
              "[Stripe] Failed to release funds on cancellation:",
              error
            );
            const adminUsers = await getAdminUsers();
            for (const admin of adminUsers) {
              await createNotification({
                userId: admin.id,
                type: "system_error",
                title: "Stripe Refund Failed on Cancel",
                message: `Failed to release/cancel PaymentIntent ${booking.stripePaymentIntentId} for booking #${input.id}. Manual intervention required.`,
                relatedId: input.id,
              });
            }
          }
        }

        const wasEnRoute = !!booking.enRouteAt;
        await updateBooking(input.id, {
          status: "cancelled",
          cancelledBy,
          cancellationReason: input.reason,
          enRouteAt: null,
          arrivedAt: null,
          ...(cancellationFee !== null
            ? {
                platformFee: cancellationFee.toFixed(2),
                babysitterPayout: "0.00",
              }
            : {}),
        });

        // Track consecutive cancellations for babysitter auto-suspension
        if (cancelledBy === "babysitter") {
          try {
            const babysitterUser = await getUserById(ctx.user.id);
            const newCount =
              (babysitterUser?.consecutiveCancellations ?? 0) + 1;
            if (newCount >= 2) {
              const suspendedUntil = new Date(Date.now() + 48 * 60 * 60 * 1000);
              await updateUser(ctx.user.id, {
                consecutiveCancellations: newCount,
                suspendedUntil: suspendedUntil
                  .toISOString()
                  .slice(0, 19)
                  .replace("T", " "),
              });
              await createNotification({
                userId: ctx.user.id,
                type: "broadcast",
                title: "Account Suspended",
                message:
                  "Your account has been suspended for 48 hours due to 2 consecutive cancellations.",
              });
            } else {
              await updateUser(ctx.user.id, {
                consecutiveCancellations: newCount,
              });
            }
          } catch (e) {
            console.error("[Suspension] Failed to track cancellation:", e);
          }
        }

        const notifyUserId =
          cancelledBy === "parent" ? booking.babysitterId : booking.parentId;
        const cancellationTitle = wasEnRoute
          ? "Booking Cancelled — Sitter Was En Route"
          : "Booking Cancelled";
        const cancellationMessage = wasEnRoute
          ? `The ${booking.bookingType ?? "hourly"} booking for ${booking.sessionDate} was cancelled. The sitter was already on their way.`
          : `A ${booking.bookingType ?? "hourly"} booking for ${booking.sessionDate} was cancelled.`;
        await createNotification({
          userId: notifyUserId,
          type: "booking_cancelled",
          title: cancellationTitle,
          message: cancellationMessage,
          relatedId: input.id,
        });

        // SMS the other party if cancellation happened while en route
        if (wasEnRoute) {
          const notifyUser = await getUserById(notifyUserId);
          const actionBy =
            cancelledBy === "parent" ? "The parent" : "The babysitter";
          await sendSmsSafe(
            notifyUser?.phone,
            `BabySitter Connect: ${actionBy} cancelled the ${booking.bookingType ?? "hourly"} booking for ${booking.sessionDate}. The sitter was already on their way.`,
            "cancellation SMS"
          );
        }

        return { success: true };
      }),

    complete: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ ctx, input }) => {
        const booking = await getBookingById(input.id);
        if (!booking) throw new TRPCError({ code: "NOT_FOUND" });
        if (booking.parentId !== ctx.user.id && !isAdmin(ctx.user)) {
          throw new TRPCError({ code: "FORBIDDEN" });
        }

        // Capture Stripe PaymentIntent (only for hourly — daily/monthly already captured)
        if (booking.stripePaymentIntentId && booking.bookingType === "hourly") {
          try {
            const { capturePaymentIntent } = await import("../_core/stripe");
            await capturePaymentIntent(booking.stripePaymentIntentId);
          } catch (error) {
            console.error("[Stripe] Failed to capture payment:", error);
            throw new TRPCError({
              code: "INTERNAL_SERVER_ERROR",
              message: "Failed to capture payment. Please contact support.",
            });
          }
        }

        const now = new Date().toISOString().slice(0, 19).replace("T", " ");
        await updateBooking(input.id, {
          status: "completed",
          completedAt: now,
        });

        // Reset consecutive cancellations on completion
        try {
          await updateUser(booking.babysitterId, {
            consecutiveCancellations: 0,
          });
        } catch (e) {
          console.error(
            "[Suspension] Failed to reset consecutive cancellations:",
            e
          );
        }

        // Notify both parties
        await createNotification({
          userId: booking.parentId,
          type: "review_prompt",
          title: "How was your session?",
          message: "Please leave a review for your babysitter.",
          relatedId: input.id,
        });

        // ── Instant payout queue insertion for M-Pesa / Kenya ──
        try {
          const profile = await getBabysitterProfile(booking.babysitterId);
          if (
            profile &&
            profile.payoutMethod === "mpesa" &&
            profile.country === "Kenya"
          ) {
            if (profile.mpesaVerified && profile.mpesaPhone) {
              let amountKes: number;
              let fxRate: number;
              if ((booking.currency || "USD") === "KES") {
                amountKes = Number(booking.babysitterPayout);
                fxRate = 1;
              } else {
                const { usdToKes } = await import("../_core/forex");
                const result = await usdToKes(Number(booking.babysitterPayout));
                amountKes = result.kesAmount;
                fxRate = result.rate;
              }

              const processAfter = new Date(Date.now() + 60 * 60 * 1000)
                .toISOString()
                .slice(0, 19)
                .replace("T", " ");

              await createPayoutQueueEntry({
                bookingId: booking.id,
                babysitterId: booking.babysitterId,
                amountKes: String(amountKes),
                mpesaPhone: profile.mpesaPhone,
                fxRateUsed: String(fxRate),
                status: "pending",
                processAfter,
              });

              await updateBookingPayoutStatus(booking.id, "queued");

              try {
                const { emitPayoutStatus } = await import("../_core/socket");
                emitPayoutStatus(
                  booking.id,
                  booking.parentId,
                  booking.babysitterId,
                  "queued",
                  "Payout queued — processing in ~1 hour"
                );
              } catch (e) {
                /* socket not available */
              }

              await createNotification({
                userId: booking.babysitterId,
                type: "payout_processed",
                title: "Payment Queued",
                message: `Your payout of KES ${amountKes} has been queued. Funds will be sent to M-Pesa after the 1-hour review window.`,
                relatedId: booking.id,
              });
            } else {
              await createNotification({
                userId: booking.babysitterId,
                type: "payout_processed",
                title: "Session Completed",
                message:
                  "Your session is complete. Please verify your M-Pesa number in Payout Settings to receive payment.",
                relatedId: booking.id,
              });
            }
          } else if (
            profile?.payoutMethod === "stripe_connect" &&
            profile.stripeConnectAccountId
          ) {
            let chargeId: string | undefined;
            if (booking.stripePaymentIntentId) {
              try {
                const { getPaymentIntent } = await import("../_core/stripe");
                const intent = await getPaymentIntent(
                  booking.stripePaymentIntentId
                );
                chargeId =
                  typeof intent.latest_charge === "string"
                    ? intent.latest_charge
                    : intent.latest_charge?.id;
              } catch (e) {
                console.error(
                  "[Payout] Failed to retrieve PaymentIntent charge:",
                  e
                );
              }
            }

            const amount = Number(booking.babysitterPayout);
            const processAfter = new Date(Date.now() + 60 * 60 * 1000)
              .toISOString()
              .slice(0, 19)
              .replace("T", " ");

            await createPayoutQueueEntry({
              bookingId: booking.id,
              babysitterId: booking.babysitterId,
              amountKes: String(amount),
              currency: booking.currency || "USD",
              payoutMethod: "stripe",
              stripeConnectAccountId: profile.stripeConnectAccountId,
              stripeChargeId: chargeId,
              fxRateUsed: "1",
              status: "pending",
              processAfter,
            });

            await updateBookingPayoutStatus(booking.id, "queued");

            try {
              const { emitPayoutStatus } = await import("../_core/socket");
              emitPayoutStatus(
                booking.id,
                booking.parentId,
                booking.babysitterId,
                "queued",
                "Payout queued — processing in ~1 hour"
              );
            } catch (e) {
              /* socket not available */
            }

            await createNotification({
              userId: booking.babysitterId,
              type: "payout_processed",
              title: "Payment Queued",
              message: `Your payout of $${amount.toFixed(2)} has been queued. Funds will be sent to your connected account after the 1-hour review window.`,
              relatedId: booking.id,
            });
          } else {
            await createNotification({
              userId: booking.babysitterId,
              type: "payout_processed",
              title: "Session Completed",
              message:
                "Your session is complete. Payment will be processed according to your payout settings.",
              relatedId: booking.id,
            });
          }
        } catch (queueError) {
          console.error(
            "[Payout] Failed to create payout queue entry:",
            queueError
          );
          // Non-blocking: booking is still completed, fallback processor will catch it
          await createNotification({
            userId: booking.babysitterId,
            type: "payout_processed",
            title: "Session Completed",
            message:
              "Your session has been marked as complete. Your payment will be transferred within approximately 3 hours.",
            relatedId: booking.id,
          });
        }

        // Send review prompt emails
        const parent = await getUserById(booking.parentId);
        const babysitter = await getUserById(booking.babysitterId);
        if (parent?.email && babysitter?.name) {
          sendReviewPromptEmail({
            email: parent.email,
            name: parent.name ?? "Parent",
            otherPersonName: babysitter.name,
            bookingId: booking.id,
          }).catch(error =>
            handleEmailError(error, "review_prompt", parent.email, booking.id)
          );
        }

        return { success: true };
      }),

    dispute: protectedProcedure
      .input(z.object({ id: z.number(), reason: z.string() }))
      .mutation(async ({ ctx, input }) => {
        const booking = await getBookingById(input.id);
        if (!booking) throw new TRPCError({ code: "NOT_FOUND" });
        if (booking.parentId !== ctx.user.id)
          throw new TRPCError({ code: "FORBIDDEN" });
        if (booking.status !== "confirmed") {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Only confirmed bookings can be disputed",
          });
        }

        await updateBooking(input.id, {
          status: "disputed",
          cancellationReason: input.reason, // Use this field for dispute reason
        });

        // Notify babysitter
        await createNotification({
          userId: booking.babysitterId,
          type: "system_alert",
          title: "Booking Disputed",
          message: `Your booking for ${booking.sessionDate} has been disputed. Our team will review it shortly.`,
          relatedId: input.id,
        });

        // Notify admins (via email if possible)
        const { sendAdminAlertEmail } = await import("../_core/email");
        sendAdminAlertEmail(
          "New Booking Dispute",
          `Booking #${booking.id} has been disputed by parent #${ctx.user.id}. Reason: ${input.reason}`
        ).catch(error =>
          handleEmailError(
            error,
            "booking_dispute",
            ENV.adminEmail,
            booking.id
          )
        );

        return { success: true };
      }),

    estimateCost: publicProcedure
      .input(
        z.object({
          babysitterId: z.number(),
          bookingType: z.enum(["hourly", "daily", "monthly"]).default("hourly"),
          startDate: z.string(),
          endDate: z.string().optional(),
          startTime: z.string().optional(),
          endTime: z.string().optional(),
          numberOfDays: z.number().optional(),
        })
      )
      .query(async ({ input }) => {
        const profile = await getBabysitterProfile(input.babysitterId);
        if (!profile) throw new TRPCError({ code: "NOT_FOUND" });
        const currency = profile.currency || "USD";

        let hours = 0;
        if (input.bookingType === "hourly") {
          if (!input.startTime || !input.endTime) {
            throw new TRPCError({
              code: "BAD_REQUEST",
              message: "Start/end time required for hourly",
            });
          }
          hours = calcHours(input.startTime, input.endTime);
          if (hours <= 0)
            throw new TRPCError({
              code: "BAD_REQUEST",
              message: "Invalid time range",
            });
        }

        const sessionDateTime = new Date(
          `${input.startDate}T${input.startTime || "00:00"}:00`
        );
        const isEmergency =
          sessionDateTime.getTime() - Date.now() <= 24 * 60 * 60 * 1000 &&
          sessionDateTime > new Date();

        const amounts = calcBookingAmounts(
          input.bookingType,
          profile,
          {
            hours,
            numberOfDays: input.numberOfDays,
          },
          currency,
          isEmergency
        );

        return {
          bookingType: input.bookingType,
          hours,
          hourlyRate: Number(profile.hourlyRate ?? 0),
          dailyRate: Number(profile.dailyRate ?? 0),
          monthlyRate: Number(profile.monthlyRate ?? 0),
          isEmergency,
          ...amounts,
        };
      }),

    // ── Babysitter En Route ──────────────────────────────────────────────────
    markEnRoute: protectedProcedure
      .input(
        z.object({
          bookingId: z.number(),
          latitude: z.number().optional(),
          longitude: z.number().optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const booking = await getBookingById(input.bookingId);
        if (!booking) throw new TRPCError({ code: "NOT_FOUND" });
        if (booking.babysitterId !== ctx.user.id)
          throw new TRPCError({ code: "FORBIDDEN" });
        if (booking.status !== "confirmed")
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Booking is not confirmed",
          });
        if (booking.enRouteAt)
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Already marked as en route",
          });

        const now = new Date().toISOString().slice(0, 19).replace("T", " ");

        // Calculate estimated travel time using Google Maps Directions API
        let estimatedMinutes: number | undefined;
        try {
          const profile = await getBabysitterProfile(booking.babysitterId);
          const parent = await getUserById(booking.parentId);
          const originLat =
            input.latitude ??
            (profile?.locationLat ? Number(profile.locationLat) : undefined);
          const originLng =
            input.longitude ??
            (profile?.locationLng ? Number(profile.locationLng) : undefined);
          const destLat = parent?.locationLat
            ? Number(parent.locationLat)
            : undefined;
          const destLng = parent?.locationLng
            ? Number(parent.locationLng)
            : undefined;
          if (originLat && originLng && destLat && destLng) {
            const { makeRequest } = await import("../_core/map");
            const result = await makeRequest<{
              routes: { legs: { duration: { value: number } }[] }[];
            }>("directions/json", {
              origin: `${originLat},${originLng}`,
              destination: `${destLat},${destLng}`,
              mode: "driving",
            });
            estimatedMinutes = Math.ceil(
              (result.routes?.[0]?.legs?.[0]?.duration?.value ?? 0) / 60
            );
          }
        } catch (e) {
          console.error("[EnRoute] Failed to calculate ETA:", e);
        }

        await updateBooking(input.bookingId, {
          enRouteAt: now,
          ...(estimatedMinutes !== undefined ? { estimatedMinutes } : {}),
        });

        // Notify parent via socket
        try {
          const { emitSitterEnRoute } = await import("../_core/socket");
          emitSitterEnRoute(
            input.bookingId,
            booking.parentId,
            booking.babysitterId,
            { enRouteAt: now, estimatedMinutes }
          );
        } catch (e) {
          console.error("[Socket] Failed to emit sitter:enRoute:", e);
        }

        // Create notification
        const babysitter = await getUserById(booking.babysitterId);
        const babysitterName = babysitter?.name || "Your babysitter";
        const etaText = estimatedMinutes
          ? ` (approx. ${estimatedMinutes} min away)`
          : "";
        await createNotification({
          userId: booking.parentId,
          type: "sitter_en_route",
          title: "Babysitter En Route!",
          message: `${babysitterName} is on their way${etaText}.`,
          relatedId: input.bookingId,
        });

        // Send SMS with directions link
        const profile = await getBabysitterProfile(booking.babysitterId);
        const parent = await getUserById(booking.parentId);
        const mapLink = `https://www.google.com/maps/dir/?api=1&origin=${Number(profile.locationLat)},${Number(profile.locationLng)}&destination=${Number(parent.locationLat)},${Number(parent.locationLng)}&travelmode=driving`;
        await sendSmsSafe(
          parent?.phone,
          `BabySitter Connect: ${babysitterName} is on their way${etaText}! Track them here: ${mapLink}`,
          "en-route SMS"
        );

        return { success: true, enRouteAt: now, estimatedMinutes };
      }),

    // ── Babysitter Arrived ───────────────────────────────────────────────────
    markArrived: protectedProcedure
      .input(z.object({ bookingId: z.number() }))
      .mutation(async ({ ctx, input }) => {
        const booking = await getBookingById(input.bookingId);
        if (!booking) throw new TRPCError({ code: "NOT_FOUND" });
        if (booking.babysitterId !== ctx.user.id)
          throw new TRPCError({ code: "FORBIDDEN" });
        if (!booking.enRouteAt)
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Not marked as en route yet",
          });
        if (booking.arrivedAt)
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Already marked as arrived",
          });
        if (booking.sessionStatus !== "scheduled")
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Session already started or completed",
          });

        const now = new Date().toISOString().slice(0, 19).replace("T", " ");
        await updateBooking(input.bookingId, { arrivedAt: now });

        // Notify via socket
        try {
          const { emitSitterArrived } = await import("../_core/socket");
          emitSitterArrived(
            input.bookingId,
            booking.parentId,
            booking.babysitterId,
            { arrivedAt: now }
          );
        } catch (e) {
          console.error("[Socket] Failed to emit sitter:arrived:", e);
        }

        // Notify parent
        const babysitter = await getUserById(booking.babysitterId);
        const babysitterName = babysitter?.name || "The babysitter";
        await createNotification({
          userId: booking.parentId,
          type: "sitter_en_route",
          title: "Babysitter Has Arrived!",
          message: `${babysitterName} has arrived at your location.`,
          relatedId: input.bookingId,
        });

        // SMS the parent
        const parent = await getUserById(booking.parentId);
        await sendSmsSafe(
          parent?.phone,
          `BabySitter Connect: ${babysitterName} has arrived at your location! They will start the session once you provide the PIN.`,
          "arrived SMS"
        );

        return { success: true, arrivedAt: now };
      }),

    // ── Session Check-In/Out ─────────────────────────────────────────────────
    startSession: protectedProcedure
      .input(
        z.object({
          bookingId: z.number(),
          pin: z.string(),
          latitude: z.number().optional(),
          longitude: z.number().optional(),
          gpsAvailable: z.boolean().default(true),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const booking = await getBookingById(input.bookingId);
        if (!booking) throw new TRPCError({ code: "NOT_FOUND" });
        if (booking.babysitterId !== ctx.user.id)
          throw new TRPCError({ code: "FORBIDDEN" });
        if (booking.status !== "confirmed")
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Booking is not confirmed",
          });
        if (!booking.enRouteAt)
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Must mark en route before starting the session",
          });
        if (booking.sessionStatus !== "scheduled")
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Session already started or completed",
          });
        if (booking.lockedUntil && new Date(booking.lockedUntil) > new Date()) {
          const waitSeconds = Math.ceil(
            (new Date(booking.lockedUntil).getTime() - Date.now()) / 1000
          );
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: `PIN locked. Try again in ${waitSeconds} seconds.`,
          });
        }
        if (!booking.pinCode)
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "No PIN set for this session",
          });
        const valid = await bcrypt.compare(input.pin, booking.pinCode);
        if (!valid) {
          const attempts = (booking.failedPinAttempts ?? 0) + 1;
          if (attempts >= 3) {
            const lockedUntil = new Date(Date.now() + 15 * 60 * 1000);
            await updateBooking(input.bookingId, {
              failedPinAttempts: attempts,
              lockedUntil: lockedUntil
                .toISOString()
                .slice(0, 19)
                .replace("T", " "),
            });
            throw new TRPCError({
              code: "BAD_REQUEST",
              message:
                "PIN locked. Too many failed attempts. Try again in 15 minutes.",
            });
          }
          await updateBooking(input.bookingId, { failedPinAttempts: attempts });
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: `Incorrect PIN. ${3 - attempts} attempts remaining.`,
          });
        }
        await updateBooking(input.bookingId, {
          failedPinAttempts: 0,
          lockedUntil: null as any,
        });
        const parent = await getUserById(booking.parentId);
        let locationConfirmed = false;
        let locationNote: string | undefined;
        if (
          input.latitude &&
          input.longitude &&
          parent?.locationLat &&
          parent?.locationLng
        ) {
          const parentLat = Number(parent.locationLat);
          const parentLng = Number(parent.locationLng);
          const R = 6371000;
          const dLat = ((input.latitude - parentLat) * Math.PI) / 180;
          const dLng = ((input.longitude - parentLng) * Math.PI) / 180;
          const a =
            Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos((parentLat * Math.PI) / 180) *
              Math.cos((input.latitude * Math.PI) / 180) *
              Math.sin(dLng / 2) *
              Math.sin(dLng / 2);
          const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
          const distance = R * c;
          locationConfirmed = distance <= 500;
          if (!locationConfirmed)
            locationNote = `Location Mismatch: ${Math.round(distance)}m from registered address`;
        }
        const now = new Date().toISOString().slice(0, 19).replace("T", " ");
        await updateBooking(input.bookingId, {
          sessionStatus: "active",
          checkedInAt: now,
          startLatitude: input.latitude ? String(input.latitude) : undefined,
          startLongitude: input.longitude ? String(input.longitude) : undefined,
          locationConfirmed: locationConfirmed ? true : false,
        });
        await createSessionEvent({
          bookingId: input.bookingId,
          babysitterId: booking.babysitterId,
          parentId: booking.parentId,
          eventType: "session_start",
          timestamp: now,
          latitude: input.latitude ? String(input.latitude) : undefined,
          longitude: input.longitude ? String(input.longitude) : undefined,
          gpsAvailable: input.gpsAvailable ? true : false,
          notes: locationNote,
        });
        const babysitter = await getUserById(booking.babysitterId);
        const babysitterName = babysitter?.name || "The babysitter";
        const locationStatus = locationConfirmed ? "Confirmed" : "Mismatch";
        await createNotification({
          userId: booking.parentId,
          type: "session_start",
          title: "Session Started",
          message: `${babysitterName} has arrived and started the session at ${now.slice(11, 16)} — Location: ${locationStatus}`,
          relatedId: input.bookingId,
        });

        // SMS both parties that the session started
        await sendSmsToBoth(
          parent?.phone,
          babysitter?.phone,
          `BabySitter Connect: ${babysitterName} has arrived and started the session at ${now.slice(11, 16)}. Location: ${locationStatus}.`,
          `BabySitter Connect: Session started at ${now.slice(11, 16)}. Location: ${locationStatus}.`,
          "session started"
        );

        try {
          const { emitSessionStarted } = await import("../_core/socket");
          emitSessionStarted(
            input.bookingId,
            booking.parentId,
            booking.babysitterId,
            {
              checkedInAt: now,
              startLatitude: input.latitude,
              startLongitude: input.longitude,
              locationConfirmed,
            }
          );
        } catch (e) {
          console.error("[Socket] Failed to emit session:started:", e);
        }
        return { success: true, locationConfirmed, locationNote };
      }),

    endSession: protectedProcedure
      .input(
        z.object({
          bookingId: z.number(),
          pin: z.string(),
          latitude: z.number().optional(),
          longitude: z.number().optional(),
          gpsAvailable: z.boolean().default(true),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const booking = await getBookingById(input.bookingId);
        if (!booking) throw new TRPCError({ code: "NOT_FOUND" });
        if (booking.babysitterId !== ctx.user.id)
          throw new TRPCError({ code: "FORBIDDEN" });
        if (booking.sessionStatus !== "active")
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Session is not active",
          });
        if (booking.lockedUntil && new Date(booking.lockedUntil) > new Date()) {
          const waitSeconds = Math.ceil(
            (new Date(booking.lockedUntil).getTime() - Date.now()) / 1000
          );
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: `PIN locked. Try again in ${waitSeconds} seconds.`,
          });
        }
        if (!booking.pinCode)
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "No PIN set for this session",
          });
        const valid = await bcrypt.compare(input.pin, booking.pinCode);
        if (!valid) {
          const attempts = (booking.failedPinAttempts ?? 0) + 1;
          if (attempts >= 3) {
            const lockedUntil = new Date(Date.now() + 15 * 60 * 1000);
            await updateBooking(input.bookingId, {
              failedPinAttempts: attempts,
              lockedUntil: lockedUntil
                .toISOString()
                .slice(0, 19)
                .replace("T", " "),
            });
            throw new TRPCError({
              code: "BAD_REQUEST",
              message:
                "PIN locked. Too many failed attempts. Try again in 15 minutes.",
            });
          }
          await updateBooking(input.bookingId, { failedPinAttempts: attempts });
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: `Incorrect PIN. ${3 - attempts} attempts remaining.`,
          });
        }
        await updateBooking(input.bookingId, {
          failedPinAttempts: 0,
          lockedUntil: null as any,
        });
        const checkedInAt = booking.checkedInAt
          ? new Date(booking.checkedInAt + "Z")
          : null;
        const now = new Date();
        const durationMinutes = checkedInAt
          ? Math.round((now.getTime() - checkedInAt.getTime()) / 60000)
          : 0;
        const parent = await getUserById(booking.parentId);
        let locationConfirmed = false;
        let locationNote: string | undefined;
        if (
          input.latitude &&
          input.longitude &&
          parent?.locationLat &&
          parent?.locationLng
        ) {
          const parentLat = Number(parent.locationLat);
          const parentLng = Number(parent.locationLng);
          const R = 6371000;
          const dLat = ((input.latitude - parentLat) * Math.PI) / 180;
          const dLng = ((input.longitude - parentLng) * Math.PI) / 180;
          const a =
            Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos((parentLat * Math.PI) / 180) *
              Math.cos((input.latitude * Math.PI) / 180) *
              Math.sin(dLng / 2) *
              Math.sin(dLng / 2);
          const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
          const distance = R * c;
          locationConfirmed = distance <= 500;
          if (!locationConfirmed)
            locationNote = `Location Mismatch: ${Math.round(distance)}m from registered address`;
        }
        const nowStr = now.toISOString().slice(0, 19).replace("T", " ");
        await updateBooking(input.bookingId, {
          sessionStatus: "completed",
          checkedOutAt: nowStr,
          endLatitude: input.latitude ? String(input.latitude) : undefined,
          endLongitude: input.longitude ? String(input.longitude) : undefined,
          durationMinutes,
          locationConfirmed: locationConfirmed ? true : false,
        });
        await createSessionEvent({
          bookingId: input.bookingId,
          babysitterId: booking.babysitterId,
          parentId: booking.parentId,
          eventType: "session_end",
          timestamp: nowStr,
          latitude: input.latitude ? String(input.latitude) : undefined,
          longitude: input.longitude ? String(input.longitude) : undefined,
          gpsAvailable: input.gpsAvailable ? true : false,
          notes: locationNote,
        });
        const babysitter = await getUserById(booking.babysitterId);
        const babysitterName = babysitter?.name || "The babysitter";
        const hours = Math.floor(durationMinutes / 60);
        const mins = durationMinutes % 60;
        const durationStr = hours > 0 ? `${hours}h ${mins}m` : `${mins}m`;
        const locationStatus = locationConfirmed ? "Confirmed" : "Mismatch";
        await createNotifications([
          {
            userId: booking.parentId,
            type: "session_end",
            title: "Session Ended",
            message: `${babysitterName} has ended the session at ${nowStr.slice(11, 16)}. Duration: ${durationStr}. Location: ${locationStatus}.`,
            relatedId: input.bookingId,
          },
          {
            userId: booking.parentId,
            type: "session_summary",
            title: "Session Summary",
            message: `Session completed. Start: ${booking.checkedInAt?.slice(11, 16) ?? "--:--"}. End: ${nowStr.slice(11, 16)}. Duration: ${durationStr}. Location: ${locationStatus}.`,
            relatedId: input.bookingId,
          },
          {
            userId: booking.babysitterId,
            type: "session_summary",
            title: "Session Summary",
            message: `Session completed. Start: ${booking.checkedInAt?.slice(11, 16) ?? "--:--"}. End: ${nowStr.slice(11, 16)}. Duration: ${durationStr}. Location: ${locationStatus}.`,
            relatedId: input.bookingId,
          },
        ]);

        // SMS both parties that the session ended
        await sendSmsToBoth(
          parent?.phone,
          babysitter?.phone,
          `BabySitter Connect: ${babysitterName} has ended the session at ${nowStr.slice(11, 16)}. Duration: ${durationStr}.`,
          `BabySitter Connect: Session ended at ${nowStr.slice(11, 16)}. Duration: ${durationStr}.`,
          "session ended"
        );

        try {
          const { emitSessionEnded } = await import("../_core/socket");
          emitSessionEnded(
            input.bookingId,
            booking.parentId,
            booking.babysitterId,
            { checkedOutAt: nowStr, durationMinutes, locationConfirmed }
          );
        } catch (e) {
          console.error("[Socket] Failed to emit session:ended:", e);
        }
        return {
          success: true,
          durationMinutes,
          locationConfirmed,
          locationNote,
        };
      }),

    triggerEmergency: protectedProcedure
      .input(
        z.object({
          bookingId: z.number(),
          latitude: z.number().optional(),
          longitude: z.number().optional(),
          gpsAvailable: z.boolean().default(true),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const booking = await getBookingById(input.bookingId);
        if (!booking) throw new TRPCError({ code: "NOT_FOUND" });
        if (booking.babysitterId !== ctx.user.id)
          throw new TRPCError({ code: "FORBIDDEN" });
        if (booking.sessionStatus !== "active")
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "No active session",
          });
        const now = new Date().toISOString().slice(0, 19).replace("T", " ");
        await createSessionEvent({
          bookingId: input.bookingId,
          babysitterId: booking.babysitterId,
          parentId: booking.parentId,
          eventType: "emergency_alert",
          timestamp: now,
          latitude: input.latitude ? String(input.latitude) : undefined,
          longitude: input.longitude ? String(input.longitude) : undefined,
          gpsAvailable: input.gpsAvailable ? true : false,
          notes: "Emergency alert triggered by babysitter",
        });
        const parent = await getUserById(booking.parentId);
        const babysitter = await getUserById(booking.babysitterId);
        const babysitterName = babysitter?.name || "The babysitter";
        await createNotification({
          userId: booking.parentId,
          type: "emergency_alert",
          title: "Emergency Alert",
          message: `${babysitterName} has triggered an alert during your session at ${now.slice(11, 16)}. Please check in immediately.`,
          relatedId: input.bookingId,
        });

        // SMS both parties about the emergency alert
        await sendSmsToBoth(
          parent?.phone,
          babysitter?.phone,
          `URGENT - BabySitter Connect: ${babysitterName} has triggered an emergency alert during your session at ${now.slice(11, 16)}. Please check in immediately.`,
          `BabySitter Connect: Emergency alert sent to parent at ${now.slice(11, 16)}. Help is on the way.`,
          "emergency alert"
        );

        try {
          const { emitEmergencyAlert } = await import("../_core/socket");
          emitEmergencyAlert(input.bookingId, booking.parentId, {
            timestamp: now,
            babysitterName,
          });
        } catch (e) {
          console.error("[Socket] Failed to emit emergency:alert:", e);
        }
        return { success: true };
      }),

    getSessionEvents: protectedProcedure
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
        return getSessionEvents(input.bookingId);
      }),

    // ── GPS Trail ────────────────────────────────────────────────────────────────

    recordLocation: protectedProcedure
      .input(
        z.object({
          bookingId: z.number(),
          points: z.array(
            z.object({
              latitude: z.number(),
              longitude: z.number(),
              heading: z.number().optional(),
              accuracy: z.number().optional(),
            })
          ),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const booking = await getBookingById(input.bookingId);
        if (!booking) throw new TRPCError({ code: "NOT_FOUND" });
        if (booking.babysitterId !== ctx.user.id)
          throw new TRPCError({ code: "FORBIDDEN" });
        if (
          booking.status !== "confirmed" ||
          booking.sessionStatus !== "active"
        ) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Session is not active",
          });
        }
        const rows = input.points.map(p => ({
          bookingId: input.bookingId,
          babysitterId: ctx.user.id,
          latitude: String(p.latitude),
          longitude: String(p.longitude),
          heading: p.heading != null ? String(p.heading) : undefined,
          accuracy: p.accuracy != null ? String(p.accuracy) : undefined,
        }));
        await insertGpsPoints(rows);
        return { inserted: rows.length };
      }),

    getGpsTrail: protectedProcedure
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
        return getGpsTrail(input.bookingId);
      }),

    getActiveSession: protectedProcedure.query(async ({ ctx }) => {
      if (ctx.user.appRole === "babysitter")
        return getActiveSessionForBabysitter(ctx.user.id);
      if (ctx.user.appRole === "parent")
        return getActiveSessionForParent(ctx.user.id);
      return undefined;
    }),

    getSessionsAwaitingCheckIn: protectedProcedure.query(async ({ ctx }) => {
      if (ctx.user.appRole !== "babysitter") return [];
      return getSessionsAwaitingCheckIn(ctx.user.id);
    }),

    getCompletedSessions: protectedProcedure.query(async ({ ctx }) => {
      const role = ctx.user.appRole === "parent" ? "parent" : "babysitter";
      return getCompletedSessionsForUser(ctx.user.id, role);
    }),

    agreeCancellationPolicy: protectedProcedure
      .input(z.object({ bookingId: z.number() }))
      .mutation(async ({ ctx, input }) => {
        const booking = await getBookingById(input.bookingId);
        if (!booking) throw new TRPCError({ code: "NOT_FOUND" });
        if (booking.parentId !== ctx.user.id)
          throw new TRPCError({ code: "FORBIDDEN" });
        await updateBooking(input.bookingId, {
          agreedToCancellationPolicy: new Date()
            .toISOString()
            .slice(0, 19)
            .replace("T", " "),
        });
        return { success: true };
      }),

});

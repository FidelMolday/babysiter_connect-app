import { TRPCError } from "@trpc/server";
import { z } from "zod";
import fs from "fs";
import { adminProcedure, router } from "../_core/trpc";
import { storageGetSignedUrl } from "../storage";
import {
  sendEmailVerificationEmail,
  sendTicketResolvedEmail,
  sendVerificationApprovedEmail,
  sendVerificationRejectedEmail,
  sendProfileCompletionReminderEmail,
  sendOnboardingReminderEmail,
} from "../_core/email";
import { and, count, eq, isNull, lt, or, sql } from "drizzle-orm";
import {
  babysitterProfiles,
  bookings,
  supportTickets,
  ticketMessages,
  users,
} from "../../drizzle/schema";
import { getDb } from "../db";
import { ENV } from "../_core/env";
import {
  getAnalytics,
  getAllUsers,
  getUserById,
  getPendingVerifications,
  getCertifications,
  getBabysitterProfile,
  getAllBookings,
  getBookingById,
  getSessionEvents,
  getAllSessionEvents,
  updateUser,
  updateBooking,
  createNotification,
  createNotifications,
  getSupportTickets,
  updateSupportTicket,
  upsertBabysitterProfile,
  getAllPayoutQueue,
  getPayoutQueueById,
  getUsersByIds,
  getProfileCompleteness,
  getNotificationByType,
} from "../db";
import { KES_RATE, generateSecureToken } from "./_shared";

export const adminRouter = router({
    stats: adminProcedure.query(async () => {
      const analytics = await getAnalytics();
      return analytics;
    }),

    analytics: adminProcedure.query(async () => {
      return getAnalytics();
    }),

    listUsers: adminProcedure
      .input(
        z.object({
          search: z.string().optional(),
          role: z.string().optional(),
          limit: z.number().default(50),
          offset: z.number().default(0),
        })
      )
      .query(async ({ input }) => {
        return getAllUsers(input.limit, input.offset, input.search, input.role);
      }),

    getUserDetails: adminProcedure
      .input(z.object({ userId: z.number() }))
      .query(async ({ input }) => {
        const user = await getUserById(input.userId);
        if (!user)
          throw new TRPCError({ code: "NOT_FOUND", message: "User not found" });

        // Get babysitter profile if exists
        const babysitterProfile = await getBabysitterProfile(input.userId);

        // Get certifications if babysitter
        let certifications = [];
        if (babysitterProfile) {
          certifications = await getCertifications(input.userId);
        }

        // Get booking stats
        const db = await getDb();
        const bookingStats = db
          ? await db
              .select({
                total: sql<number>`COUNT(*)`,
                completed: sql<number>`SUM(CASE WHEN ${bookings.status} = 'completed' THEN 1 ELSE 0 END)`,
                pending: sql<number>`SUM(CASE WHEN ${bookings.status} = 'pending' THEN 1 ELSE 0 END)`,
              })
              .from(bookings)
              .where(
                or(
                  eq(bookings.parentId, input.userId),
                  eq(bookings.babysitterId, input.userId)
                )
              )
          : { total: 0, completed: 0, pending: 0 };

        return {
          user,
          babysitterProfile,
          certifications,
          bookingStats: {
            total: Number((bookingStats as any)[0]?.total ?? 0),
            completed: Number((bookingStats as any)[0]?.completed ?? 0),
            pending: Number((bookingStats as any)[0]?.pending ?? 0),
          },
        };
      }),

    suspendUser: adminProcedure
      .input(z.object({ userId: z.number() }))
      .mutation(async ({ input }) => {
        await updateUser(input.userId, { isSuspended: true });
        return { success: true };
      }),

    unsuspendUser: adminProcedure
      .input(z.object({ userId: z.number() }))
      .mutation(async ({ input }) => {
        await updateUser(input.userId, { isSuspended: false });
        return { success: true };
      }),

    listVerifications: adminProcedure
      .input(z.object({ status: z.string().optional() }).optional())
      .query(async ({ input }) => {
        const verifications = await getPendingVerifications(input?.status);
        const enriched = await Promise.all(
          verifications.map(async (v: any) => {
            const certifications = await getCertifications(v.user.id);
            const [
              profilePhotoUrl,
              idDocumentUrl,
              selfieWithIdUrl,
              proofOfAddressUrl,
            ] = await Promise.all([
              v.user.profilePhotoKey
                ? storageGetSignedUrl(v.user.profilePhotoKey)
                : Promise.resolve(v.user.profilePhotoUrl),
              v.profile.idDocumentKey
                ? storageGetSignedUrl(v.profile.idDocumentKey)
                : Promise.resolve(v.profile.idDocumentUrl),
              v.profile.selfieWithIdKey
                ? storageGetSignedUrl(v.profile.selfieWithIdKey)
                : Promise.resolve(v.profile.selfieWithIdUrl),
              v.profile.proofOfAddressKey
                ? storageGetSignedUrl(v.profile.proofOfAddressKey)
                : Promise.resolve(v.profile.proofOfAddressUrl),
            ]);
            return {
              id: v.profile.userId,
              status: v.profile.verificationStatus,
              user: { ...v.user, profilePhotoUrl },
              certifications,
              profile: {
                idDocumentUrl,
                selfieWithIdUrl,
                proofOfAddressUrl,
                verificationStatus: v.profile.verificationStatus,
                verificationSubmittedAt: v.profile.verificationSubmittedAt,
                adminNote: v.profile.adminNote,
              },
            };
          })
        );
        return enriched;
      }),

    listDisputes: adminProcedure.query(async () => {
      const db = await getDb();
      if (!db) return [];
      const disputed = await db
        .select()
        .from(bookings)
        .where(eq(bookings.status, "disputed"));
      return await Promise.all(
        disputed.map(async (b: any) => {
          const parent = await getUserById(b.parentId);
          const babysitter = await getUserById(b.babysitterId);
          return { ...b, parent, babysitter };
        })
      );
    }),

    resolveDispute: adminProcedure
      .input(
        z.object({
          bookingId: z.number(),
          resolution: z.enum(["refund", "release_payout"]),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const booking = await getBookingById(input.bookingId);
        if (!booking) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Booking not found",
          });
        }
        if (booking.status !== "disputed") {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Only disputed bookings can be resolved",
          });
        }
        if (booking.resolvedAt) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Dispute already resolved",
          });
        }

        const now = new Date().toISOString().slice(0, 19).replace("T", " ");

        if (input.resolution === "refund") {
          if (booking.stripePaymentIntentId) {
            try {
              const {
                getPaymentIntent,
                refundPaymentIntent,
                cancelPaymentIntent,
              } = await import("../_core/stripe");
              const intent = await getPaymentIntent(
                booking.stripePaymentIntentId
              );
              if (intent.status === "requires_capture") {
                await cancelPaymentIntent(booking.stripePaymentIntentId);
                await updateBooking(input.bookingId, {
                  status: "cancelled",
                  cancelledBy: "admin",
                  cancellationReason:
                    "Dispute resolved — authorization released (payment was never captured)",
                  resolvedById: ctx.user.id,
                  resolvedAt: now,
                  resolution: "refunded",
                });
                await createNotification({
                  userId: booking.parentId,
                  type: "dispute_resolved",
                  title: "Dispute Resolved — No Charge",
                  message:
                    "Your dispute has been reviewed. Since the booking payment was never captured, the authorization hold has been released. No charge was applied to your card.",
                  relatedId: input.bookingId,
                });
                await createNotification({
                  userId: booking.babysitterId,
                  type: "dispute_resolved",
                  title: "Dispute Resolved — Booking Cancelled",
                  message:
                    "The dispute was resolved in the parent's favor. Since the payment was never captured, no payout will be issued.",
                  relatedId: input.bookingId,
                });
              } else if (intent.status === "succeeded") {
                await refundPaymentIntent(booking.stripePaymentIntentId);
                await updateBooking(input.bookingId, {
                  status: "refunded",
                  resolvedById: ctx.user.id,
                  resolvedAt: now,
                  resolution: "refunded",
                });
                await createNotification({
                  userId: booking.parentId,
                  type: "dispute_resolved",
                  title: "Dispute Resolved — Refund Issued",
                  message:
                    "Your dispute has been reviewed and a full refund has been issued.",
                  relatedId: input.bookingId,
                });
                await createNotification({
                  userId: booking.babysitterId,
                  type: "dispute_resolved",
                  title: "Dispute Resolved — Booking Refunded",
                  message:
                    "The dispute was resolved and the booking has been refunded to the parent. No payout will be issued.",
                  relatedId: input.bookingId,
                });
              }
            } catch (error) {
              console.error(
                "[Stripe] Failed to refund on dispute resolution:",
                error
              );
              throw new TRPCError({
                code: "INTERNAL_SERVER_ERROR",
                message: "Failed to process refund. Check Stripe dashboard.",
              });
            }
          } else {
            await updateBooking(input.bookingId, {
              status: "refunded",
              resolvedById: ctx.user.id,
              resolvedAt: now,
              resolution: "refunded",
            });
            await createNotification({
              userId: booking.parentId,
              type: "dispute_resolved",
              title: "Dispute Resolved — Refund Issued",
              message:
                "Your dispute has been reviewed and a full refund has been issued.",
              relatedId: input.bookingId,
            });
            await createNotification({
              userId: booking.babysitterId,
              type: "dispute_resolved",
              title: "Dispute Resolved — Booking Refunded",
              message:
                "The dispute was resolved and the booking has been refunded to the parent. No payout will be issued.",
              relatedId: input.bookingId,
            });
          }
        } else {
          const profile = await getBabysitterProfile(booking.babysitterId);
          const payoutAmount = Number(booking.babysitterPayout ?? 0);
          const payoutCurrency =
            booking.currency || (profile?.country === "Kenya" ? "KES" : "USD");
          const payoutMethod = profile?.payoutMethod ?? "stripe_connect";
          const payoutLabel =
            payoutMethod === "bank_transfer"
              ? "bank account"
              : payoutMethod === "mpesa"
                ? "M-Pesa"
                : "Stripe";

          let transferSucceeded = false;
          let transferNote = "";

          if (
            payoutMethod === "stripe_connect" &&
            profile?.stripeConnectAccountId &&
            booking.stripePaymentIntentId
          ) {
            try {
              const { getPaymentIntent, createTransfer, capturePaymentIntent } =
                await import("../_core/stripe");
              let intent = await getPaymentIntent(
                booking.stripePaymentIntentId
              );
              if (intent.status === "requires_capture") {
                intent = await capturePaymentIntent(
                  booking.stripePaymentIntentId
                );
              }
              const chargeId =
                typeof intent.latest_charge === "string"
                  ? intent.latest_charge
                  : (intent.latest_charge as any)?.id;
              if (chargeId && intent.status === "succeeded") {
                await createTransfer(
                  payoutAmount,
                  payoutCurrency.toLowerCase(),
                  profile.stripeConnectAccountId,
                  chargeId
                );
                transferSucceeded = true;
              }
            } catch (stripeError) {
              console.error(
                "[resolveDispute] Stripe transfer failed:",
                stripeError
              );
            }
          } else if (payoutMethod === "mpesa") {
            if (!profile?.mpesaPhone) {
              console.error(
                "[resolveDispute] Babysitter has no M-Pesa phone for dispute payout"
              );
              transferNote =
                "The babysitter does not have an M-Pesa phone number on file.";
            } else {
              try {
                const { sendB2CPayout } = await import(
                  "../_core/intasend_payouts"
                );
                const { usdToKes } = await import("../_core/forex");
                const { createPayoutQueueEntry, updatePayoutQueue } =
                  await import("../db");

                const fxResult =
                  booking.currency === "KES"
                    ? { kesAmount: Number(booking.babysitterPayout), rate: 1 }
                    : await usdToKes(Number(booking.babysitterPayout));

                const amountKes = fxResult.kesAmount;
                const fxRate = fxResult.rate;

                const queueEntry = await createPayoutQueueEntry({
                  bookingId: booking.id,
                  babysitterId: booking.babysitterId,
                  amountKes: String(amountKes),
                  mpesaPhone: profile.mpesaPhone,
                  fxRateUsed: String(fxRate),
                  status: "pending",
                });

                const queueId = queueEntry?.id;
                const reference = `BSC-PAY-${booking.babysitterId}-${booking.id}`;
                const result = await sendB2CPayout(
                  amountKes,
                  profile.mpesaPhone,
                  reference
                );

                if (queueId) {
                  await updatePayoutQueue(queueId, {
                    status: "processing",
                    providerRef: result.payoutId,
                  });
                }
                transferSucceeded = true;
              } catch (error: any) {
                console.error(
                  "[resolveDispute] Intasend B2C transfer failed:",
                  error.message
                );
                transferNote =
                  "The M-Pesa transfer could not be completed. Please retry via the payout queue.";
              }
            }
          }

          await updateBooking(input.bookingId, {
            status: "completed",
            completedAt: now,
            resolvedById: ctx.user.id,
            resolvedAt: now,
            resolution: "payout_released",
            payoutReleasedAt: transferSucceeded ? now : null,
            payoutStatus: transferSucceeded ? "completed" : "none",
          });

          await createNotification({
            userId: booking.babysitterId,
            type: "payout_processed",
            title: "Dispute Resolved — Payout Released!",
            message: transferSucceeded
              ? `The dispute was resolved in your favor. Your ${payoutCurrency} ${payoutAmount.toFixed(2)} payout has been sent to your ${payoutLabel}.`
              : `The dispute was resolved in your favor. Your ${payoutCurrency} ${payoutAmount.toFixed(2)} payout has been marked as released. ${transferNote || "Please contact support if you don't receive it within 5 business days."}`,
            relatedId: input.bookingId,
          });
          await createNotification({
            userId: booking.parentId,
            type: "dispute_resolved",
            title: "Dispute Resolved — Booking Completed",
            message:
              "Your dispute has been reviewed and the booking has been marked as complete. The payout has been released to the babysitter.",
            relatedId: input.bookingId,
          });
        }

        return { success: true, resolution: input.resolution };
      }),

    getDisputeDetail: adminProcedure
      .input(z.object({ bookingId: z.number() }))
      .query(async ({ input }) => {
        const booking = await getBookingById(input.bookingId);
        if (!booking) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Booking not found",
          });
        }
        const parent = await getUserById(booking.parentId);
        const babysitter = await getUserById(booking.babysitterId);
        const profile = await getBabysitterProfile(booking.babysitterId);
        const events = await getSessionEvents(input.bookingId);
        const paymentCaptured =
          !!booking.stripePaymentIntentId &&
          booking.status !== "pending" &&
          !!booking.completedAt;
        return {
          booking,
          parent,
          babysitter,
          profile,
          sessionEvents: events,
          paymentCaptured,
        };
      }),

    listPayoutFailures: adminProcedure.query(async () => {
      const db = await getDb();
      if (!db) return [];
      const pending = await db
        .select()
        .from(bookings)
        .where(
          and(
            eq(bookings.status, "completed"),
            isNull(bookings.payoutReleasedAt)
          )
        );
      // Enrich with babysitter profile info (name, country, payout method)
      const enriched = await Promise.all(
        pending.map(async (b: any) => {
          const profile = await getBabysitterProfile(b.babysitterId);
          const user = await getUserById(b.babysitterId);
          let payoutDetails: any = null;
          if (profile?.payoutDetails) {
            try {
              payoutDetails = JSON.parse(profile.payoutDetails);
            } catch (e) {
              console.error(
                "Failed to parse payoutDetails for user",
                b.babysitterId,
                e
              );
            }
          }
          return {
            ...b,
            babysitter: { name: user?.name ?? "Unknown" },
            payoutMethod: profile?.payoutMethod ?? "stripe_connect",
            payoutDetails,
            country: profile?.country ?? "US",
            kesRate: KES_RATE,
          };
        })
      );
      return enriched;
    }),

    processManualPayout: adminProcedure
      .input(z.object({ bookingId: z.number() }))
      .mutation(async ({ input }) => {
        const booking = await getBookingById(input.bookingId);
        if (!booking || booking.status !== "completed") {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Booking not found or not completed",
          });
        }
        if (booking.payoutReleasedAt) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Payout already released for this booking",
          });
        }

        const profile = await getBabysitterProfile(booking.babysitterId);
        const payoutAmount = Number(booking.babysitterPayout ?? 0).toFixed(2);
        const payoutCurrency = profile?.country === "Kenya" ? "KES" : "USD";
        const payoutMethod = profile?.payoutMethod ?? "stripe_connect";
        const payoutLabel =
          payoutMethod === "bank_transfer"
            ? "bank account"
            : payoutMethod === "mpesa"
              ? "M-Pesa"
              : payoutMethod === "stripe_connect"
                ? "Stripe account"
                : "account";

        await createNotification({
          userId: booking.babysitterId,
          type: "payout_processed",
          title: "Payout Released by Admin",
          message: `An administrator has marked your ${payoutCurrency} ${payoutAmount} payout as released to your ${payoutLabel}. If you don't receive it within 2-5 business days, please contact support.`,
          relatedId: booking.id,
        });
        const now = new Date().toISOString().slice(0, 19).replace("T", " ");
        await updateBooking(input.bookingId, {
          payoutReleasedAt: now,
          payoutStatus: "completed",
        });
        return {
          success: true,
          message: `Payout marked as released for booking #${input.bookingId}. The babysitter has been notified.`,
        };
      }),

    listKenyaPayouts: adminProcedure.query(async () => {
      return await getAllPayoutQueue();
    }),

    retryPayout: adminProcedure
      .input(z.object({ payoutQueueId: z.number() }))
      .mutation(async ({ input }) => {
        const entry = await getPayoutQueueById(input.payoutQueueId);
        if (!entry) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Payout queue entry not found",
          });
        }
        if (entry.status !== "failed") {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Only failed payouts can be retried",
          });
        }
        const { updatePayoutQueue } = await import("../db");
        if (entry.payoutMethod === "stripe") {
          await updatePayoutQueue(input.payoutQueueId, {
            status: "pending",
            failureReason: null,
          });
        } else {
          const { sendB2CPayout } = await import("../_core/intasend_payouts");
          try {
            const reference = `BSC-PAY-${entry.babysitterId}-${entry.bookingId}-retry-${Date.now()}`;
            const result = await sendB2CPayout(
              Number(entry.amountKes),
              entry.mpesaPhone!,
              reference
            );
            await updatePayoutQueue(input.payoutQueueId, {
              status: "processing",
              providerRef: result.payoutId,
              failureReason: null,
            });
          } catch (error: any) {
            await updatePayoutQueue(input.payoutQueueId, {
              status: "failed",
              failureReason: error.message,
            });
            throw new TRPCError({
              code: "INTERNAL_SERVER_ERROR",
              message: "Retry failed",
            });
          }
        }
        return { success: true };
      }),

    getSystemLogs: adminProcedure.query(async () => {
      try {
        // Return the last 50 lines of the server logs
        const possiblePaths = [
          ENV.logPath,
          "/tmp/babysitter-connect-server.log",
          "/home/dave/Documents/babysitter-connect/server.log",
          "/var/log/babysitter-connect.log",
        ].filter(Boolean);

        console.log("[getSystemLogs] Checking paths:", possiblePaths);

        for (const logPath of possiblePaths) {
          if (fs.existsSync(logPath as fs.PathLike)) {
            console.log("[getSystemLogs] Found log file:", logPath);
            const logContent = fs.readFileSync(logPath as string, "utf8");
            const lines = logContent.split("\n").filter(line => line.trim());
            const result = lines.slice(-50);
            console.log("[getSystemLogs] Returning", result.length, "lines");
            // Return as an object with a 'logs' key to match what the frontend expects
            return { logs: result };
          }
        }

        console.log("[getSystemLogs] No log files found");
        return {
          logs: [
            "No log files found.",
            "Checked paths:",
            ...possiblePaths.map(p => `- ${p}`),
            "Tip: Start server with LOG_PATH=/path/to/logfile node dist/index.prod-minimal.cjs",
          ],
        };
      } catch (error) {
        console.error("[getSystemLogs] Error:", error);
        return { logs: ["Error reading log files:", String(error)] };
      }
    }),

    approveVerification: adminProcedure
      .input(z.object({ verificationId: z.number() }))
      .mutation(async ({ input }) => {
        await upsertBabysitterProfile(input.verificationId, {
          verificationStatus: "verified",
          verificationReviewedAt: new Date()
            .toISOString()
            .slice(0, 19)
            .replace("T", " "),
        });
        await createNotification({
          userId: input.verificationId,
          type: "verification_update",
          title: "Identity Verified!",
          message:
            "Your identity has been verified. You can now receive bookings.",
        });
        const user = await getUserById(input.verificationId);
        if (user?.email) {
          sendVerificationApprovedEmail(
            user.email,
            user.name ?? "Babysitter"
          ).catch(e =>
            console.error("[Email] Failed to send verification approved:", e)
          );
        }
        return { success: true };
      }),

    rejectVerification: adminProcedure
      .input(
        z.object({ verificationId: z.number(), reason: z.string().optional() })
      )
      .mutation(async ({ input }) => {
        await upsertBabysitterProfile(input.verificationId, {
          verificationStatus: "rejected",
          verificationReviewedAt: new Date()
            .toISOString()
            .slice(0, 19)
            .replace("T", " "),
          adminNote: input.reason,
        });
        await createNotification({
          userId: input.verificationId,
          type: "verification_update",
          title: "Verification Rejected",
          message: input.reason
            ? `Your verification was rejected: ${input.reason}. Please re-submit with clearer documents.`
            : "Your verification was not approved. Please re-submit with clearer documents.",
        });
        const user = await getUserById(input.verificationId);
        if (user?.email) {
          sendVerificationRejectedEmail(
            user.email,
            user.name ?? "Babysitter",
            input.reason
          ).catch(e =>
            console.error("[Email] Failed to send verification rejected:", e)
          );
        }
        return { success: true };
      }),

    listBookings: adminProcedure
      .input(
        z
          .object({
            limit: z.number().default(100),
            offset: z.number().default(0),
          })
          .optional()
      )
      .query(async ({ input }) => {
        const rows = await getAllBookings(
          input?.limit ?? 100,
          input?.offset ?? 0
        );
        const db = await getDb();
        const total = db
          ? Number(
              (await db.select({ count: count() }).from(bookings))[0]?.count ??
                0
            )
          : 0;
        const enriched = await Promise.all(
          (rows as any[]).map(async (b: any) => {
            const parent = await getUserById(b.parentId);
            const babysitter = await getUserById(b.babysitterId);
            return { ...b, parent, babysitter };
          })
        );
        return { data: enriched, total };
      }),

    listSupportTickets: adminProcedure.query(async () => {
      const tickets = await getSupportTickets();
      const db = await getDb();
      let countMap = new Map<number, number>();
      if (db) {
        const counts = await db
          .select({ ticketId: ticketMessages.ticketId, count: count() })
          .from(ticketMessages)
          .groupBy(ticketMessages.ticketId);
        countMap = new Map(counts.map((r: any) => [r.ticketId, r.count]));
      }
      const enriched = await Promise.all(
        (tickets as any[]).map(async t => {
          const user = await getUserById(t.userId);
          return { ...t, user, messageCount: countMap.get(t.id) ?? 0 };
        })
      );
      return enriched;
    }),

    respondToTicket: adminProcedure
      .input(z.object({ ticketId: z.number(), response: z.string() }))
      .mutation(async ({ input }) => {
        // Get ticket to find userId
        const db = await getDb();
        const ticket = db
          ? (
              await db
                .select()
                .from(supportTickets)
                .where(eq(supportTickets.id, input.ticketId))
                .limit(1)
            )[0]
          : null;
        await updateSupportTicket(input.ticketId, {
          adminResponse: input.response,
          status: "resolved",
        });
        // Send email notification to user
        if (ticket) {
          const user = await getUserById(ticket.userId);
          if (user?.email) {
            try {
              await sendTicketResolvedEmail(
                user.email,
                user.name ?? "User",
                ticket.subject,
                input.response
              );
            } catch (err) {
              console.error("[respondToTicket] Failed to send email:", err);
            }
          }
        }
        return { success: true };
      }),

    updateTicketStatus: adminProcedure
      .input(
        z.object({
          ticketId: z.number(),
          status: z.enum(["open", "in_progress", "resolved", "closed"]),
        })
      )
      .mutation(async ({ input }) => {
        await updateSupportTicket(input.ticketId, { status: input.status });
        return { success: true };
      }),

    updateBookingStatus: adminProcedure
      .input(
        z.object({
          bookingId: z.number(),
          status: z.enum(["cancelled", "completed"]),
        })
      )
      .mutation(async ({ input }) => {
        await updateBooking(input.bookingId, { status: input.status });
        return { success: true };
      }),

    getRecipientsCount: adminProcedure
      .input(
        z.object({
          targetRole: z.enum(["all", "parent", "babysitter", "specific"]),
          userIds: z.array(z.number()).optional(),
        })
      )
      .query(async ({ input }) => {
        let count;
        if (input.targetRole === "specific" && input.userIds?.length) {
          const users = await getUsersByIds(input.userIds);
          count = users.filter((u: any) => u.email).length;
        } else {
          const users = await getAllUsers(10000, 0);
          const targets =
            input.targetRole === "all"
              ? users
              : users.filter((u: any) => u.appRole === input.targetRole);
          count = targets.filter((u: any) => u.email).length;
        }
        return { count };
      }),

    sendAnnouncement: adminProcedure
      .input(
        z.object({
          title: z.string().min(1).max(255),
          message: z.string().min(1),
          targetRole: z.enum(["all", "parent", "babysitter", "specific"]),
          userIds: z.array(z.number()).optional(),
          sendEmail: z.boolean().default(false),
        })
      )
      .mutation(async ({ input }) => {
        let targets: any[];
        if (input.targetRole === "specific" && input.userIds?.length) {
          targets = await getUsersByIds(input.userIds);
        } else {
          const users = await getAllUsers(10000, 0);
          targets =
            input.targetRole === "all"
              ? users
              : users.filter((u: any) => u.appRole === input.targetRole);
        }

        // Create in-app notifications
        const notificationData = targets.map((u: any) => ({
          userId: u.id,
          type: "broadcast" as const,
          title: input.title,
          message: input.message,
        }));
        await createNotifications(notificationData);

        // Send emails fire-and-forget
        let emailCount = 0;
        if (input.sendEmail) {
          const { Resend } = await import("resend");
          const resend = new Resend(ENV.resendApiKey || "test-key");
          const emailTargets = targets.filter((u: any) => u.email);

          const html = `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
              <h2 style="color: #0f172a;">${input.title}</h2>
              <div style="background-color: #f8fafc; padding: 20px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #0066cc;">
                <p style="margin: 0; color: #334155; font-size: 16px; white-space: pre-wrap;">${input.message}</p>
              </div>
              <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
              <p style="font-size: 12px; color: #94a3b8;">You received this because you have an account on BabySitter Connect.</p>
            </div>
          `;

          // Send in chunks of 50 to avoid overwhelming the API
          const chunkSize = 50;
          for (let i = 0; i < emailTargets.length; i += chunkSize) {
            const chunk = emailTargets.slice(i, i + chunkSize);
            await Promise.allSettled(
              chunk.map((u: any) =>
                resend.emails
                  .send({
                    from: "noreply@babysitterconnect.tech",
                    to: u.email,
                    subject: input.title,
                    html,
                  })
                  .then(() => {
                    emailCount++;
                  })
                  .catch((err: any) => {
                    console.error(
                      `[Announcement] Failed to email user ${u.id} (${u.email}):`,
                      err
                    );
                  })
              )
            );
          }
        }

        return { success: true, notificationCount: targets.length, emailCount };
      }),

    verifyUserEmail: adminProcedure
      .input(z.object({ userId: z.number() }))
      .mutation(async ({ input }) => {
        await updateUser(input.userId, {
          isEmailVerified: true,
          verificationToken: null,
          verificationTokenExpires: null,
          pendingEmail: null,
        });
        await createNotification({
          userId: input.userId,
          type: "email_verified",
          title: "Email Verified",
          message: "Your email has been verified by an administrator.",
        });
        return { success: true };
      }),

    getSessionEvents: adminProcedure
      .input(z.object({ bookingId: z.number() }))
      .query(async ({ input }) => {
        return getSessionEvents(input.bookingId);
      }),

    getAllSessionEvents: adminProcedure.query(async () => {
      return getAllSessionEvents();
    }),

    resendUserVerification: adminProcedure
      .input(z.object({ userId: z.number() }))
      .mutation(async ({ input }) => {
        const user = await getUserById(input.userId);
        if (!user) throw new TRPCError({ code: "NOT_FOUND" });

        const verificationToken = generateSecureToken();
        const verificationTokenExpires = new Date(
          Date.now() + 24 * 60 * 60 * 1000
        ); // 24 hours

        await updateUser(user.id, {
          verificationToken,
          verificationTokenExpires: verificationTokenExpires
            .toISOString()
            .slice(0, 19)
            .replace("T", " "),
        });

        const verificationLink = `${ENV.frontendUrl}/verify-email?token=${verificationToken}`;
        await sendEmailVerificationEmail(user.email, verificationLink);

        return { success: true };
      }),

    getRevenueStats: adminProcedure.query(async () => {
      const db = await getDb();
      if (!db)
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Database unavailable",
        });

      // Total platform revenue all time
      const allTime = await db
        .select({
          total: sql<number>`SUM(CAST(${bookings.platformFee} AS DECIMAL(10,2)))`,
        })
        .from(bookings)
        .where(eq(bookings.status, "completed"));

      // Revenue this month
      const thisMonth = await db
        .select({
          total: sql<number>`SUM(CAST(${bookings.platformFee} AS DECIMAL(10,2)))`,
        })
        .from(bookings)
        .where(
          and(
            eq(bookings.status, "completed"),
            sql`EXTRACT(MONTH FROM ${bookings.createdAt}) = EXTRACT(MONTH FROM NOW())`,
            sql`EXTRACT(YEAR FROM ${bookings.createdAt}) = EXTRACT(YEAR FROM NOW())`
          )
        );

      // Revenue by month (last 6 months)
      const byMonth = await db
        .select({
          month: sql<string>`TO_CHAR(${bookings.createdAt}, 'YYYY-MM')`,
          revenue: sql<number>`SUM(CAST(${bookings.platformFee} AS DECIMAL(10,2)))`,
        })
        .from(bookings)
        .where(
          and(
            eq(bookings.status, "completed"),
            sql`${bookings.createdAt} >= NOW() - INTERVAL '6 months'`
          )
        )
        .groupBy(sql`TO_CHAR(${bookings.createdAt}, 'YYYY-MM')`)
        .orderBy(sql`TO_CHAR(${bookings.createdAt}, 'YYYY-MM')`);

      return {
        allTime: Number(allTime[0]?.total ?? 0),
        thisMonth: Number(thisMonth[0]?.total ?? 0),
        byMonth: byMonth.map((row: any) => ({
          month: row.month,
          revenue: Number(row.revenue ?? 0),
        })),
      };
    }),

    getEmailStats: adminProcedure.query(async () => {
      const db = await getDb();
      if (!db)
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Database unavailable",
        });

      const [verified] = await db
        .select({ count: sql<number>`COUNT(*)` })
        .from(users)
        .where(eq(users.isEmailVerified, true));

      const [unverified] = await db
        .select({ count: sql<number>`COUNT(*)` })
        .from(users)
        .where(eq(users.isEmailVerified, false));

      const [pending] = await db
        .select({ count: sql<number>`COUNT(*)` })
        .from(users)
        .where(
          and(
            eq(users.isEmailVerified, false),
            sql`${users.verificationToken} IS NOT NULL`
          )
        );

      return {
        verified: Number(verified?.count ?? 0),
        unverified: Number(unverified?.count ?? 0),
        pending: Number(pending?.count ?? 0),
      };
    }),

    listStaleTickets: adminProcedure.query(async () => {
      const db = await getDb();
      if (!db) return [];
      const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
      return await db
        .select()
        .from(supportTickets)
        .where(
          and(
            or(
              eq(supportTickets.status, "open"),
              eq(supportTickets.status, "in_progress")
            ),
            lt(supportTickets.updatedAt, twentyFourHoursAgo.toISOString())
          )
        );
    }),

    getBabysitterReliability: adminProcedure.query(async () => {
      const db = await getDb();
      if (!db) return [];

      // Get all babysitters with their booking stats
      const babysitters = await db
        .select({
          userId: users.id,
          name: users.name,
          totalBookings: sql<number>`COUNT(${bookings.id})`,
          cancelledByBabysitter: sql<number>`SUM(CASE WHEN ${bookings.cancelledBy} = 'babysitter' THEN 1 ELSE 0 END)`,
          cancelledByParent: sql<number>`SUM(CASE WHEN ${bookings.cancelledBy} = 'parent' THEN 1 ELSE 0 END)`,
          completed: sql<number>`SUM(CASE WHEN ${bookings.status} = 'completed' THEN 1 ELSE 0 END)`,
        })
        .from(users)
        .leftJoin(bookings, eq(users.id, bookings.babysitterId))
        .where(eq(users.appRole, "babysitter"))
        .groupBy(users.id);

      return babysitters.map((b: any) => ({
        userId: b.userId,
        name: b.name,
        totalBookings: Number(b.totalBookings ?? 0),
        cancelledByBabysitter: Number(b.cancelledByBabysitter ?? 0),
        cancelledByParent: Number(b.cancelledByParent ?? 0),
        completed: Number(b.completed ?? 0),
        reliability:
          b.totalBookings > 0
            ? (
                ((b.totalBookings - b.cancelledByBabysitter) /
                  b.totalBookings) *
                100
              ).toFixed(1)
            : "100.0",
      }));
    }),

    toggleFeatureBabysitter: adminProcedure
      .input(z.object({ userId: z.number(), featured: z.boolean() }))
      .mutation(async ({ input }) => {
        const db = await getDb();
        if (!db)
          throw new TRPCError({
            code: "INTERNAL_SERVER_ERROR",
            message: "Database unavailable",
          });
        await db
          .update(babysitterProfiles)
          .set({ isFeatured: input.featured })
          .where(eq(babysitterProfiles.userId, input.userId));
        return { success: true };
      }),

    bulkApproveVerifications: adminProcedure
      .input(z.object({ userIds: z.array(z.number()) }))
      .mutation(async ({ input }) => {
        const db = await getDb();
        if (!db)
          throw new TRPCError({
            code: "INTERNAL_SERVER_ERROR",
            message: "Database unavailable",
          });

        for (const userId of input.userIds) {
          await upsertBabysitterProfile(userId, {
            verificationStatus: "verified",
            verificationReviewedAt: new Date()
              .toISOString()
              .slice(0, 19)
              .replace("T", " "),
          });
          await createNotification({
            userId,
            type: "verification_update",
            title: "Identity Verified!",
            message:
              "Your identity has been verified. You can now receive bookings.",
          });
        }
        return { success: true, count: input.userIds.length };
      }),

    getIncompleteSitters: adminProcedure.query(async () => {
      const db = await getDb();
      if (!db)
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Database unavailable",
        });

      const rows = await db
        .select()
        .from(users)
        .innerJoin(
          babysitterProfiles,
          eq(users.id, babysitterProfiles.userId)
        )
        .where(
          and(
            eq(users.appRole, "babysitter"),
            eq(babysitterProfiles.verificationStatus, "verified")
          )
        );

      const displayNames: Record<string, string> = {
        hourlyRate: "Hourly rate",
        dailyOrMonthlyRate: "Daily or monthly rate",
        city: "Location (city)",
        languages: "Languages spoken",
        bio: "Bio / About you",
        yearsExperience: "Years of experience",
      };

      const missingBreakdown: Record<string, number> = {};
      let incompleteCount = 0;

      for (const { babysitter_profiles } of rows) {
        const completeness = getProfileCompleteness(babysitter_profiles);
        if (completeness.complete) continue;
        incompleteCount++;
        for (const field of completeness.missing) {
          const label = displayNames[field] || field;
          missingBreakdown[label] = (missingBreakdown[label] || 0) + 1;
        }
      }

      return {
        total: rows.length,
        incompleteCount,
        missingBreakdown,
      };
    }),

    remindIncompleteSitters: adminProcedure.mutation(async () => {
      const db = await getDb();
      if (!db)
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Database unavailable",
        });

      const rows = await db
        .select()
        .from(users)
        .innerJoin(
          babysitterProfiles,
          eq(users.id, babysitterProfiles.userId)
        )
        .where(
          and(
            eq(users.appRole, "babysitter"),
            eq(babysitterProfiles.verificationStatus, "verified")
          )
        );

      const displayNames: Record<string, string> = {
        hourlyRate: "Hourly rate",
        dailyOrMonthlyRate: "Daily or monthly rate",
        city: "Location (city)",
        languages: "Languages spoken",
        bio: "Bio / About you",
        yearsExperience: "Years of experience",
      };

      let sent = 0;

      for (const { users: user, babysitter_profiles: profile } of rows) {
        const completeness = getProfileCompleteness(profile);
        if (completeness.complete) continue;

        const missingLabels = completeness.missing.map(
          (f: string) => displayNames[f] || f
        );

        const editLink = `${ENV.frontendUrl || "https://babysitterconnect.tech"}/babysitter-dashboard/profile`;

        await sendProfileCompletionReminderEmail(
          user.email!,
          user.name ?? "there",
          missingLabels,
          editLink
        );

        const existing = await getNotificationByType(
          user.id,
          "reminder_profile"
        );
        if (!existing) {
          await createNotification({
            userId: user.id,
            type: "reminder_profile",
            title: "Your profile needs attention",
            message: `Missing: ${missingLabels.join(", ")}. Update your profile to appear in search results.`,
          });
        }

        sent++;
      }

      return { sent };
    }),

    getIncompleteOnboarding: adminProcedure.query(async () => {
      const db = await getDb();
      if (!db)
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Database unavailable",
        });

      const rows = await db
        .select()
        .from(users)
        .leftJoin(
          babysitterProfiles,
          eq(users.id, babysitterProfiles.userId)
        )
        .where(
          and(
            eq(users.appRole, "babysitter"),
            or(
              eq(users.onboardingCompleted, false),
              isNull(users.onboardingCompleted)
            )
          )
        );

      let noProfile = 0;
      let hasProfile = 0;

      for (const { babysitter_profiles } of rows) {
        if (babysitter_profiles) {
          hasProfile++;
        } else {
          noProfile++;
        }
      }

      return {
        total: rows.length,
        noProfile,
        hasProfile,
      };
    }),

    remindIncompleteOnboarding: adminProcedure.mutation(async () => {
      const db = await getDb();
      if (!db)
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Database unavailable",
        });

      const rows = await db
        .select()
        .from(users)
        .leftJoin(
          babysitterProfiles,
          eq(users.id, babysitterProfiles.userId)
        )
        .where(
          and(
            eq(users.appRole, "babysitter"),
            or(
              eq(users.onboardingCompleted, false),
              isNull(users.onboardingCompleted)
            )
          )
        );

      const onboardingLink = `${ENV.frontendUrl || "https://babysitterconnect.tech"}/onboarding/babysitter`;
      let sent = 0;

      for (const { users: user } of rows) {
        if (!user.email) continue;

        const existing = await getNotificationByType(
          user.id,
          "reminder_onboarding"
        );

        await sendOnboardingReminderEmail(
          user.email,
          user.name ?? "there",
          onboardingLink
        );

        if (!existing) {
          await createNotification({
            userId: user.id,
            type: "reminder_onboarding",
            title: "Finish your babysitter profile",
            message:
              "Complete your profile setup so families can find and book you.",
          });
        }

        sent++;
      }

      return { sent };
    }),
});

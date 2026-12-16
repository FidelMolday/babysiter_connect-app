import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { protectedProcedure, router } from "../_core/trpc";
import {
  getBookingById,
  updateBooking,
  getBabysitterProfile,
  upsertBabysitterProfile,
} from "../db";
import { handleEmailError } from "./_shared";
import { ENV } from "../_core/env";

export const paymentsRouter = router({
  createPaymentIntent: protectedProcedure
    .input(
      z.object({
        bookingId: z.number(),
        amount: z.number(),
        idempotencyKey: z.string().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const { createPaymentIntent } = await import("../_core/stripe");
      const booking = await getBookingById(input.bookingId);
      if (!booking || booking.parentId !== ctx.user.id) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Booking not found or unauthorized",
        });
      }
      const expectedAmount = Number(booking.totalAmount);
      if (Math.abs(input.amount - expectedAmount) > 0.01) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Amount mismatch. Please refresh and try again.",
        });
      }
      const captureMethod =
        booking.bookingType === "hourly" ? "manual" : "automatic";
      const intent = await createPaymentIntent(
        expectedAmount,
        booking.currency?.toLowerCase() || "usd",
        {
          bookingId: String(input.bookingId),
          userId: String(ctx.user.id),
          bookingType: booking.bookingType ?? "hourly",
        },
        captureMethod,
        input.idempotencyKey
      );

      await updateBooking(input.bookingId, {
        stripePaymentIntentId: intent.id,
      });

      if (ENV.adminEmail) {
        const { sendAdminAlertEmail } = await import("../_core/email");
        sendAdminAlertEmail(
          "New Payment Authorized",
          `New payment authorized for booking #${input.bookingId}. Amount: $${input.amount}`
        ).catch(error =>
          handleEmailError(
            error,
            "payment_authorized",
            ENV.adminEmail,
            input.bookingId
          )
        );
      }

      return { clientSecret: intent.client_secret, intentId: intent.id };
    }),
  getStripeDashboardLink: protectedProcedure.mutation(async ({ ctx }) => {
    if (ctx.user.appRole !== "babysitter") {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "Only babysitters can access the Stripe dashboard",
      });
    }

    const profile = await getBabysitterProfile(ctx.user.id);
    if (!profile || !profile.stripeConnectAccountId) {
      throw new TRPCError({
        code: "NOT_FOUND",
        message: "Stripe account not found",
      });
    }

    const { createLoginLink } = await import("../_core/stripe");
    const link = await createLoginLink(profile.stripeConnectAccountId);
    return { url: link.url };
  }),
  capturePayment: protectedProcedure
    .input(z.object({ bookingId: z.number(), intentId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const { capturePaymentIntent } = await import("../_core/stripe");
      const booking = await getBookingById(input.bookingId);
      if (!booking || booking.parentId !== ctx.user.id) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Booking not found or unauthorized",
        });
      }
      const intent = await capturePaymentIntent(input.intentId);
      if (intent.status === "succeeded") {
        await updateBooking(input.bookingId, { status: "completed" });
      }
      return { success: intent.status === "succeeded" };
    }),
  createConnectAccount: protectedProcedure
    .input(z.object({ firstName: z.string(), lastName: z.string() }))
    .mutation(async ({ ctx, input }) => {
      if (ctx.user.appRole !== "babysitter") {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Only babysitters can create Stripe Connect accounts",
        });
      }

      const profile = await getBabysitterProfile(ctx.user.id);
      const country = profile?.country === "Kenya" ? "KE" : "US";

      const { createConnectAccount } = await import("../_core/stripe");
      const account = await createConnectAccount(
        ctx.user.email || "",
        input.firstName,
        input.lastName,
        String(ctx.user.id),
        country
      );
      await upsertBabysitterProfile(ctx.user.id, {
        stripeConnectAccountId: account.id,
        stripeConnectOnboarded: false,
      });
      return { accountId: account.id };
    }),
  getConnectOnboardingLink: protectedProcedure.mutation(async ({ ctx }) => {
    if (ctx.user.appRole !== "babysitter") {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "Only babysitters can access Stripe Connect",
      });
    }

    let profile = await getBabysitterProfile(ctx.user.id);
    if (!profile) {
      throw new TRPCError({
        code: "NOT_FOUND",
        message: "Babysitter profile not found",
      });
    }

    if (["manual", "mpesa"].includes(profile.payoutMethod)) {
      return { url: null, method: "manual" };
    }

    const { createConnectAccount, createAccountLink, checkAccountOnboarded } =
      await import("../_core/stripe");

    let accountId = profile.stripeConnectAccountId;

    async function createNewAccount(): Promise<string> {
      console.log(
        "[Stripe] Creating new Connect account for user:",
        ctx.user.id
      );
      const nameParts = (ctx.user.name || "User").split(" ");
      const firstName = nameParts[0] || "User";
      const lastName = nameParts.slice(1).join(" ") || "Account";
      const account = await createConnectAccount(
        ctx.user.email || "",
        firstName,
        lastName,
        String(ctx.user.id),
        profile.country === "Kenya" ? "KE" : "US"
      );
      accountId = account.id;
      await upsertBabysitterProfile(ctx.user.id, {
        stripeConnectAccountId: accountId,
        stripeConnectOnboarded: false,
      });
      return accountId;
    }

    if (!accountId) {
      try {
        accountId = await createNewAccount();
      } catch (err: any) {
        console.error("[Stripe] Account creation failed:", err);
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to create Stripe account",
        });
      }
    } else {
      console.log(
        "[Stripe] Checking existing account status for:",
        accountId
      );
      try {
        const { getAccount } = await import("../_core/stripe");
        const account = await getAccount(accountId);

        const expectedCountry = profile.country === "Kenya" ? "KE" : "US";

        if (
          account.country !== expectedCountry &&
          !account.details_submitted
        ) {
          console.log(
            `[Stripe] Country mismatch detected (Expected ${expectedCountry}, got ${account.country}) and not onboarded. Creating new account.`
          );
          accountId = await createNewAccount();
        } else if (
          account.details_submitted &&
          !profile.stripeConnectOnboarded
        ) {
          console.log("[Stripe] Account is onboarded, updating flag");
          await upsertBabysitterProfile(ctx.user.id, {
            stripeConnectOnboarded: true,
          });
          profile = await getBabysitterProfile(ctx.user.id);
        }
      } catch (err) {
        console.log(
          "[Stripe] Existing account not found or error retrieving, creating new one:",
          err
        );
        await upsertBabysitterProfile(ctx.user.id, {
          stripeConnectAccountId: null,
        });
        try {
          accountId = await createNewAccount();
        } catch (createErr: any) {
          throw new TRPCError({
            code: "INTERNAL_SERVER_ERROR",
            message: "Failed to create Stripe account",
          });
        }
      }
    }

    const type: "account_onboarding" | "account_update" =
      profile.stripeConnectOnboarded
        ? "account_update"
        : "account_onboarding";
    console.log(`[Stripe] Generating ${type} link for account:`, accountId);

    const getSecureUrl = (url: string) => {
      if (
        ENV.isProduction &&
        url.startsWith("http://") &&
        !url.includes("localhost")
      ) {
        return url.replace("http://", "https://");
      }
      return url;
    };

    try {
      try {
        const link = await createAccountLink(
          accountId,
          getSecureUrl(`${ENV.frontendUrl}/babysitter/payout-setup`),
          getSecureUrl(`${ENV.frontendUrl}/babysitter/payout-setup`),
          type
        );
        return {
          url: link.url,
          alreadyOnboarded: profile.stripeConnectOnboarded,
        };
      } catch (err: any) {
        if (
          type === "account_update" &&
          err.message?.includes("account_onboarding")
        ) {
          console.log(
            "[Stripe] account_update rejected, falling back to account_onboarding"
          );
          const link = await createAccountLink(
            accountId,
            getSecureUrl(`${ENV.frontendUrl}/babysitter/payout-setup`),
            getSecureUrl(`${ENV.frontendUrl}/babysitter/payout-setup`),
            "account_onboarding"
          );
          return {
            url: link.url,
            alreadyOnboarded: profile.stripeConnectOnboarded,
          };
        }
        throw err;
      }
    } catch (err: any) {
      if (
        err.message?.includes("not connected") ||
        err.message?.includes("does not exist")
      ) {
        console.log(
          "[Stripe] Account not found on platform, clearing and retrying"
        );
        await upsertBabysitterProfile(ctx.user.id, {
          stripeConnectAccountId: null,
        });
        profile = await getBabysitterProfile(ctx.user.id);
        try {
          accountId = await createNewAccount();
        } catch (createErr: any) {
          throw new TRPCError({
            code: "INTERNAL_SERVER_ERROR",
            message: "Failed to create Stripe account",
          });
        }
        const link = await createAccountLink(
          accountId,
          getSecureUrl(`${ENV.frontendUrl}/babysitter/payout-setup`),
          getSecureUrl(`${ENV.frontendUrl}/babysitter/payout-setup`),
          "account_onboarding"
        );
        return { url: link.url, alreadyOnboarded: false };
      }
      console.error(`[Stripe] Link generation failed (${type}):`, err);
      throw new TRPCError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Failed to generate Stripe link",
      });
    }
  }),

  checkOnboardingStatus: protectedProcedure.query(async ({ ctx }) => {
    if (ctx.user.appRole !== "babysitter") {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "Only babysitters can access Stripe Connect",
      });
    }

    const profile = await getBabysitterProfile(ctx.user.id);
    if (!profile?.stripeConnectAccountId) {
      return { onboarded: false };
    }

    const { checkAccountOnboarded } = await import("../_core/stripe");
    const isOnboarded = await checkAccountOnboarded(
      profile.stripeConnectAccountId
    );

    if (isOnboarded && !profile.stripeConnectOnboarded) {
      await upsertBabysitterProfile(ctx.user.id, {
        stripeConnectOnboarded: true,
      });
    }

    return { onboarded: isOnboarded };
  }),
});

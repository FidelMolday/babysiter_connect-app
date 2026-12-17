import type { Express } from "express";
import express from "express";
import Stripe from "stripe";
import { ENV } from "./env";
import {
  updateBooking,
  createNotification,
  upsertBabysitterProfile,
} from "../db";

const webhookSecret = ENV.stripeWebhookSecret;

export function registerWebhookRoutes(app: Express) {
  if (
    !webhookSecret ||
    !ENV.stripeSecretKey ||
    webhookSecret.includes("REPLACE_ME") ||
    ENV.stripeSecretKey.includes("REPLACE_ME")
  ) {
    console.warn(
      "[Webhooks] Stripe not configured (missing STRIPE_WEBHOOK_SECRET or STRIPE_SECRET_KEY) - webhooks disabled"
    );
    return;
  }

  const stripe = new Stripe(ENV.stripeSecretKey, {
    apiVersion: "2026-04-22.dahlia",
  });

  // Must use express.raw() to get the raw body for Stripe signature verification
  app.post(
    "/api/webhooks/stripe",
    express.raw({ type: "application/json" }),
    async (req, res) => {
      const sig = req.headers["stripe-signature"] as string;

      let event: Stripe.Event;
      try {
        event = stripe.webhooks.constructEvent(req.body, sig, webhookSecret);
      } catch (err: any) {
        console.error("[Webhooks] Signature verification failed:", err.message);
        res.status(400).send(`Webhook Error: ${err.message}`);
        return;
      }

      try {
        switch (event.type) {
          case "payment_intent.payment_failed": {
            const pi = event.data.object as Stripe.PaymentIntent;
            const bookingId = pi.metadata?.bookingId;
            if (bookingId) {
              const id = parseInt(bookingId);
              if (!isNaN(id)) {
                await updateBooking(id, {
                  status: "cancelled",
                  cancelledBy: "system",
                  cancellationReason:
                    "Payment failed: " +
                    (pi.last_payment_error?.message || "Unknown error"),
                });
                await createNotification({
                  userId: parseInt(pi.metadata?.parentId || "0"),
                  type: "payment_failed",
                  title: "Payment Failed",
                  message:
                    "Your payment could not be processed. Please try a different card.",
                  relatedId: id,
                });
              }
            }
            break;
          }

          case "charge.dispute.created": {
            const dispute = event.data.object as Stripe.Dispute;
            const piId = dispute.payment_intent as string;
            if (piId) {
              const { getPaymentIntent } = await import("./stripe");
              const intent = await getPaymentIntent(piId);
              const bookingId = intent.metadata?.bookingId;
              if (bookingId) {
                const id = parseInt(bookingId);
                if (!isNaN(id)) {
                  await updateBooking(id, {
                    status: "disputed",
                    cancellationReason: "Payment disputed by cardholder",
                  });
                }
              }
            }
            break;
          }

          case "account.updated": {
            const account = event.data.object as Stripe.Account;
            const userId = account.metadata?.userId;
            if (userId) {
              const uid = parseInt(userId);
              if (!isNaN(uid)) {
                const isOnboarded = account.charges_enabled === true;
                await upsertBabysitterProfile(uid, {
                  stripeConnectOnboarded: isOnboarded ? true : false,
                });
              }
            }
            break;
          }

          default:
            console.log(`[Webhooks] Unhandled event type: ${event.type}`);
        }

        res.json({ received: true });
      } catch (error) {
        console.error("[Webhooks] Error processing event:", error);
        res.status(500).json({ error: "Webhook handler failed" });
      }
    }
  );
}

import Stripe from "stripe";
import { ENV } from "./env";

let _stripe: Stripe | null = null;
function getStripe(): Stripe {
  if (!_stripe) {
    if (!ENV.stripeSecretKey || ENV.stripeSecretKey.includes("REPLACE_ME")) {
      throw new Error("[Stripe] STRIPE_SECRET_KEY is not configured");
    }
    _stripe = new Stripe(ENV.stripeSecretKey, {
      apiVersion: "2026-04-22.dahlia",
    });
  }
  return _stripe;
}


export async function createPaymentIntent(
  amount: number,
  currency: string = "usd",
  metadata?: Record<string, string>,
  captureMethod: "manual" | "automatic" = "manual",
  idempotencyKey?: string
) {
  try {
    const intent = await getStripe().paymentIntents.create(
      {
        amount: Math.round(amount * 100), // Convert to cents
        currency,
        payment_method_types: ["card"],
        metadata,
        capture_method: captureMethod,
      },
      idempotencyKey ? { idempotencyKey } : undefined
    );
    return intent;
  } catch (error) {
    console.error("[Stripe] Failed to create PaymentIntent:", error);
    throw error;
  }
}

export async function capturePaymentIntent(intentId: string) {
  try {
    const intent = await getStripe().paymentIntents.capture(intentId);
    return intent;
  } catch (error) {
    console.error("[Stripe] Failed to capture PaymentIntent:", error);
    throw error;
  }
}

export async function capturePartialPaymentIntent(
  intentId: string,
  amount: number
) {
  try {
    const intent = await getStripe().paymentIntents.capture(intentId, {
      amount_to_capture: Math.round(amount * 100),
    });
    return intent;
  } catch (error) {
    console.error("[Stripe] Failed to capture partial PaymentIntent:", error);
    throw error;
  }
}

export async function cancelPaymentIntent(intentId: string) {
  try {
    const intent = await getStripe().paymentIntents.cancel(intentId);
    return intent;
  } catch (error) {
    console.error("[Stripe] Failed to cancel PaymentIntent:", error);
    throw error;
  }
}

export async function createConnectAccount(
  email: string,
  firstName: string,
  lastName: string,
  userId: string,
  country: string
) {
  try {
    const account = await getStripe().accounts.create({
      type: "express",
      country,
      email,
      business_type: "individual",
      capabilities: {
        transfers: { requested: true },
      },
      tos_acceptance:
        country === "KE" ? { service_agreement: "recipient" } : undefined,
      individual: {
        first_name: firstName,
        last_name: lastName,
      },
      metadata: {
        userId,
      },
    });
    return account;
  } catch (error) {
    console.error("[Stripe] Failed to create Connect account:", error);
    throw error;
  }
}

export async function createAccountLink(
  accountId: string,
  refreshUrl: string,
  returnUrl: string,
  type: "account_onboarding" | "account_update" = "account_onboarding"
) {
  try {
    const link = await getStripe().accountLinks.create({
      account: accountId,
      type,
      refresh_url: refreshUrl,
      return_url: returnUrl,
    });
    return link;
  } catch (error) {
    console.error(`[Stripe] Failed to create ${type} link:`, error);
    throw error;
  }
}

export async function createLoginLink(accountId: string) {
  try {
    const link = await getStripe().accounts.createLoginLink(accountId);
    return link;
  } catch (error) {
    console.error("[Stripe] Failed to create login link:", error);
    throw error;
  }
}

export async function createTransfer(
  amount: number,
  currency: string,
  destinationAccountId: string,
  sourceTransaction: string
) {
  try {
    const transfer = await getStripe().transfers.create({
      amount: Math.round(amount * 100),
      currency,
      destination: destinationAccountId,
      source_transaction: sourceTransaction,
    });
    return transfer;
  } catch (error) {
    console.error("[Stripe] Failed to create transfer:", error);
    throw error;
  }
}

export async function getAccount(accountId: string) {
  try {
    const account = await getStripe().accounts.retrieve(accountId);
    return account;
  } catch (error) {
    console.error("[Stripe] Failed to retrieve account:", error);
    throw error;
  }
}

export async function checkAccountOnboarded(
  accountId: string
): Promise<boolean> {
  try {
    const account = await getStripe().accounts.retrieve(accountId);
    return account.details_submitted === true;
  } catch (error) {
    console.error("[Stripe] Failed to check account status:", error);
    return false;
  }
}

export async function refundPaymentIntent(intentId: string, amount?: number) {
  try {
    const refund = await getStripe().refunds.create({
      payment_intent: intentId,
      ...(amount !== undefined ? { amount: Math.round(amount * 100) } : {}),
    });
    return refund;
  } catch (error) {
    console.error("[Stripe] Failed to refund PaymentIntent:", error);
    throw error;
  }
}

export async function getPaymentIntent(intentId: string) {
  try {
    const intent = await getStripe().paymentIntents.retrieve(intentId);
    return intent;
  } catch (error) {
    console.error("[Stripe] Failed to retrieve PaymentIntent:", error);
    throw error;
  }
}


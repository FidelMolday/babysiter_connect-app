export const ENV = {
  appId: process.env.VITE_APP_ID ?? "",
  cookieSecret: process.env.JWT_SECRET ?? "",
  databaseUrl: process.env.DATABASE_URL ?? "",
  oAuthServerUrl: process.env.OAUTH_SERVER_URL ?? "",
  ownerOpenId: process.env.OWNER_OPEN_ID ?? "",
  adminEmail: process.env.ADMIN_EMAIL ?? "",
  isProduction: process.env.NODE_ENV === "production",
  forgeApiUrl: process.env.BUILT_IN_FORGE_API_URL ?? "",
  forgeApiKey: process.env.BUILT_IN_FORGE_API_KEY ?? "",
  forgeModel: process.env.BUILT_IN_FORGE_MODEL ?? "",
  stripeSecretKey: process.env.STRIPE_SECRET_KEY ?? "",
  stripePublishableKey: process.env.VITE_STRIPE_PUBLISHABLE_KEY ?? "",
  resendApiKey: process.env.RESEND_API_KEY ?? "",
  emailFrom: process.env.EMAIL_FROM ?? "noreply@babysitterconnect.tech",
  googleMapsApiKey: process.env.VITE_GOOGLE_MAPS_API_KEY ?? "",
  stripeWebhookSecret: process.env.STRIPE_WEBHOOK_SECRET ?? "",
  frontendUrl: process.env.FRONTEND_URL ?? "http://localhost:3000",
  serverUrl:
    process.env.SERVER_URL ??
    process.env.FRONTEND_URL ??
    "http://localhost:3000",
  twilioAccountSid: process.env.TWILIO_ACCOUNT_SID ?? "",
  twilioAuthToken: process.env.TWILIO_AUTH_TOKEN ?? "",
  twilioPhoneNumber: process.env.TWILIO_PHONE_NUMBER ?? "",
  intasendApiKey: process.env.INTASEND_API_KEY ?? "",
  intasendApiSecret: process.env.INTASEND_API_SECRET ?? "",
  openExchangeRatesApiKey: process.env.OPEN_EXCHANGE_RATES_API_KEY ?? "",
  jwtSecret: process.env.JWT_SECRET ?? "",
  firebaseServiceAccountKey: process.env.FIREBASE_SERVICE_ACCOUNT_KEY ?? "",
  firebaseVapidKey: process.env.VITE_FIREBASE_VAPID_KEY ?? "",
  logPath: process.env.LOG_PATH ?? "",
  recaptchaSiteKey: process.env.VITE_RECAPTCHA_SITE_KEY ?? "",
  recaptchaSecretKey: process.env.RECAPTCHA_SECRET_KEY ?? "",
};

// ─── Environment Validation ───────────────────────────────────────────────────
// Fail fast at startup when critical configuration is missing.

type EnvCheck = {
  name: string;
  key: string;
  critical: boolean;
  purpose: string;
};

const CHECKS: EnvCheck[] = [
  { name: "JWT_SECRET", key: "JWT_SECRET", critical: true, purpose: "Session authentication" },
  { name: "DATABASE_URL", key: "DATABASE_URL", critical: true, purpose: "PostgreSQL connection" },
  { name: "STRIPE_SECRET_KEY", key: "STRIPE_SECRET_KEY", critical: false, purpose: "Payment processing (optional - payments disabled when unset)" },
  { name: "STRIPE_WEBHOOK_SECRET", key: "STRIPE_WEBHOOK_SECRET", critical: false, purpose: "Stripe webhook verification (optional)" },
  { name: "RESEND_API_KEY", key: "RESEND_API_KEY", critical: false, purpose: "Transactional emails" },
  { name: "INTASEND_API_SECRET", key: "INTASEND_API_SECRET", critical: false, purpose: "M-Pesa payments & phone verification" },
  { name: "FRONTEND_URL", key: "FRONTEND_URL", critical: false, purpose: "CORS & redirect URLs" },
  { name: "AWS_ACCESS_KEY_ID", key: "AWS_ACCESS_KEY_ID", critical: false, purpose: "S3 file storage" },
  { name: "AWS_SECRET_ACCESS_KEY", key: "AWS_SECRET_ACCESS_KEY", critical: false, purpose: "S3 file storage" },
  { name: "S3_BUCKET_NAME", key: "S3_BUCKET_NAME", critical: false, purpose: "S3 file storage" },
];

export function validateEnv(): { ok: boolean; missing: EnvCheck[] } {
  const missing: EnvCheck[] = [];

  for (const check of CHECKS) {
    if (!process.env[check.key]) {
      missing.push(check);
    }
  }

  const criticalMissing = missing.filter(c => c.critical);
  const optionalMissing = missing.filter(c => !c.critical);

  if (criticalMissing.length > 0) {
    console.error("═══════════════════════════════════════════════════════════");
    console.error("  CRITICAL: Required environment variables are not set:");
    console.error("");
    for (const c of criticalMissing) {
      console.error(`  ✗ ${c.name}  — ${c.purpose}`);
    }
    console.error("");
    console.error("  Set these before starting the server.");
    console.error("═══════════════════════════════════════════════════════════");
  }

  if (optionalMissing.length > 0) {
    console.warn("───────────────────────────────────────────────────────────────");
    console.warn("  Optional environment variables not configured:");
    for (const c of optionalMissing) {
      console.warn(`  ○ ${c.name}  — ${c.purpose}`);
    }
    console.warn("───────────────────────────────────────────────────────────────");
  }

  return { ok: criticalMissing.length === 0, missing };
}

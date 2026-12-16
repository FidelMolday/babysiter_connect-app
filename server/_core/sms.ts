import { ENV } from "./env";

export async function sendSms(to: string, message: string) {
  if (!ENV.twilioAccountSid || !ENV.twilioAuthToken || !ENV.twilioPhoneNumber) {
    console.warn("[SMS] Twilio not configured — skipping SMS to", to);
    return;
  }

  try {
    const twilio = await import("twilio");
    const client = twilio.default(ENV.twilioAccountSid, ENV.twilioAuthToken);
    await client.messages.create({
      body: message,
      from: ENV.twilioPhoneNumber,
      to,
    });
    console.log("[SMS] Sent to", to);
  } catch (error) {
    console.error("[SMS] Failed to send to", to, error);
  }
}

export async function sendSmsSafe(
  to: string | undefined | null,
  message: string,
  label: string,
) {
  if (!to) return;
  try {
    await sendSms(to, message);
  } catch (e) {
    console.error(`[SMS] Failed to send ${label}:`, e);
  }
}

export async function sendSmsToBoth(
  parentPhone: string | undefined | null,
  babysitterPhone: string | undefined | null,
  parentMsg: string,
  babysitterMsg: string,
  contextLabel: string,
) {
  await sendSmsSafe(parentPhone, parentMsg, `${contextLabel} to parent`);
  await sendSmsSafe(babysitterPhone, babysitterMsg, `${contextLabel} to babysitter`);
}

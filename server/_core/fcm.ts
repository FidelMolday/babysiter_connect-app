import { ENV } from "./env";

let messaging: any = null;

async function getMessaging() {
  if (messaging) return messaging;
  if (!ENV.firebaseServiceAccountKey) {
    console.warn(
      "[FCM] Firebase service account key not configured — push notifications disabled"
    );
    return null;
  }
  try {
    const admin = await import("firebase-admin");
    if (!admin.apps.length) {
      const serviceAccount = JSON.parse(ENV.firebaseServiceAccountKey);
      admin.initializeApp({
        credential: admin.credential.cert(serviceAccount),
      });
    }
    messaging = admin.messaging();
    return messaging;
  } catch (e) {
    console.error("[FCM] Failed to initialize Firebase Admin:", e);
    return null;
  }
}

export async function sendPushNotification(
  userId: number,
  title: string,
  body: string,
  data?: Record<string, string>
) {
  const m = await getMessaging();
  if (!m) return;
  try {
    const { getDeviceTokens } = await import("../db");
    const tokens = await getDeviceTokens(userId);
    if (tokens.length === 0) return;
    const message: any = {
      notification: { title, body },
      data: data ?? {},
    };
    const results = await Promise.allSettled(
      tokens.map((t: any) => m.send({ ...message, token: t.token }))
    );
    const failed = results.filter((r: any) => r.status === "rejected");
    if (failed.length > 0) {
      console.warn(
        `[FCM] ${failed.length}/${tokens.length} push sends failed for user ${userId}`
      );
    }
  } catch (e) {
    console.error("[FCM] Error sending push notification:", e);
  }
}

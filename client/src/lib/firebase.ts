import { initializeApp } from "firebase/app";
import { getMessaging, getToken, isSupported } from "firebase/messaging";
import {
  getAnalytics,
  logEvent,
  isSupported as isAnalyticsSupported,
} from "firebase/analytics";

const firebaseConfig = {
  apiKey:
    import.meta.env.VITE_FIREBASE_API_KEY ??
    "AIzaSyBABYOdtXxnSciBp7GSJAxgHk2bJEaBRs0",
  authDomain:
    import.meta.env.VITE_FIREBASE_AUTH_DOMAIN ??
    "babysitterconnect.firebaseapp.com",
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID ?? "babysitterconnect",
  storageBucket:
    import.meta.env.VITE_FIREBASE_STORAGE_BUCKET ??
    "babysitterconnect.firebasestorage.app",
  appId:
    import.meta.env.VITE_FIREBASE_APP_ID ??
    "1:276771992501:web:a240b09841a9662fdd9ffc",
  messagingSenderId: import.meta.env.VITE_FIREBASE_SENDER_ID ?? "276771992501",
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID ?? "G-GYC73YS7ZJ",
};

let app: ReturnType<typeof initializeApp> | null = null;

let analytics: ReturnType<typeof getAnalytics> | null = null;

export async function getFirebaseAnalytics() {
  if (analytics) return analytics;
  try {
    const supported = await isAnalyticsSupported();
    if (!supported) {
      console.warn(
        "[Analytics] Not supported — likely blocked by ad blocker or privacy settings"
      );
      return null;
    }
    if (!app) app = initializeApp(firebaseConfig);
    analytics = getAnalytics(app);
    return analytics;
  } catch (e) {
    console.warn("[Analytics] Failed to initialize:", e);
    return null;
  }
}

export async function logPageView(pageName: string) {
  const a = await getFirebaseAnalytics();
  if (!a) return;
  logEvent(a, "page_view", {
    page_title: pageName,
    page_location: window.location.href,
  });
}

export async function getFcmToken(): Promise<string | null> {
  if (!firebaseConfig.apiKey || !import.meta.env.VITE_FIREBASE_VAPID_KEY) {
    console.warn("[FCM] Firebase or VAPID key not configured");
    return null;
  }
  try {
    const supported = await isSupported();
    if (!supported) return null;
    if (!app) app = initializeApp(firebaseConfig);
    const messaging = getMessaging(app);
    const permission = await Notification.requestPermission();
    if (permission !== "granted") return null;
    // Wait for the PWA service worker to be active, then pass it to Firebase
    // so both push messaging and precaching use the same SW
    const registration = await navigator.serviceWorker.ready;
    const token = await getToken(messaging, {
      vapidKey: import.meta.env.VITE_FIREBASE_VAPID_KEY,
      serviceWorkerRegistration: registration,
    });
    return token;
  } catch (e) {
    console.error("[FCM] Failed to get FCM token:", e);
    return null;
  }
}

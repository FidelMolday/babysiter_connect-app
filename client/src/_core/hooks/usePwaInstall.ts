import { useState, useEffect, useCallback } from "react";

type Platform = "android" | "ios" | "other";
type Browser = "safari" | "chrome" | "firefox" | "other";

function detectPlatform(): Platform {
  if (typeof navigator === "undefined") return "other";
  const ua = navigator.userAgent;
  if (/android/i.test(ua)) return "android";
  if (/iPad|iPhone|iPod/.test(ua) && !("MSStream" in window)) return "ios";
  return "other";
}

function detectBrowser(): Browser {
  if (typeof navigator === "undefined") return "other";
  const ua = navigator.userAgent;
  if (/CriOS/i.test(ua)) return "chrome";
  if (/FxiOS/i.test(ua)) return "firefox";
  if (/Safari/i.test(ua)) return "safari";
  return "other";
}

const DISMISS_KEY = "pwa-install-dismissed";

// Capture the beforeinstallprompt event at module load time (before React mounts)
let _capturedPrompt: Event | null = null;
let _listenerAttached = false;

function ensureGlobalListener() {
  if (typeof window === "undefined" || _listenerAttached) return;
  _listenerAttached = true;
  window.addEventListener("beforeinstallprompt", e => {
    e.preventDefault();
    _capturedPrompt = e;
  });
}

ensureGlobalListener();

export function usePwaInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<Event | null>(
    () => _capturedPrompt
  );
  const [isInstalled, setIsInstalled] = useState(false);
  const [dismissed, setDismissed] = useState(
    () => localStorage.getItem(DISMISS_KEY) === "1"
  );

  const platform = detectPlatform();
  const browser = detectBrowser();

  useEffect(() => {
    if (
      window.matchMedia("(display-mode: standalone)").matches ||
      ("standalone" in navigator && (navigator as any).standalone)
    ) {
      setIsInstalled(true);
      return;
    }
  }, []);

  useEffect(() => {
    if (platform !== "android") return;

    const handler = (e: Event) => {
      e.preventDefault();
      _capturedPrompt = e;
      setDeferredPrompt(e);
    };

    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, [platform]);

  const install = useCallback(async () => {
    if (!deferredPrompt) return;
    (deferredPrompt as any).prompt();
    const result = await (deferredPrompt as any).userChoice;
    if (result.outcome === "accepted") {
      _capturedPrompt = null;
      setDeferredPrompt(null);
      setIsInstalled(true);
    }
  }, [deferredPrompt]);

  const dismiss = useCallback(() => {
    setDismissed(true);
    localStorage.setItem(DISMISS_KEY, "1");
  }, []);

  const show =
    !isInstalled &&
    !dismissed &&
    ((platform === "android" && deferredPrompt !== null) || platform === "ios");

  const showIos = platform === "ios" && !isInstalled && !dismissed;

  return { show, showIos, platform, browser, install, dismiss, isInstalled };
}

import { useCallback, useEffect, useRef } from "react";

const SITE_KEY = import.meta.env.VITE_RECAPTCHA_SITE_KEY;
const SCRIPT_ID = "recaptcha-v3";

function loadScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (document.getElementById(SCRIPT_ID)) {
      if ((window as any).grecaptcha?.ready) {
        resolve();
        return;
      }
      const check = setInterval(() => {
        if ((window as any).grecaptcha?.ready) {
          clearInterval(check);
          resolve();
        }
      }, 100);
      setTimeout(() => {
        clearInterval(check);
        reject(new Error("reCAPTCHA script load timeout"));
      }, 15000);
      return;
    }
    const script = document.createElement("script");
    script.id = SCRIPT_ID;
    script.src = `https://www.google.com/recaptcha/api.js?render=${SITE_KEY}`;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Failed to load reCAPTCHA"));
    document.head.appendChild(script);
  });
}

export function useCaptcha() {
  const loadedRef = useRef(false);

  useEffect(() => {
    if (!SITE_KEY) return;
    loadScript()
      .then(() => {
        loadedRef.current = true;
      })
      .catch(() => {});
  }, []);

  const getToken = useCallback(
    async (action: string): Promise<string | undefined> => {
      if (!SITE_KEY) return undefined;
      const g: any = (window as any).grecaptcha;
      if (!g?.execute) return undefined;
      return new Promise(resolve => {
        g.ready(() => {
          g.execute(SITE_KEY, { action })
            .then(resolve)
            .catch(() => resolve(undefined));
        });
      });
    },
    []
  );

  return { getToken };
}

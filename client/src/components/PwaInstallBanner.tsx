import { usePwaInstall } from "@/_core/hooks/usePwaInstall";
import { useAuth } from "@/_core/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { X, Download, SquareArrowUp, Globe } from "lucide-react";

function SafariShareIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </svg>
  );
}

export default function PwaInstallBanner() {
  const { show, showIos, platform, browser, install, dismiss } =
    usePwaInstall();
  const { user } = useAuth();
  const isAuthenticated = !!user;

  if (platform === "android" && show) {
    return (
      <div className="fixed bottom-0 left-0 right-0 z-50 border-t border-t-amber-300 bg-amber-50 p-3 shadow-lg">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm text-amber-900">
            <Download className="h-5 w-5 flex-shrink-0 text-amber-600" />
            <span>
              <strong>Install BabySitter Connect</strong> &mdash; quicker
              access, works offline
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Button size="sm" onClick={install} className="gap-1.5">
              <Download className="h-4 w-4" /> Install
            </Button>
            <button
              onClick={dismiss}
              className="flex h-8 w-8 items-center justify-center rounded-full text-amber-600 hover:bg-amber-200/50"
              aria-label="Dismiss"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (platform === "ios" && showIos && isAuthenticated) {
    if (browser === "safari") {
      return (
        <div className="fixed bottom-0 left-0 right-0 z-50 border-t border-t-primary/10 bg-white p-4 pb-6 shadow-xl dark:bg-zinc-900 dark:border-t-zinc-800">
          <div className="mx-auto flex max-w-md items-start gap-3">
            <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <SquareArrowUp className="h-5 w-5" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-foreground">
                  Add to Home Screen
                </p>
                <button
                  onClick={dismiss}
                  className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted"
                  aria-label="Dismiss"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <ol className="mt-2 space-y-1.5">
                <li className="flex items-start gap-2 text-xs text-muted-foreground">
                  <span className="flex h-4 w-4 flex-shrink-0 items-center justify-center rounded-full bg-primary/10 text-[10px] font-medium text-primary">
                    1
                  </span>
                  <span>
                    Tap the{" "}
                    <SafariShareIcon className="inline h-3.5 w-3.5 align-text-bottom text-primary" />{" "}
                    Share button at the bottom of your screen
                  </span>
                </li>
                <li className="flex items-start gap-2 text-xs text-muted-foreground">
                  <span className="flex h-4 w-4 flex-shrink-0 items-center justify-center rounded-full bg-primary/10 text-[10px] font-medium text-primary">
                    2
                  </span>
                  <span>
                    Scroll down and tap{" "}
                    <strong className="font-medium text-foreground">
                      Add to Home Screen
                    </strong>
                  </span>
                </li>
                <li className="flex items-start gap-2 text-xs text-muted-foreground">
                  <span className="flex h-4 w-4 flex-shrink-0 items-center justify-center rounded-full bg-primary/10 text-[10px] font-medium text-primary">
                    3
                  </span>
                  <span>
                    Tap{" "}
                    <strong className="font-medium text-foreground">Add</strong>{" "}
                    in the top-right corner
                  </span>
                </li>
              </ol>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="fixed bottom-0 left-0 right-0 z-50 border-t border-t-primary/10 bg-white p-4 pb-6 shadow-xl dark:bg-zinc-900 dark:border-t-zinc-800">
        <div className="mx-auto flex max-w-md items-start gap-3">
          <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Globe className="h-5 w-5" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-semibold text-foreground">
                Install the App
              </p>
              <button
                onClick={dismiss}
                className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted"
                aria-label="Dismiss"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              To install this app, open this page in{" "}
              <strong className="font-medium text-foreground">Safari</strong>,
              then tap the{" "}
              <SafariShareIcon className="inline h-3.5 w-3.5 align-text-bottom text-primary" />{" "}
              Share button and select{" "}
              <strong className="font-medium text-foreground">
                Add to Home Screen
              </strong>
              .
            </p>
          </div>
        </div>
      </div>
    );
  }

  return null;
}

import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Button } from "@/components/ui/button";
import { useState } from "react";
import { Smartphone, ChevronDown, ChevronUp, CheckCircle } from "lucide-react";

export default function MPesaPaymentGuide() {
  const [open, setOpen] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  if (dismissed) return null;

  return (
    <Collapsible open={open} onOpenChange={setOpen} className="mb-4">
      <CollapsibleTrigger asChild>
        <button
          className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg text-left transition-colors ${
            open
              ? "bg-emerald-50 border border-emerald-200"
              : "bg-emerald-600 text-white hover:bg-emerald-700"
          }`}
        >
          <Smartphone className="w-5 h-5 flex-shrink-0" />
          <span className="text-sm font-medium flex-1">
            {open
              ? "How to Pay with M-Pesa Virtual Card"
              : "Don't have a bank card? Learn how to pay with M-Pesa"}
          </span>
          {open ? (
            <ChevronUp className="w-4 h-4 flex-shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 flex-shrink-0" />
          )}
        </button>
      </CollapsibleTrigger>
      <CollapsibleContent className="mt-2">
        <div className="rounded-lg border border-emerald-200 bg-white p-5 space-y-5">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-full bg-emerald-600 text-white flex items-center justify-center text-sm font-bold flex-shrink-0">
              1
            </div>
            <div>
              <div className="font-semibold text-sm">
                Get your M-Pesa Virtual Card
              </div>
              <ul className="mt-1 space-y-1 text-sm text-muted-foreground">
                <li className="flex items-start gap-2">
                  <span className="text-emerald-600 mt-0.5">•</span>
                  <span>
                    Open <strong>M-Pesa</strong> app on your phone
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-emerald-600 mt-0.5">•</span>
                  <span>
                    Tap <strong>M-Pesa GlobalPay</strong>
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-emerald-600 mt-0.5">•</span>
                  <span>Activate your free virtual Visa card</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-emerald-600 mt-0.5">•</span>
                  <span>
                    You&apos;ll receive your{" "}
                    <strong>16-digit card number</strong>, expiry date, and CVV
                  </span>
                </li>
              </ul>
            </div>
          </div>

          <div className="flex items-start gap-2">
            <div className="w-8 h-8 rounded-full bg-emerald-600 text-white flex items-center justify-center text-sm font-bold flex-shrink-0 mt-0.5">
              2
            </div>
            <div>
              <div className="font-semibold text-sm">
                Enter card details below
              </div>
              <ul className="mt-1 space-y-1 text-sm text-muted-foreground">
                <li className="flex items-start gap-2">
                  <span className="text-emerald-600 mt-0.5">•</span>
                  <span>
                    Fill in your 16-digit card number, expiry, and CVV in the
                    card form below
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-emerald-600 mt-0.5">•</span>
                  <span>
                    Tap <strong>Authorize Payment</strong> to confirm
                  </span>
                </li>
              </ul>
            </div>
          </div>

          <div className="flex items-start gap-2">
            <div className="w-8 h-8 rounded-full bg-emerald-600 text-white flex items-center justify-center text-sm font-bold flex-shrink-0 mt-0.5">
              3
            </div>
            <div>
              <div className="font-semibold text-sm">You&apos;re all set!</div>
              <ul className="mt-1 space-y-1 text-sm text-muted-foreground">
                <li className="flex items-start gap-2">
                  <span className="text-emerald-600 mt-0.5">•</span>
                  <span>
                    The amount is deducted from your M-Pesa balance, not a bank
                    account
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-emerald-600 mt-0.5">•</span>
                  <span>You&apos;ll receive an M-Pesa SMS confirmation</span>
                </li>
              </ul>
            </div>
          </div>

          <div className="flex gap-2 pt-2">
            <Button
              size="sm"
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
              onClick={() => {
                setOpen(false);
                setDismissed(true);
              }}
            >
              <CheckCircle className="w-4 h-4 mr-1" />
              Got it
            </Button>
            <Button size="sm" variant="outline" onClick={() => setOpen(false)}>
              Minimize
            </Button>
          </div>
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}

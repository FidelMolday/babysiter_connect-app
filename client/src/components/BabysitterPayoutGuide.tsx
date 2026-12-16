import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import {
  Banknote,
  FileText,
  Clock,
  CheckCircle2,
  ExternalLink,
  ShieldCheck,
  ArrowLeft,
} from "lucide-react";

const steps = [
  {
    number: 1,
    icon: Banknote,
    title: "Have your bank details ready",
    items: [
      "Your bank account number",
      "Your bank name (Co-operative Bank, Equity, KCB, or other local banks)",
      "Your branch name or branch code",
    ],
  },
  {
    number: 2,
    icon: FileText,
    title: "Complete the verification form",
    items: [
      "You will be taken to a secure Stripe form",
      "Fill in your full name as it appears on your ID",
      "Enter your ID number and date of birth",
      "Enter your bank account details from Step 1",
    ],
  },
  {
    number: 3,
    icon: Clock,
    title: "Wait for verification",
    items: [
      "Verification usually takes a few minutes",
      "Can take up to 24 hours in some cases",
      "You will receive a notification once your account is active",
    ],
  },
  {
    number: 4,
    icon: CheckCircle2,
    title: "Receive your earnings",
    items: [
      "Once verified, your earnings are sent directly to your bank account",
      "Payouts happen automatically after each completed session",
    ],
  },
];

interface BabysitterPayoutGuideProps {
  onContinue: () => void;
  onBack?: () => void;
  loading?: boolean;
}

export default function BabysitterPayoutGuide({
  onContinue,
  onBack,
  loading,
}: BabysitterPayoutGuideProps) {
  return (
    <Card className="border-emerald-200">
      <CardHeader className="pb-3">
        <div className="flex items-center gap-2">
          {onBack && (
            <button
              onClick={onBack}
              className="p-1 -ml-1 rounded-md hover:bg-muted transition-colors"
              aria-label="Go back"
            >
              <ArrowLeft className="w-4 h-4 text-muted-foreground" />
            </button>
          )}
          <div>
            <CardTitle className="text-lg flex items-center gap-2">
              <Banknote className="w-5 h-5 text-emerald-600" />
              Set Up Bank Transfer Payouts
            </CardTitle>
            <CardDescription className="mt-1">
              Follow these steps to receive payments directly to your Kenyan
              bank account via Stripe Connect.
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {steps.map(step => {
          const Icon = step.icon;
          return (
            <div
              key={step.number}
              className="flex gap-3 p-3 rounded-lg bg-muted/30 border border-border"
            >
              <div className="flex flex-col items-center">
                <div className="w-8 h-8 rounded-full bg-emerald-600 text-white flex items-center justify-center text-sm font-bold flex-shrink-0">
                  {step.number}
                </div>
                {step.number < steps.length && (
                  <div className="w-px flex-1 bg-emerald-200 mt-1" />
                )}
              </div>
              <div className="flex-1 min-w-0 pb-1">
                <div className="flex items-center gap-2 mb-1">
                  <Icon className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                  <span className="font-semibold text-sm">{step.title}</span>
                </div>
                <ul className="space-y-1">
                  {step.items.map((item, i) => (
                    <li
                      key={i}
                      className="text-sm text-muted-foreground flex items-start gap-2"
                    >
                      <span className="text-emerald-600 mt-1.5">•</span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          );
        })}

        <div className="pt-2 space-y-3">
          <Button
            className="w-full gap-2"
            onClick={onContinue}
            disabled={loading}
          >
            {loading ? "Redirecting to Stripe..." : "Continue to Setup"}
            <ExternalLink className="w-4 h-4" />
          </Button>

          <div className="flex items-start gap-2 text-xs text-muted-foreground">
            <ShieldCheck className="w-4 h-4 flex-shrink-0 mt-0.5 text-emerald-600" />
            <span>
              Your bank details are secured by Stripe — we never store them
              directly.
            </span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

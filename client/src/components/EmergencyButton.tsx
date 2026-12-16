import { useState, useCallback, useEffect } from "react";
import { Button } from "./ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "./ui/dialog";
import { AlertTriangleIcon, ShieldAlertIcon, Loader2Icon } from "lucide-react";

interface EmergencyButtonProps {
  bookingId: number;
  onSendAlert: () => Promise<void>;
}

export function EmergencyButton({
  bookingId,
  onSendAlert,
}: EmergencyButtonProps) {
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [cooldownUntil, setCooldownUntil] = useState<number | null>(null);
  const [cooldownRemaining, setCooldownRemaining] = useState(0);

  useEffect(() => {
    if (!cooldownUntil) return;
    const interval = setInterval(() => {
      const remaining = Math.max(
        0,
        Math.ceil((cooldownUntil - Date.now()) / 1000)
      );
      setCooldownRemaining(remaining);
      if (remaining <= 0) {
        setCooldownUntil(null);
        setCooldownRemaining(0);
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [cooldownUntil]);

  const handleConfirm = useCallback(async () => {
    setLoading(true);
    try {
      await onSendAlert();
      setCooldownUntil(Date.now() + 5 * 60 * 1000);
      setCooldownRemaining(300);
    } catch (e) {
      // error handled by caller
    } finally {
      setLoading(false);
      setShowConfirm(false);
    }
  }, [onSendAlert]);

  const isOnCooldown = cooldownUntil !== null && cooldownRemaining > 0;

  return (
    <>
      <Button
        variant="destructive"
        size="lg"
        className="w-full gap-2 bg-[#E53E3E] hover:bg-[#E53E3E]/90 text-white font-bold text-base h-14"
        onClick={() => setShowConfirm(true)}
        disabled={isOnCooldown || loading}
      >
        <ShieldAlertIcon className="size-6" />
        {isOnCooldown ? `Cooldown ${cooldownRemaining}s` : "Emergency Alert"}
      </Button>

      <Dialog open={showConfirm} onOpenChange={setShowConfirm}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangleIcon className="size-5" />
              Send Emergency Alert?
            </DialogTitle>
            <DialogDescription className="pt-2">
              Are you sure you want to send an emergency alert to the parent?
              This will notify them immediately.
            </DialogDescription>
          </DialogHeader>
          <div className="flex gap-3 justify-end mt-2">
            <Button
              variant="outline"
              onClick={() => setShowConfirm(false)}
              disabled={loading}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleConfirm}
              disabled={loading}
              className="gap-2"
            >
              {loading && <Loader2Icon className="size-4 animate-spin" />}
              {loading ? "Sending..." : "Yes, Send Alert"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

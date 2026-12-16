import { useState, useCallback } from "react";
import { Button } from "./ui/button";
import { cn } from "@/lib/utils";
import { XIcon, DeleteIcon } from "lucide-react";

interface PinEntryProps {
  onSubmit: (pin: string) => void;
  onCancel: () => void;
  error?: string;
  locked?: boolean;
  lockedSeconds?: number;
  loading?: boolean;
}

export function PinEntry({
  onSubmit,
  onCancel,
  error,
  locked,
  lockedSeconds,
  loading,
}: PinEntryProps) {
  const [pin, setPin] = useState("");

  const handleDigit = useCallback(
    (digit: string) => {
      if (pin.length < 6) {
        setPin(prev => prev + digit);
      }
    },
    [pin]
  );

  const handleDelete = useCallback(() => {
    setPin(prev => prev.slice(0, -1));
  }, []);

  const handleClear = useCallback(() => {
    setPin("");
  }, []);

  const handleSubmit = useCallback(() => {
    if (pin.length >= 4) {
      onSubmit(pin);
    }
  }, [pin, onSubmit]);

  const digits = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", ""];

  return (
    <div className="flex flex-col items-center gap-4 p-4">
      <h3 className="text-lg font-semibold">Enter Session PIN</h3>

      {/* PIN dots display */}
      <div className="flex gap-2 my-2">
        {Array.from({ length: 6 }).map((_, i) => (
          <div
            key={i}
            className={cn(
              "w-4 h-4 rounded-full border-2 transition-all",
              i < pin.length
                ? "bg-primary border-primary"
                : "bg-transparent border-muted-foreground"
            )}
          />
        ))}
      </div>

      {error && <p className="text-sm text-destructive">{error}</p>}

      {locked && (
        <p className="text-sm text-destructive font-medium">
          PIN locked. Try again in {lockedSeconds}s
        </p>
      )}

      {/* Number pad */}
      <div className="grid grid-cols-3 gap-3 max-w-[240px]">
        {digits.map((digit, i) => {
          if (!digit) {
            return <div key={`empty-${i}`} className="w-16 h-16" />;
          }
          return (
            <button
              key={digit}
              onClick={() => handleDigit(digit)}
              disabled={locked || loading}
              className={cn(
                "w-16 h-16 rounded-full text-2xl font-semibold",
                "bg-secondary hover:bg-secondary/80",
                "disabled:opacity-50 disabled:cursor-not-allowed",
                "transition-colors"
              )}
            >
              {digit}
            </button>
          );
        })}
      </div>

      {/* Action buttons */}
      <div className="flex gap-4 mt-2">
        <Button variant="outline" onClick={onCancel} disabled={loading}>
          Cancel
        </Button>
        <Button
          onClick={handleSubmit}
          disabled={pin.length < 4 || locked || loading}
        >
          {loading ? "Verifying..." : "Submit"}
        </Button>
      </div>

      {/* Clear/Delete */}
      <div className="flex gap-4 text-sm text-muted-foreground">
        <button
          onClick={handleClear}
          className="hover:text-foreground transition-colors"
        >
          Clear
        </button>
        {pin.length > 0 && (
          <button
            onClick={handleDelete}
            className="hover:text-foreground transition-colors flex items-center gap-1"
          >
            <DeleteIcon className="size-3" /> Delete
          </button>
        )}
      </div>
    </div>
  );
}

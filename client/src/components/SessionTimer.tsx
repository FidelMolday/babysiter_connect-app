import { useState, useEffect } from "react";
import { cn } from "@/lib/utils";

interface SessionTimerProps {
  checkedInAt: string;
  className?: string;
}

export function SessionTimer({ checkedInAt, className }: SessionTimerProps) {
  const [elapsed, setElapsed] = useState("0m");

  useEffect(() => {
    const update = () => {
      const start = new Date(checkedInAt + "Z").getTime();
      const now = Date.now();
      const diffMs = now - start;
      const totalMinutes = Math.floor(diffMs / 60000);
      const hours = Math.floor(totalMinutes / 60);
      const mins = totalMinutes % 60;
      setElapsed(hours > 0 ? `${hours}h ${mins}m` : `${mins}m`);
    };
    update();
    const interval = setInterval(update, 30000);
    return () => clearInterval(interval);
  }, [checkedInAt]);

  return (
    <span className={cn("tabular-nums font-mono font-bold text-lg", className)}>
      {elapsed}
    </span>
  );
}

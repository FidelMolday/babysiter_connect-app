import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Trash2, Plus } from "lucide-react";

export default function BlockDateForm() {
  const { isAuthenticated } = useAuth();
  const [blockDate, setBlockDate] = useState("");
  const [blockReason, setBlockReason] = useState("");

  const { data: blockedDates } = trpc.babysitters.getBlockedDates.useQuery(
    undefined,
    { enabled: isAuthenticated }
  );
  const utils = trpc.useUtils();

  const blockDateMutation = trpc.babysitters.blockDate.useMutation({
    onSuccess: () => {
      toast.success("Date blocked");
      utils.babysitters.getBlockedDates.invalidate();
      setBlockDate("");
      setBlockReason("");
    },
    onError: err => toast.error(err.message),
  });

  const unblockDate = trpc.babysitters.unblockDate.useMutation({
    onSuccess: () => {
      utils.babysitters.getBlockedDates.invalidate();
      toast.success("Date unblocked");
    },
  });

  const handleBlockDate = () => {
    if (!blockDate) {
      toast.error("Select a date");
      return;
    }
    blockDateMutation.mutate({ date: blockDate, reason: blockReason });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <Trash2 className="w-5 h-5 text-red-500" />
          Block Specific Dates
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-muted-foreground">
          Block specific dates when you're unavailable (vacation, appointments,
          etc.)
        </p>
        <div className="flex flex-col sm:flex-row gap-3">
          <Input
            type="date"
            value={blockDate}
            onChange={e => setBlockDate(e.target.value)}
            min={new Date().toISOString().split("T")[0]}
            className="flex-1"
          />
          <Input
            placeholder="Reason (optional)"
            value={blockReason}
            onChange={e => setBlockReason(e.target.value)}
            className="flex-1"
          />
          <Button
            size="sm"
            className="gap-1.5 w-full sm:w-auto"
            onClick={handleBlockDate}
            disabled={blockDateMutation.isPending || !blockDate}
          >
            <Plus className="w-4 h-4" />
            Block
          </Button>
        </div>

        {blockedDates && blockedDates.length > 0 && (
          <div className="space-y-2">
            <Label className="text-sm">Blocked Dates</Label>
            {blockedDates.map((bd: any) => (
              <div
                key={bd.id}
                className="flex items-center justify-between p-3 rounded-lg bg-red-50 border border-red-100"
              >
                <div>
                  <div className="font-medium text-sm">
                    {new Date(bd.blockedDate || bd.date).toLocaleDateString(
                      "en-US",
                      {
                        weekday: "short",
                        month: "short",
                        day: "numeric",
                      }
                    )}
                  </div>
                  {bd.reason && (
                    <div className="text-xs text-muted-foreground">
                      {bd.reason}
                    </div>
                  )}
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-red-600 hover:bg-red-100"
                  onClick={() => unblockDate.mutate({ id: bd.id })}
                >
                  <Trash2 className="w-4 h-4" />
                </Button>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

import { useState, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Calendar as CalendarIcon, Clock, Trash2, Plus } from "lucide-react";
import { trpc } from "@/lib/trpc";

const DAYS = [
  { id: 0, name: "Sunday", short: "Sun" },
  { id: 1, name: "Monday", short: "Mon" },
  { id: 2, name: "Tuesday", short: "Tue" },
  { id: 3, name: "Wednesday", short: "Wed" },
  { id: 4, name: "Thursday", short: "Thu" },
  { id: 5, name: "Friday", short: "Fri" },
  { id: 6, name: "Saturday", short: "Sat" },
];

export default function AvailabilityCalendar() {
  const utils = trpc.useUtils();
  const { data: availability } = trpc.babysitters.getAvailability.useQuery();

  const [view, setView] = useState<"week" | "day">("week");
  const [selectedDays, setSelectedDays] = useState<number[]>([]);
  const [startTime, setStartTime] = useState("08:00");
  const [endTime, setEndTime] = useState("20:00");

  const setAvailability = trpc.babysitters.setAvailability.useMutation({
    onSuccess: () => {
      toast.success("Availability updated!");
      utils.babysitters.getAvailability.invalidate();
      setSelectedDays([]);
    },
    onError: err => toast.error(err.message),
  });

  const toggleDay = (dayId: number) => {
    setSelectedDays(prev =>
      prev.includes(dayId) ? prev.filter(d => d !== dayId) : [...prev, dayId]
    );
  };

  const handleSaveAvailability = () => {
    if (selectedDays.length === 0) {
      toast.error("Select at least one day from the calendar");
      return;
    }

    const slots = selectedDays.map(day => ({
      dayOfWeek: DAYS.find(d => d.id === day)?.name || "",
      startTime,
      endTime,
      isAvailable: true,
    }));

    setAvailability.mutate({ slots });
  };

  // Get current availability for display
  const availabilityByDay = useMemo(() => {
    if (!availability) return new Map<number, any>();
    const map = new Map<number, any>();
    availability.forEach((slot: any) => {
      if (slot.dayOfWeek !== null && slot.dayOfWeek !== undefined) {
        map.set(slot.dayOfWeek, slot);
      }
    });
    return map;
  }, [availability]);

  return (
    <Card className="mb-6">
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <CalendarIcon className="w-5 h-5 text-primary" />
          Weekly Availability Calendar
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          {/* Time Settings */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Label>Start Time</Label>
              <Input
                type="time"
                value={startTime}
                onChange={e => setStartTime(e.target.value)}
                className="mt-1"
              />
            </div>
            <div>
              <Label>End Time</Label>
              <Input
                type="time"
                value={endTime}
                onChange={e => setEndTime(e.target.value)}
                className="mt-1"
              />
            </div>
          </div>

          {/* Legend */}
          <div className="flex gap-4 text-sm">
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 bg-blue-500 rounded" />
              <span className="text-muted-foreground">Available</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 bg-gray-200 rounded" />
              <span className="text-muted-foreground">Not Set</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 bg-green-500 rounded" />
              <span className="text-muted-foreground">Selected</span>
            </div>
          </div>

          {/* Weekly Grid */}
          <div className="border rounded-lg overflow-hidden">
            <div className="grid grid-cols-7 bg-muted/50">
              {DAYS.map(day => {
                const isSelected = selectedDays.includes(day.id);
                const hasAvailability = availabilityByDay.has(day.id);
                const availSlot = availabilityByDay.get(day.id);

                return (
                  <div
                    key={day.id}
                    className={`
                      p-2 sm:p-3 text-center cursor-pointer transition-colors border-r last:border-r-0
                      ${isSelected ? "bg-green-100 hover:bg-green-200" : hasAvailability ? "bg-blue-50 hover:bg-blue-100" : "hover:bg-muted/50"}
                    `}
                    onClick={() => toggleDay(day.id)}
                  >
                    <div className="font-medium text-sm">{day.short}</div>
                    {hasAvailability && availSlot && (
                      <Badge className="mt-1 bg-blue-100 text-blue-800 text-xs">
                        {availSlot.startTime}-{availSlot.endTime}
                      </Badge>
                    )}
                    {isSelected && !hasAvailability && (
                      <Badge className="mt-1 bg-green-100 text-green-800 text-xs">
                        Selected
                      </Badge>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Selected Days Display */}
          {selectedDays.length > 0 && (
            <div className="flex flex-wrap gap-2">
              <span className="text-sm text-muted-foreground">Selected:</span>
              {selectedDays.map(dayId => (
                <Badge key={dayId} variant="secondary">
                  {DAYS.find(d => d.id === dayId)?.name}
                </Badge>
              ))}
            </div>
          )}

          <Button
            onClick={handleSaveAvailability}
            disabled={setAvailability.isPending || selectedDays.length === 0}
            className="w-full"
          >
            {setAvailability.isPending
              ? "Saving..."
              : `Save Availability for ${selectedDays.length} day${selectedDays.length !== 1 ? "s" : ""}`}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

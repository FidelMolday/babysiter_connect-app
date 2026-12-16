import { useState } from "react";
import DashboardLayout from "@/components/DashboardLayout";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Calendar as CalendarIcon, Clock, Plus, Trash2 } from "lucide-react";
import AvailabilityCalendar from "@/components/AvailabilityCalendar";
import BlockDateForm from "@/components/BlockDateForm";

export default function BabysitterAvailability() {
  const { isAuthenticated } = useAuth();
  const utils = trpc.useUtils();

  return (
    <DashboardLayout role="babysitter">
      <div className="container py-8 max-w-4xl">
        <h1 className="text-2xl font-bold mb-6 flex items-center gap-2">
          <CalendarIcon className="w-6 h-6 text-primary" />
          Manage Availability
        </h1>
        <div className="space-y-6">
          {/* Calendar for Weekly Availability */}
          <AvailabilityCalendar />

          {/* Block Specific Dates */}
          <BlockDateForm />
        </div>
      </div>
    </DashboardLayout>
  );
}

import { useState, useMemo } from "react";
import AdminLayout from "@/components/AdminLayout";
import { trpc } from "@/lib/trpc";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Empty,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import BookingsTable from "@/components/BookingsTable";
import BookingDetailPanel from "@/components/BookingDetailPanel";
import { Calendar, RefreshCw, Search, Inbox } from "lucide-react";
import SEOHead from "@/components/SEOHead";

export default function AdminBookings() {
  const [selectedBooking, setSelectedBooking] = useState<any>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const utils = trpc.useUtils();

  const { data, isLoading } = trpc.admin.listBookings.useQuery();
  const allBookings = data?.data ?? [];
  const total = data?.total ?? 0;

  const bookingsByTab = useMemo(() => {
    const filtered = searchQuery
      ? allBookings.filter((b: any) => {
          const q = searchQuery.toLowerCase();
          return (
            String(b.id).includes(q) ||
            b.parent?.name?.toLowerCase().includes(q) ||
            b.parent?.email?.toLowerCase().includes(q) ||
            b.babysitter?.name?.toLowerCase().includes(q) ||
            b.babysitter?.email?.toLowerCase().includes(q)
          );
        })
      : allBookings;

    return {
      all: filtered,
      active: filtered.filter(
        (b: any) => b.status === "pending" || b.status === "confirmed"
      ),
      completed: filtered.filter((b: any) => b.status === "completed"),
      disputed: filtered.filter(
        (b: any) => b.status === "disputed" || b.status === "refunded"
      ),
      cancelled: filtered.filter((b: any) => b.status === "cancelled"),
    };
  }, [allBookings, searchQuery]);

  const handleView = (booking: any) => {
    setSelectedBooking(booking);
    setSheetOpen(true);
  };

  const refresh = () => {
    utils.admin.listBookings.invalidate();
  };

  const tableSkeleton = (
    <div className="space-y-2">
      {[1, 2, 3, 4, 5].map(i => (
        <Skeleton key={i} className="h-12 w-full rounded-lg" />
      ))}
    </div>
  );

  const emptyState = (label: string) => (
    <Empty>
      <EmptyMedia variant="icon">
        <Inbox className="size-6" />
      </EmptyMedia>
      <EmptyHeader>
        <EmptyTitle>No {label} bookings</EmptyTitle>
      </EmptyHeader>
    </Empty>
  );

  const tabContent = (key: string, bookings: any[], label: string) => (
    <TabsContent value={key} className="mt-4">
      {isLoading ? (
        tableSkeleton
      ) : bookings.length === 0 ? (
        emptyState(label)
      ) : (
        <div className="rounded-lg border">
          <BookingsTable bookings={bookings} onView={handleView} />
        </div>
      )}
    </TabsContent>
  );

  return (
    <AdminLayout>
      <SEOHead noindex />
      <div>
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Calendar className="w-6 h-6 text-primary" />
            Bookings
          </h1>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                placeholder="Search by name, email, ID..."
                className="w-56 pl-8 h-9 text-sm"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
              />
            </div>
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={refresh}
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh
            </Button>
          </div>
        </div>

        <Tabs defaultValue="all">
          <div className="flex items-center justify-between">
            <TabsList>
              <TabsTrigger value="all">
                All ({bookingsByTab.all.length})
              </TabsTrigger>
              <TabsTrigger value="active">
                Active ({bookingsByTab.active.length})
              </TabsTrigger>
              <TabsTrigger value="completed">
                Completed ({bookingsByTab.completed.length})
              </TabsTrigger>
              <TabsTrigger value="disputed">
                Disputed ({bookingsByTab.disputed.length})
              </TabsTrigger>
              <TabsTrigger value="cancelled">
                Cancelled ({bookingsByTab.cancelled.length})
              </TabsTrigger>
            </TabsList>
            <span className="text-xs text-muted-foreground">
              {total} total booking{total !== 1 ? "s" : ""}
            </span>
          </div>

          {tabContent("all", bookingsByTab.all, "")}
          {tabContent("active", bookingsByTab.active, "active")}
          {tabContent("completed", bookingsByTab.completed, "completed")}
          {tabContent("disputed", bookingsByTab.disputed, "disputed")}
          {tabContent("cancelled", bookingsByTab.cancelled, "cancelled")}
        </Tabs>
      </div>

      <BookingDetailPanel
        booking={selectedBooking}
        open={sheetOpen}
        onOpenChange={open => {
          setSheetOpen(open);
          if (!open) setSelectedBooking(null);
        }}
        onStatusChange={refresh}
      />
    </AdminLayout>
  );
}

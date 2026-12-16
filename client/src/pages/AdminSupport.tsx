import { useState, useMemo } from "react";
import AdminLayout from "@/components/AdminLayout";
import { trpc } from "@/lib/trpc";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Empty,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import TicketsTable from "@/components/TicketsTable";
import TicketDetailPanel from "@/components/TicketDetailPanel";
import { LifeBuoy, RefreshCw, TicketCheck, Inbox } from "lucide-react";
import SEOHead from "@/components/SEOHead";

export default function AdminSupport() {
  const [selectedTicket, setSelectedTicket] = useState<any>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const utils = trpc.useUtils();

  const { data: allTickets = [], isLoading: loadingAll } =
    trpc.admin.listSupportTickets.useQuery();
  const { data: staleTickets = [], isLoading: loadingStale } =
    trpc.admin.listStaleTickets.useQuery();

  const staleIds = useMemo(
    () => new Set(staleTickets.map((t: any) => t.id)),
    [staleTickets]
  );

  const ticketsByTab = useMemo(
    () => ({
      all: allTickets,
      open: allTickets.filter(
        (t: any) =>
          (t.status === "open" || t.status === "in_progress") &&
          !staleIds.has(t.id)
      ),
      overdue: staleTickets,
      closed: allTickets.filter(
        (t: any) => t.status === "resolved" || t.status === "closed"
      ),
    }),
    [allTickets, staleTickets, staleIds]
  );

  const handleView = (ticket: any) => {
    setSelectedTicket(ticket);
    setSheetOpen(true);
  };

  const refresh = () => {
    utils.admin.listSupportTickets.invalidate();
    utils.admin.listStaleTickets.invalidate();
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
        <EmptyTitle>No {label} tickets</EmptyTitle>
      </EmptyHeader>
    </Empty>
  );

  const tabContent = (
    key: string,
    tickets: any[],
    loading: boolean,
    label: string
  ) => (
    <TabsContent value={key} className="mt-4">
      {loading ? (
        tableSkeleton
      ) : tickets.length === 0 ? (
        emptyState(label)
      ) : (
        <div className="rounded-lg border">
          <TicketsTable tickets={tickets} onView={handleView} />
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
            <LifeBuoy className="w-6 h-6 text-primary" />
            Support Tickets
          </h1>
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

        <Tabs defaultValue="all">
          <TabsList>
            <TabsTrigger value="all">All ({allTickets.length})</TabsTrigger>
            <TabsTrigger value="open">
              Open ({ticketsByTab.open.length})
            </TabsTrigger>
            <TabsTrigger value="overdue">
              Overdue ({ticketsByTab.overdue.length})
            </TabsTrigger>
            <TabsTrigger value="closed">
              Closed ({ticketsByTab.closed.length})
            </TabsTrigger>
          </TabsList>

          {tabContent("all", ticketsByTab.all, loadingAll, "support")}
          {tabContent("open", ticketsByTab.open, loadingAll, "open")}
          {tabContent("overdue", ticketsByTab.overdue, loadingStale, "overdue")}
          {tabContent("closed", ticketsByTab.closed, loadingAll, "closed")}
        </Tabs>
      </div>

      <TicketDetailPanel
        ticket={selectedTicket}
        open={sheetOpen}
        onOpenChange={open => {
          setSheetOpen(open);
          if (!open) setSelectedTicket(null);
        }}
        onStatusChange={refresh}
      />
    </AdminLayout>
  );
}

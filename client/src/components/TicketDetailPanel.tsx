import { useState, useEffect } from "react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Spinner } from "@/components/ui/spinner";
import SupportChat from "@/components/SupportChat";
import { trpc } from "@/lib/trpc";
import { CheckCircle, XCircle, RotateCcw, User } from "lucide-react";
import { toast } from "sonner";

const STATUS_STYLES: Record<string, string> = {
  open: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400",
  in_progress:
    "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400",
  resolved:
    "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-400",
  closed: "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400",
};

interface Ticket {
  id: number;
  subject: string;
  description?: string;
  status: string;
  createdAt: string;
  updatedAt: string;
  imageUrl?: string | null;
  user?: { id: number; name?: string | null; email?: string | null };
}

interface TicketDetailPanelProps {
  ticket: Ticket | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onStatusChange?: () => void;
}

export default function TicketDetailPanel({
  ticket,
  open,
  onOpenChange,
  onStatusChange,
}: TicketDetailPanelProps) {
  const [localStatus, setLocalStatus] = useState(ticket?.status ?? "");

  useEffect(() => {
    setLocalStatus(ticket?.status ?? "");
  }, [ticket?.status]);

  const updateStatus = trpc.admin.updateTicketStatus.useMutation({
    onSuccess: () => {
      toast.success(`Ticket marked as ${localStatus.replace("_", " ")}`);
      onStatusChange?.();
    },
    onError: err => toast.error(err.message),
  });

  const handleStatusChange = (
    newStatus: "open" | "in_progress" | "resolved" | "closed"
  ) => {
    if (!ticket) return;
    setLocalStatus(newStatus);
    updateStatus.mutate({ ticketId: ticket.id, status: newStatus });
  };

  const isPending = updateStatus.isPending;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="sm:max-w-[540px] p-0 flex flex-col">
        {ticket ? (
          <>
            <SheetHeader className="p-5 pb-0">
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <SheetTitle className="text-base flex items-center gap-2">
                    <span className="truncate">{ticket.subject}</span>
                    <Badge
                      className={`text-[10px] font-medium flex-shrink-0 ${STATUS_STYLES[localStatus] ?? "bg-gray-100 text-gray-800"}`}
                    >
                      {localStatus.replace("_", " ")}
                    </Badge>
                  </SheetTitle>
                  <SheetDescription className="mt-1.5 flex items-center gap-3 text-xs">
                    <span className="flex items-center gap-1">
                      <User className="w-3 h-3" />
                      {ticket.user?.name ?? ticket.user?.email ?? "Unknown"}
                    </span>
                    <span>Ticket #{ticket.id}</span>
                    <span>
                      {new Date(ticket.createdAt).toLocaleDateString()}
                    </span>
                  </SheetDescription>
                </div>
              </div>
              {ticket.description && (
                <p className="text-sm text-muted-foreground mt-3 line-clamp-3 bg-muted/50 rounded-lg p-3">
                  {ticket.description}
                </p>
              )}
              {ticket.imageUrl && (
                <a
                  href={ticket.imageUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-2 block"
                >
                  <img
                    src={ticket.imageUrl}
                    alt="Attached"
                    className="h-24 w-auto rounded-lg border border-border object-cover"
                  />
                </a>
              )}
            </SheetHeader>

            <div className="px-5 py-3 flex items-center gap-2 border-b">
              {(localStatus === "open" || localStatus === "in_progress") && (
                <Button
                  size="sm"
                  variant="default"
                  className="gap-1.5"
                  onClick={() => handleStatusChange("resolved")}
                  disabled={isPending}
                >
                  {isPending ? (
                    <Spinner className="w-3.5 h-3.5" />
                  ) : (
                    <CheckCircle className="w-3.5 h-3.5" />
                  )}
                  Resolved
                </Button>
              )}
              {(localStatus === "open" ||
                localStatus === "in_progress" ||
                localStatus === "resolved") && (
                <Button
                  size="sm"
                  variant="outline"
                  className="gap-1.5 text-muted-foreground"
                  onClick={() => handleStatusChange("closed")}
                  disabled={isPending}
                >
                  {isPending ? (
                    <Spinner className="w-3.5 h-3.5" />
                  ) : (
                    <XCircle className="w-3.5 h-3.5" />
                  )}
                  Close
                </Button>
              )}
              {(localStatus === "resolved" || localStatus === "closed") && (
                <Button
                  size="sm"
                  variant="outline"
                  className="gap-1.5"
                  onClick={() => handleStatusChange("open")}
                  disabled={isPending}
                >
                  {isPending ? (
                    <Spinner className="w-3.5 h-3.5" />
                  ) : (
                    <RotateCcw className="w-3.5 h-3.5" />
                  )}
                  Reopen
                </Button>
              )}
            </div>

            <div className="flex-1 overflow-hidden">
              <SupportChat ticketId={ticket.id} />
            </div>
          </>
        ) : (
          <div className="flex items-center justify-center h-full text-muted-foreground text-sm">
            Select a ticket to view details
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}

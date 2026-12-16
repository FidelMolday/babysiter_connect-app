import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Eye } from "lucide-react";

const STATUS_STYLES: Record<string, string> = {
  open: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400",
  in_progress:
    "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400",
  resolved:
    "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-400",
  closed: "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400",
};

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(dateStr).toLocaleDateString();
}

interface Ticket {
  id: number;
  subject: string;
  status: string;
  createdAt: string;
  updatedAt: string;
  messageCount?: number;
  user?: { id: number; name?: string | null; email?: string | null };
}

interface TicketsTableProps {
  tickets: Ticket[];
  onView: (ticket: Ticket) => void;
}

export default function TicketsTable({ tickets, onView }: TicketsTableProps) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className="w-16">#</TableHead>
          <TableHead className="min-w-[200px]">Subject</TableHead>
          <TableHead className="w-40">User</TableHead>
          <TableHead className="w-28">Status</TableHead>
          <TableHead className="w-16 text-center">Msgs</TableHead>
          <TableHead className="w-24">Created</TableHead>
          <TableHead className="w-20 text-right">Action</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {tickets.map(ticket => (
          <TableRow
            key={ticket.id}
            className="cursor-pointer group"
            onClick={() => onView(ticket)}
          >
            <TableCell className="text-muted-foreground font-mono text-xs">
              #{ticket.id}
            </TableCell>
            <TableCell className="font-medium truncate max-w-[300px]">
              {ticket.subject}
            </TableCell>
            <TableCell className="text-muted-foreground text-sm">
              {ticket.user?.name ?? ticket.user?.email ?? "—"}
            </TableCell>
            <TableCell>
              <Badge
                className={`text-[11px] font-medium ${STATUS_STYLES[ticket.status] ?? "bg-gray-100 text-gray-800"}`}
              >
                {ticket.status.replace("_", " ")}
              </Badge>
            </TableCell>
            <TableCell className="text-center text-sm text-muted-foreground">
              {ticket.messageCount ?? "—"}
            </TableCell>
            <TableCell className="text-sm text-muted-foreground whitespace-nowrap">
              {timeAgo(ticket.createdAt)}
            </TableCell>
            <TableCell className="text-right">
              <Button
                size="sm"
                variant="ghost"
                className="gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity"
                onClick={e => {
                  e.stopPropagation();
                  onView(ticket);
                }}
              >
                <Eye className="w-3.5 h-3.5" />
                View
              </Button>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

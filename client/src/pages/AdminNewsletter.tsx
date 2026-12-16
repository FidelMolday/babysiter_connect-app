import { useState } from "react";
import AdminLayout from "@/components/AdminLayout";
import SEOHead from "@/components/SEOHead";
import { trpc } from "@/lib/trpc";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Mail, Download, Users, Send } from "lucide-react";
import { toast } from "sonner";

export default function AdminNewsletter() {
  const {
    data: subscribers,
    isLoading,
    refetch,
  } = trpc.newsletter.list.useQuery();
  const sendMutation = trpc.newsletter.send.useMutation({
    onSuccess: data => {
      toast.success(`Newsletter sent to ${data.sent} subscribers`);
      setShowSend(false);
      setSubject("");
      setHtml("");
    },
    onError: err => {
      toast.error(err.message || "Failed to send newsletter");
    },
  });

  const [showSend, setShowSend] = useState(false);
  const [subject, setSubject] = useState("");
  const [html, setHtml] = useState("");

  const exportCsv = () => {
    if (!subscribers) return;
    const rows = [["Email", "Subscribed At", "Status"]];
    for (const s of subscribers as any[]) {
      rows.push([
        s.email,
        s.subscribedAt,
        s.unsubscribedAt ? "Unsubscribed" : "Active",
      ]);
    }
    const csv = rows.map(r => r.map(c => `"${c}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "newsletter-subscribers.csv";
    a.click();
    URL.revokeObjectURL(url);
    toast.success("CSV exported");
  };

  const activeCount =
    subscribers?.filter((s: any) => !s.unsubscribedAt).length ?? 0;
  const totalCount = subscribers?.length ?? 0;

  return (
    <AdminLayout>
      <SEOHead noindex />
      <div className="container py-8 max-w-5xl">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-bold">Newsletter Subscribers</h1>
            <p className="text-muted-foreground text-sm mt-1">
              {activeCount} active / {totalCount} total
            </p>
          </div>
          <div className="flex gap-3">
            <Button variant="outline" onClick={() => refetch()}>
              <Users className="w-4 h-4 mr-2" />
              Refresh
            </Button>
            <Button onClick={exportCsv} disabled={!subscribers?.length}>
              <Download className="w-4 h-4 mr-2" />
              Export CSV
            </Button>
            <Button
              onClick={() => setShowSend(true)}
              disabled={activeCount === 0}
            >
              <Send className="w-4 h-4 mr-2" />
              Send Newsletter
            </Button>
          </div>
        </div>

        <Dialog open={showSend} onOpenChange={setShowSend}>
          <DialogContent className="sm:max-w-2xl">
            <DialogHeader>
              <DialogTitle>Send Newsletter</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div>
                <Label htmlFor="subject">Subject line</Label>
                <Input
                  id="subject"
                  value={subject}
                  onChange={e => setSubject(e.target.value)}
                  placeholder="e.g. New babysitters in your area"
                  maxLength={200}
                />
              </div>
              <div>
                <Label htmlFor="html">Email HTML</Label>
                <Textarea
                  id="html"
                  value={html}
                  onChange={e => setHtml(e.target.value)}
                  placeholder="<h1>Hello!</h1><p>Your newsletter content here...</p>"
                  rows={12}
                  className="font-mono text-sm"
                />
                <p className="text-xs text-muted-foreground mt-1">
                  This will be sent as HTML to {activeCount} active subscribers
                  via Resend.
                </p>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setShowSend(false)}>
                Cancel
              </Button>
              <Button
                onClick={() => sendMutation.mutate({ subject, html })}
                disabled={
                  !subject.trim() || !html.trim() || sendMutation.isPending
                }
              >
                {sendMutation.isPending
                  ? `Sending to ${activeCount} subscribers...`
                  : `Send to ${activeCount} subscribers`}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Mail className="w-4 h-4 text-primary" />
              All Subscribers
            </CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="space-y-3">
                {[1, 2, 3].map(i => (
                  <div
                    key={i}
                    className="h-12 bg-muted rounded-lg animate-pulse"
                  />
                ))}
              </div>
            ) : !subscribers?.length ? (
              <div className="text-center py-12 text-muted-foreground">
                <Mail className="w-10 h-10 mx-auto mb-3 opacity-30" />
                <p>No subscribers yet</p>
              </div>
            ) : (
              <div className="divide-y divide-border">
                <div className="grid grid-cols-[1fr_auto] gap-4 px-4 py-3 text-sm font-medium text-muted-foreground">
                  <span>Email</span>
                  <span>Status</span>
                </div>
                {subscribers.map((s: any) => (
                  <div
                    key={s.id}
                    className="grid grid-cols-[1fr_auto] gap-4 px-4 py-3 items-center hover:bg-muted/30 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Mail className="w-4 h-4 text-muted-foreground shrink-0" />
                      <span className="truncate text-sm">{s.email}</span>
                    </div>
                    <Badge
                      variant={s.unsubscribedAt ? "secondary" : "default"}
                      className="shrink-0"
                    >
                      {s.unsubscribedAt ? "Unsubscribed" : "Active"}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </AdminLayout>
  );
}

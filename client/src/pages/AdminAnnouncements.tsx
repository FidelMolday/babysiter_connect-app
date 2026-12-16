import { useState, useEffect, useCallback } from "react";
import { useLocation } from "wouter";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Separator } from "@/components/ui/separator";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import AdminLayout from "@/components/AdminLayout";
import { toast } from "sonner";
import {
  ArrowLeft,
  Send,
  Users,
  Mail,
  Search,
  X,
  Loader2,
  Megaphone,
} from "lucide-react";
import SEOHead from "@/components/SEOHead";

type TargetRole = "all" | "parent" | "babysitter" | "specific";

export default function AdminAnnouncements() {
  const { user, loading } = useAuth();
  const [, navigate] = useLocation();

  useEffect(() => {
    if (!loading && user?.role !== "admin") navigate("/");
  }, [user, loading, navigate]);

  const [targetRole, setTargetRole] = useState<TargetRole>("all");
  const [selectedUsers, setSelectedUsers] = useState<any[]>([]);
  const [userSearch, setUserSearch] = useState("");
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [sendEmail, setSendEmail] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [showUserDropdown, setShowUserDropdown] = useState(false);

  const userSearchQuery = trpc.admin.listUsers.useQuery(
    { search: userSearch || undefined, limit: 20 },
    { enabled: userSearch.length >= 1 }
  );

  const { data: recipients } = trpc.admin.getRecipientsCount.useQuery(
    {
      targetRole,
      userIds:
        targetRole === "specific"
          ? selectedUsers.map((u: any) => u.id)
          : undefined,
    },
    { enabled: targetRole !== "specific" || selectedUsers.length > 0 }
  );

  const sendAnnouncement = trpc.admin.sendAnnouncement.useMutation({
    onSuccess: data => {
      toast.success(
        `Sent to ${data.notificationCount} user(s)${data.emailCount > 0 ? ` (${data.emailCount} emails)` : ""}`
      );
      setTitle("");
      setMessage("");
      setSelectedUsers([]);
      setTargetRole("all");
      setSendEmail(false);
    },
    onError: err => toast.error(err.message),
  });

  const addUser = useCallback(
    (u: any) => {
      if (!selectedUsers.find((s: any) => s.id === u.id)) {
        setSelectedUsers(prev => [...prev, u]);
      }
      setUserSearch("");
      setShowUserDropdown(false);
    },
    [selectedUsers]
  );

  const removeUser = useCallback((id: number) => {
    setSelectedUsers(prev => prev.filter(u => u.id !== id));
  }, []);

  const handleSend = () => {
    sendAnnouncement.mutate({
      title,
      message,
      targetRole,
      userIds:
        targetRole === "specific"
          ? selectedUsers.map((u: any) => u.id)
          : undefined,
      sendEmail,
    });
    setShowConfirm(false);
  };

  if (loading || !user || user.role !== "admin") return null;

  return (
    <AdminLayout>
      <SEOHead noindex />
      <div className="container py-8 max-w-2xl">
        <div className="flex items-center gap-3 mb-6">
          <Button variant="ghost" size="sm" onClick={() => navigate("/admin")}>
            <ArrowLeft className="w-4 h-4" />
          </Button>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Megaphone className="w-6 h-6 text-primary" />
            Send Announcement
          </h1>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Compose Announcement</CardTitle>
            <CardDescription>
              Send an in-app notification{sendEmail ? " and email" : ""} to
              users
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* Target audience */}
            <div className="space-y-3">
              <Label>Send to</Label>
              <div className="flex flex-wrap gap-2">
                {(
                  ["all", "parent", "babysitter", "specific"] as TargetRole[]
                ).map(role => (
                  <Button
                    key={role}
                    type="button"
                    variant={targetRole === role ? "default" : "outline"}
                    size="sm"
                    onClick={() => setTargetRole(role)}
                    className="capitalize"
                  >
                    {role === "all" && <Users className="w-4 h-4 mr-1.5" />}
                    {role === "all"
                      ? "All Users"
                      : role === "specific"
                        ? "Specific User(s)"
                        : `${role}s`}
                  </Button>
                ))}
              </div>
            </div>

            {/* Specific user selection */}
            {targetRole === "specific" && (
              <div className="space-y-3">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input
                    placeholder="Search users by name or email..."
                    value={userSearch}
                    onChange={e => {
                      setUserSearch(e.target.value);
                      setShowUserDropdown(true);
                    }}
                    onFocus={() => setShowUserDropdown(true)}
                    className="pl-9"
                  />
                  {showUserDropdown && userSearch.length >= 1 && (
                    <div className="absolute top-full left-0 right-0 mt-1 bg-background border border-border rounded-lg shadow-lg z-50 max-h-48 overflow-y-auto">
                      {userSearchQuery.isLoading ? (
                        <div className="p-3 text-sm text-muted-foreground flex items-center gap-2">
                          <Loader2 className="w-3 h-3 animate-spin" />{" "}
                          Searching...
                        </div>
                      ) : (userSearchQuery.data ?? []).length === 0 ? (
                        <div className="p-3 text-sm text-muted-foreground">
                          No users found
                        </div>
                      ) : (
                        (userSearchQuery.data ?? []).map((u: any) => (
                          <div
                            key={u.id}
                            className="flex items-center gap-3 p-2.5 hover:bg-muted/50 cursor-pointer transition-colors"
                            onClick={() => addUser(u)}
                          >
                            <Avatar className="w-8 h-8">
                              <AvatarImage
                                src={u.profilePhotoUrl ?? undefined}
                              />
                              <AvatarFallback className="bg-primary/10 text-primary text-xs">
                                {u.name?.charAt(0) ?? "?"}
                              </AvatarFallback>
                            </Avatar>
                            <div className="flex-1 min-w-0">
                              <div className="text-sm font-medium truncate">
                                {u.name}
                              </div>
                              <div className="text-xs text-muted-foreground truncate">
                                {u.email} • {u.appRole ?? "—"}
                              </div>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>

                {/* Selected users */}
                {selectedUsers.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {selectedUsers.map((u: any) => (
                      <Badge
                        key={u.id}
                        variant="secondary"
                        className="gap-1 px-3 py-1.5"
                      >
                        <Avatar className="w-5 h-5">
                          <AvatarImage src={u.profilePhotoUrl ?? undefined} />
                          <AvatarFallback className="text-[9px]">
                            {u.name?.charAt(0) ?? "?"}
                          </AvatarFallback>
                        </Avatar>
                        <span className="max-w-[120px] truncate">{u.name}</span>
                        <button
                          onClick={() => removeUser(u.id)}
                          className="ml-1 hover:text-destructive"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </Badge>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Recipient count */}
            {recipients && (
              <div className="text-sm text-muted-foreground">
                ~{recipients.count} recipient(s) with email
              </div>
            )}

            <Separator />

            {/* Title */}
            <div className="space-y-2">
              <Label htmlFor="title">Title</Label>
              <Input
                id="title"
                placeholder="e.g. Platform Maintenance Notice"
                value={title}
                onChange={e => setTitle(e.target.value)}
                maxLength={255}
              />
            </div>

            {/* Message */}
            <div className="space-y-2">
              <Label htmlFor="message">Message</Label>
              <Textarea
                id="message"
                placeholder="Type your announcement message here..."
                value={message}
                onChange={e => setMessage(e.target.value)}
                rows={6}
              />
            </div>

            {/* Email checkbox */}
            <div className="flex items-center gap-2">
              <Checkbox
                id="sendEmail"
                checked={sendEmail}
                onCheckedChange={c => setSendEmail(!!c)}
              />
              <label
                htmlFor="sendEmail"
                className="text-sm cursor-pointer flex items-center gap-1.5"
              >
                <Mail className="w-4 h-4 text-muted-foreground" />
                Also send as email
              </label>
            </div>

            {sendEmail && (
              <Alert>
                <AlertDescription>
                  Emails will be sent from{" "}
                  <strong>noreply@babysitterconnect.tech</strong> to all
                  recipients. This may take a moment for large audiences.
                </AlertDescription>
              </Alert>
            )}

            <Separator />

            {/* Send button */}
            <div className="flex justify-end">
              <Button
                onClick={() => setShowConfirm(true)}
                disabled={
                  !title.trim() || !message.trim() || sendAnnouncement.isPending
                }
                className="gap-2 w-full sm:w-auto"
              >
                {sendAnnouncement.isPending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                {sendAnnouncement.isPending
                  ? "Sending..."
                  : "Send Announcement"}
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Confirmation dialog */}
      <Dialog open={showConfirm} onOpenChange={setShowConfirm}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirm Announcement</DialogTitle>
            <DialogDescription>
              This will send the following announcement to{" "}
              {recipients?.count ?? 0} user(s).
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-4">
            <div>
              <span className="text-sm text-muted-foreground">Target:</span>
              <span className="text-sm font-medium ml-2 capitalize">
                {targetRole === "specific"
                  ? `${selectedUsers.length} user(s)`
                  : targetRole === "all"
                    ? "All Users"
                    : `${targetRole}s`}
              </span>
            </div>
            <div>
              <span className="text-sm text-muted-foreground">Email:</span>
              <span className="text-sm font-medium ml-2">
                {sendEmail ? "Yes" : "No"}
              </span>
            </div>
            <Separator />
            <div>
              <p className="text-sm font-medium">{title}</p>
              <p className="text-sm text-muted-foreground mt-1 whitespace-pre-wrap">
                {message}
              </p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowConfirm(false)}>
              Cancel
            </Button>
            <Button onClick={handleSend} disabled={sendAnnouncement.isPending}>
              {sendAnnouncement.isPending ? "Sending..." : "Confirm & Send"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AdminLayout>
  );
}

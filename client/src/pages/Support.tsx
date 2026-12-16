import { useState, useRef } from "react";
import DashboardLayout from "@/components/DashboardLayout";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import SEOHead from "@/components/SEOHead";
import SupportChat from "@/components/SupportChat";
import {
  LifeBuoy,
  Send,
  Clock,
  CheckCircle,
  ImagePlus,
  X,
  ZoomIn,
  MessageCircle,
} from "lucide-react";

const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_SIZE = 1048576;

export default function Support() {
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [chatTicketId, setChatTicketId] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const utils = trpc.useUtils();

  const { data: myTickets, isLoading } = trpc.support.myTickets.useQuery();
  const createTicket = trpc.support.create.useMutation({
    onSuccess: () => {
      toast.success("Support ticket created! We'll get back to you soon.");
      setSubject("");
      setDescription("");
      clearImage();
      utils.support.myTickets.invalidate();
    },
    onError: err => toast.error(err.message),
  });

  const clearImage = () => {
    setImageFile(null);
    setImagePreview(null);
    setImageError(null);
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImageError(null);
    if (!ALLOWED_TYPES.includes(file.type)) {
      setImageError("Only JPG, PNG, and WebP images are allowed");
      return;
    }
    if (file.size > MAX_SIZE) {
      setImageError(
        `Image must be under 1MB (${(file.size / 1048576).toFixed(1)}MB selected)`
      );
      return;
    }
    setImageFile(file);
    const reader = new FileReader();
    reader.onload = () => setImagePreview(reader.result as string);
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !description.trim()) {
      toast.error("Please fill in all fields");
      return;
    }
    const payload: {
      subject: string;
      description: string;
      imageBase64?: string;
      imageMimeType?: string;
    } = {
      subject,
      description,
    };
    if (imageFile && imagePreview) {
      const base64 = imagePreview.split(",")[1];
      payload.imageBase64 = base64;
      payload.imageMimeType = imageFile.type;
    }
    createTicket.mutate(payload as any);
  };

  return (
    <DashboardLayout>
      <SEOHead
        title="Support"
        description="Get help with your BabySitter Connect account, bookings, or payments. Contact our support team."
        path="/support"
      />
      <div className="container py-10 max-w-4xl">
        <div className="flex items-center gap-3 mb-8 text-center md:text-left flex-col md:flex-row">
          <div className="w-12 h-12 bg-primary/10 rounded-2xl flex items-center justify-center">
            <LifeBuoy className="w-6 h-6 text-primary" />
          </div>
          <div>
            <h1 className="text-3xl font-bold">Help & Support</h1>
            <p className="text-muted-foreground">
              Need assistance? Open a ticket and our team will help you.
            </p>
          </div>
        </div>

        <div className="grid md:grid-cols-5 gap-8">
          <div className="md:col-span-3 space-y-6">
            <Card className="shadow-sm border-none">
              <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2">
                  <Send className="w-4 h-4 text-primary" />
                  New Support Request
                </CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="subject">Subject</Label>
                    <Input
                      id="subject"
                      placeholder="e.g., Payment issue, account verification..."
                      value={subject}
                      onChange={e => setSubject(e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="description">How can we help?</Label>
                    <Textarea
                      id="description"
                      placeholder="Please provide as much detail as possible..."
                      className="min-h-[150px] resize-none"
                      value={description}
                      onChange={e => setDescription(e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Attach Image (optional)</Label>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleFileSelect}
                      className="hidden"
                    />
                    {!imagePreview ? (
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="w-full flex items-center justify-center gap-2 p-4 border-2 border-dashed border-muted-foreground/30 rounded-lg hover:border-primary/50 hover:bg-accent/50 transition-colors text-muted-foreground text-sm"
                      >
                        <ImagePlus className="w-5 h-5" />
                        Upload image (JPG, PNG, WebP — max 1MB)
                      </button>
                    ) : (
                      <div className="relative">
                        <img
                          src={imagePreview}
                          alt="Preview"
                          className="w-full max-h-48 object-contain rounded-lg border border-border"
                        />
                        <button
                          type="button"
                          onClick={clearImage}
                          className="absolute top-2 right-2 w-7 h-7 bg-background/80 rounded-full flex items-center justify-center hover:bg-destructive hover:text-destructive-foreground transition-colors"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                    {imageError && (
                      <p className="text-xs text-destructive mt-1">
                        {imageError}
                      </p>
                    )}
                  </div>
                  <Button
                    type="submit"
                    className="w-full gap-2"
                    disabled={createTicket.isPending}
                  >
                    {createTicket.isPending ? "Submitting..." : "Send Ticket"}
                  </Button>
                </form>
              </CardContent>
            </Card>
          </div>

          <div className="md:col-span-2 space-y-4">
            <h2 className="font-semibold flex items-center gap-2 px-1">
              <Clock className="w-4 h-4 text-muted-foreground" />
              Recent Tickets
            </h2>
            {isLoading ? (
              <div className="space-y-3">
                {[1, 2].map(i => (
                  <div
                    key={i}
                    className="h-24 bg-muted rounded-xl animate-pulse"
                  />
                ))}
              </div>
            ) : !myTickets || myTickets.length === 0 ? (
              <Card className="bg-transparent border-dashed">
                <CardContent className="p-8 text-center text-muted-foreground text-sm">
                  You haven't opened any support tickets yet.
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-3">
                {myTickets.map((ticket: any) => (
                  <Card
                    key={ticket.id}
                    className="shadow-sm border-none overflow-hidden cursor-pointer hover:border-primary/30 transition-colors"
                    onClick={() => setChatTicketId(ticket.id)}
                    onMouseEnter={() =>
                      utils.support.messages.list.prefetch({
                        ticketId: ticket.id,
                      })
                    }
                  >
                    <CardContent className="p-4">
                      <div className="flex justify-between items-start gap-2 mb-2">
                        <span className="font-medium text-sm line-clamp-1 flex-1 min-w-0">
                          {ticket.subject}
                        </span>
                        <Badge
                          variant={
                            ticket.status === "open" ? "default" : "secondary"
                          }
                          className="text-[10px] h-5"
                        >
                          {ticket.status}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground line-clamp-2 mb-3">
                        {ticket.description || ticket.message}
                      </p>
                      {ticket.imageUrl && (
                        <a
                          href={ticket.imageUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="block mb-3"
                          onClick={e => e.stopPropagation()}
                        >
                          <div className="relative group/img">
                            <img
                              src={ticket.imageUrl}
                              alt="Attached"
                              className="w-full h-24 object-cover rounded-lg border border-border"
                            />
                            <div className="absolute inset-0 bg-black/40 opacity-0 group-hover/img:opacity-100 transition-opacity rounded-lg flex items-center justify-center">
                              <ZoomIn className="w-5 h-5 text-white" />
                            </div>
                          </div>
                        </a>
                      )}
                      <div className="flex items-center justify-between">
                        <div className="text-[10px] text-muted-foreground">
                          Ticket #{ticket.id} •{" "}
                          {new Date(ticket.createdAt).toLocaleDateString()}
                        </div>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="gap-1 h-7 text-xs text-primary"
                        >
                          <MessageCircle className="w-3 h-3" />
                          Chat
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <Dialog
        open={chatTicketId !== null}
        onOpenChange={open => {
          if (!open) setChatTicketId(null);
        }}
      >
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <MessageCircle className="w-5 h-5 text-primary" />
              Support Conversation
            </DialogTitle>
          </DialogHeader>
          {chatTicketId && <SupportChat ticketId={chatTicketId} />}
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}

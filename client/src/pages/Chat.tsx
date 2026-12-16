import { useState, useEffect, useRef } from "react";
import { useParams, useLocation } from "wouter";
import DashboardLayout from "@/components/DashboardLayout";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Lock, Send, ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import {
  getSocket,
  joinBookingRoom,
  leaveBookingRoom,
  sendMessage as emitMessage,
  startTyping,
  stopTyping,
} from "@/lib/socket";
import SEOHead from "@/components/SEOHead";

export default function Chat() {
  const { bookingId } = useParams<{ bookingId: string }>();
  const { user } = useAuth();
  const [, navigate] = useLocation();
  const [message, setMessage] = useState("");
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const bid = parseInt(bookingId ?? "0");

  const { data: booking } = trpc.bookings.getById.useQuery(
    { id: bid },
    { enabled: bid > 0 }
  );
  const { data: initialMessages, refetch: refetchMessages } =
    trpc.messages.list.useQuery({ bookingId: bid }, { enabled: bid > 0 });
  const [messages, setMessages] = useState(initialMessages ?? []);
  const [isTyping, setIsTyping] = useState(false);
  const [typingTimeout, setTypingTimeout] = useState<NodeJS.Timeout | null>(
    null
  );
  const socket = getSocket();

  useEffect(() => {
    if (bid <= 0) return;

    // Join room
    joinBookingRoom(bid);

    // Listen for new messages
    socket.on("message:new", (msg: any) => {
      console.log("[Chat] New message received via socket:", msg);
      setMessages((prev: any[]) => {
        // If message already exists in state (e.g. from refetch), don't add again
        if (prev.some((m: any) => m.id === msg.id)) return prev;

        // Add new message and sort by time just in case
        const updated = [...prev, msg];
        return updated.sort(
          (a, b) =>
            new Date(a.sentAt || a.createdAt).getTime() -
            new Date(b.sentAt || b.createdAt).getTime()
        );
      });
    });

    // Sync on reconnection
    socket.on("connect", () => {
      console.log("[Chat] Socket reconnected, syncing messages...");
      refetchMessages().then(res => {
        if (res.data) setMessages(res.data);
      });
    });

    // Listen for typing indicators (show who's typing)
    socket.on("typing:start", (data: any) => {
      if (data.userId !== user?.id) setIsTyping(true);
    });
    socket.on("typing:stop", (data: any) => {
      if (data.userId !== user?.id) setIsTyping(false);
    });

    return () => {
      socket.off("message:new");
      socket.off("connect");
      socket.off("typing:start");
      socket.off("typing:stop");
      leaveBookingRoom(bid);
    };
  }, [bid, socket, user?.id, refetchMessages]);

  // Update messages when initialMessages changes (but don't overwrite socket messages)
  useEffect(() => {
    if (initialMessages && initialMessages.length > 0) {
      setMessages((prev: any[]) => {
        // Only update if we have fewer messages than the initial load
        if (prev.length === 0) return initialMessages;
        return prev;
      });
    }
  }, [initialMessages]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const canViewChat =
    ["confirmed", "completed", "cancelled", "disputed"].includes(
      booking?.status ?? ""
    ) &&
    (booking?.paymentAuthorized === true || booking?.status !== "confirmed");
  const isArchived = booking?.status !== "confirmed";
  const otherUser =
    user?.id === booking?.parentId ? booking?.parent : booking?.babysitter;

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim() || isArchived) return;
    emitMessage(bid, message.trim(), error => {
      if (error) toast.error(error);
      else setMessage("");
    });
  };

  const handleMessageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (isArchived) return;
    setMessage(e.target.value);

    // Emit typing start
    startTyping(bid);

    // Debounce typing stop
    if (typingTimeout) clearTimeout(typingTimeout);
    const timeout = setTimeout(() => stopTyping(bid), 2000);
    setTypingTimeout(timeout);
  };

  return (
    <DashboardLayout>
      <SEOHead noindex />
      <div className="flex-1 flex flex-col container max-w-2xl py-4">
        {/* Header */}
        <div className="flex items-center gap-3 mb-4 pb-4 border-b border-border">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate(`/bookings/${bid}`)}
          >
            <ArrowLeft className="w-4 h-4" />
          </Button>
          <Avatar className="w-10 h-10">
            <AvatarImage src={otherUser?.profilePhotoUrl ?? undefined} />
            <AvatarFallback className="bg-primary/10 text-primary font-semibold">
              {otherUser?.name?.charAt(0) ?? "?"}
            </AvatarFallback>
          </Avatar>
          <div className="flex-1">
            <div className="font-semibold">{otherUser?.name}</div>
            <div className="text-xs text-muted-foreground">
              Booking #{bid} •{" "}
              {booking?.sessionDate
                ? new Date(booking.sessionDate).toLocaleDateString()
                : ""}
            </div>
          </div>
          <Badge
            className={
              booking?.status === "confirmed"
                ? "bg-emerald-100 text-emerald-800"
                : "bg-blue-100 text-blue-800"
            }
          >
            {booking?.status}
          </Badge>
        </div>

        {!canViewChat ? (
          <div className="flex-1 flex items-center justify-center">
            <div className="text-center">
              <div className="w-16 h-16 rounded-full bg-muted flex items-center justify-center mx-auto mb-4">
                <Lock className="w-8 h-8 text-muted-foreground" />
              </div>
              <h3 className="font-semibold mb-2">Chat Locked</h3>
              <p className="text-sm text-muted-foreground max-w-xs">
                Chat will unlock once the booking is confirmed and payment is
                authorized.
              </p>
            </div>
          </div>
        ) : (
          <>
            {/* Messages */}
            <div
              className="flex-1 overflow-y-auto space-y-3 mb-4 min-h-0"
              style={{ maxHeight: "calc(100vh - 280px)" }}
            >
              {!messages || messages.length === 0 ? (
                <div className="text-center py-12">
                  <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center mx-auto mb-3">
                    <Send className="w-6 h-6 text-muted-foreground" />
                  </div>
                  <p className="text-sm text-muted-foreground">
                    No messages yet.
                  </p>
                </div>
              ) : (
                messages.map((msg: any) => {
                  const isOwn = msg.senderId === user?.id;
                  return (
                    <div
                      key={msg.id}
                      className={`flex gap-2 ${isOwn ? "flex-row-reverse" : ""}`}
                    >
                      {!isOwn && (
                        <Avatar className="w-8 h-8 flex-shrink-0">
                          <AvatarImage
                            src={otherUser?.profilePhotoUrl ?? undefined}
                          />
                          <AvatarFallback className="bg-primary/10 text-primary text-xs font-semibold">
                            {otherUser?.name?.charAt(0) ?? "?"}
                          </AvatarFallback>
                        </Avatar>
                      )}
                      <div
                        className={`max-w-[75%] rounded-2xl px-4 py-2.5 ${isOwn ? "bg-primary text-primary-foreground rounded-tr-sm" : "bg-muted text-foreground rounded-tl-sm"}`}
                      >
                        <p className="text-sm leading-relaxed">{msg.content}</p>
                        <p
                          className={`text-xs mt-1 ${isOwn ? "text-primary-foreground/70" : "text-muted-foreground"}`}
                        >
                          {new Date(
                            (msg as any).sentAt ?? (msg as any).createdAt
                          ).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Archived/Locked Notice */}
            {isArchived ? (
              <div className="bg-muted/50 rounded-xl p-4 text-center border border-dashed border-border mb-4">
                <div className="flex items-center justify-center gap-2 text-muted-foreground text-sm">
                  <Lock className="w-4 h-4" />
                  <span>
                    This chat is archived because the booking is{" "}
                    {booking?.status}.
                  </span>
                </div>
              </div>
            ) : (
              <>
                {/* Typing indicator */}
                {isTyping && (
                  <div className="flex items-center gap-2 text-sm text-muted-foreground px-4 py-2">
                    <span className="animate-pulse">●●●</span>
                    <span>{otherUser?.name} is typing...</span>
                  </div>
                )}

                {/* Input */}
                <form onSubmit={handleSend} className="flex gap-2">
                  <Input
                    placeholder="Type a message..."
                    value={message}
                    onChange={handleMessageChange}
                    className="flex-1"
                    autoFocus
                  />
                  <Button type="submit" disabled={!message.trim()} size="icon">
                    <Send className="w-4 h-4" />
                  </Button>
                </form>
              </>
            )}
          </>
        )}
      </div>
    </DashboardLayout>
  );
}

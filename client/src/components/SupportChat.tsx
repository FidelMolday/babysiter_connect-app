import { useState, useEffect, useRef } from "react";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Send, MessageCircle, User, Shield } from "lucide-react";
import {
  getSocket,
  joinTicketRoom,
  leaveTicketRoom,
  onTicketMessageNew,
  offTicketMessageNew,
  startTicketTyping,
  stopTicketTyping,
  onTicketTypingStart,
  offTicketTypingStart,
  onTicketTypingStop,
  offTicketTypingStop,
} from "@/lib/socket";

interface SupportChatProps {
  ticketId: number;
  onClose?: () => void;
}

export default function SupportChat({ ticketId, onClose }: SupportChatProps) {
  const { user } = useAuth();
  const [message, setMessage] = useState("");
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const [typingUserId, setTypingUserId] = useState<number | null>(null);
  const typingTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const hasRefetchedRef = useRef(false);
  const socket = getSocket();

  const isAdmin = user?.role === "admin" || user?.appRole === "admin";
  const { data: initialMessages, refetch } = (
    isAdmin
      ? trpc.support.messages.ticketMessages.list
      : trpc.support.messages.list
  ).useQuery(
    { ticketId },
    {
      enabled: ticketId > 0,
      staleTime: 30000,
      gcTime: 1000 * 60 * 5,
    }
  );
  const sendMsg = (
    isAdmin
      ? trpc.support.messages.ticketMessages.send
      : trpc.support.messages.send
  ).useMutation({
    onError: (err: any) => console.error("Failed to send message", err),
  });

  const sortByTime = (a: any, b: any) => {
    const tDiff =
      new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    if (tDiff !== 0) return tDiff;
    const aNum = typeof a.id === "number" ? a.id : Infinity;
    const bNum = typeof b.id === "number" ? b.id : Infinity;
    return aNum - bNum;
  };

  // Synchronization: merge initialMessages with existing state
  useEffect(() => {
    if (initialMessages && initialMessages.length > 0) {
      setMessages(prev => {
        if (prev.length === 0) return initialMessages;

        const existingIds = new Set(
          prev.map(m => m.id).filter(id => typeof id === "number")
        );
        const newMessages = initialMessages.filter(
          (m: any) => !existingIds.has(m.id)
        );

        if (newMessages.length === 0) return prev;

        return [...prev, ...newMessages].sort(sortByTime);
      });
    }
  }, [initialMessages]);

  useEffect(() => {
    if (ticketId <= 0) return;

    const joinRoom = () => {
      joinTicketRoom(ticketId, err => {
        if (err) console.error("[Chat] Room join failed:", err);
      });
    };

    // Re-fetch messages whenever socket (re)connects
    const handleConnect = () => {
      joinRoom();
      if (!hasRefetchedRef.current) {
        hasRefetchedRef.current = true;
        refetch();
      }
    };

    if (socket.connected) {
      handleConnect();
    }
    socket.on("connect", handleConnect);

    const onNewMessage = (msg: any) => {
      setMessages((prev: any[]) => {
        if (prev.some((m: any) => m.id === msg.id)) return prev;

        const optimisticIndex = prev.findIndex(
          m =>
            typeof m.id === "string" &&
            m.id.startsWith("temp-") &&
            m.content === msg.content &&
            m.senderId === msg.senderId
        );

        let newMessages;
        if (optimisticIndex !== -1) {
          newMessages = [...prev];
          newMessages[optimisticIndex] = msg;
        } else {
          newMessages = [...prev, msg];
        }

        return newMessages.sort(sortByTime);
      });
    };
    onTicketMessageNew(onNewMessage);

    const onTypingStart = (data: { userId: number }) => {
      if (data.userId !== user?.id) setTypingUserId(data.userId);
    };
    const onTypingStop = () => setTypingUserId(null);
    onTicketTypingStart(onTypingStart);
    onTicketTypingStop(onTypingStop);

    return () => {
      leaveTicketRoom(ticketId);
      socket.off("connect", handleConnect);
      offTicketMessageNew(onNewMessage);
      offTicketTypingStart(onTypingStart);
      offTicketTypingStop(onTypingStop);
      hasRefetchedRef.current = false;
    };
  }, [ticketId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSend = () => {
    const content = message.trim();
    if (!content) return;

    // Optimistic Update
    const tempId = `temp-${Date.now()}`;
    const optimisticMsg = {
      id: tempId,
      ticketId,
      senderId: user?.id,
      senderRole: isAdmin ? "admin" : "user",
      content,
      createdAt: new Date().toISOString(),
      isRead: 0,
    };

    setMessages(prev => [...prev, optimisticMsg]);
    setMessage("");

    sendMsg.mutate({ ticketId, content });
    stopTicketTyping(ticketId);
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleTyping = () => {
    startTicketTyping(ticketId);
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(
      () => stopTicketTyping(ticketId),
      2000
    );
  };

  return (
    <div className="flex flex-col h-full">
      <div
        className="flex-1 overflow-y-auto space-y-3 p-4"
        style={{ maxHeight: "400px" }}
      >
        {messages.length === 0 && (
          <div className="flex flex-col items-center justify-center h-full text-muted-foreground">
            <MessageCircle className="w-8 h-8 mb-2 opacity-50" />
            <p className="text-sm">No messages yet. Start the conversation.</p>
          </div>
        )}
        {messages.map((msg: any) => {
          const isSenderAdmin = msg.senderRole === "admin";
          const isOwn = msg.senderId === user?.id;
          return (
            <div
              key={msg.id}
              className={`flex gap-2 ${isOwn ? "flex-row-reverse" : ""}`}
            >
              <Avatar className="w-7 h-7 flex-shrink-0 mt-0.5">
                <AvatarFallback
                  className={`text-[10px] ${isSenderAdmin ? "bg-primary/10 text-primary" : "bg-muted"}`}
                >
                  {isSenderAdmin ? (
                    <Shield className="w-3.5 h-3.5" />
                  ) : (
                    <User className="w-3.5 h-3.5" />
                  )}
                </AvatarFallback>
              </Avatar>
              <div
                className={`max-w-[80%] ${isOwn ? "items-end" : "items-start"}`}
              >
                <div
                  className={`text-[11px] text-muted-foreground mb-0.5 ${isOwn ? "text-right" : "text-left"}`}
                >
                  {isOwn ? "You" : isSenderAdmin ? "Support" : "User"}
                </div>
                <div
                  className={`rounded-xl px-3 py-2 text-sm ${
                    isOwn ? "bg-primary text-primary-foreground" : "bg-muted"
                  }`}
                >
                  {msg.content}
                </div>
                <div
                  className={`text-[10px] text-muted-foreground mt-0.5 ${isOwn ? "text-right" : "text-left"}`}
                >
                  {new Date(msg.createdAt).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </div>
              </div>
            </div>
          );
        })}
        {typingUserId && (
          <div className="flex gap-2">
            <Avatar className="w-7 h-7 flex-shrink-0 mt-0.5">
              <AvatarFallback className="text-[10px] bg-primary/10 text-primary">
                <Shield className="w-3.5 h-3.5" />
              </AvatarFallback>
            </Avatar>
            <div className="bg-muted rounded-xl px-3 py-2 text-sm text-muted-foreground italic">
              Typing...
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>
      <div className="border-t p-3 flex gap-2">
        <Input
          value={message}
          onChange={e => {
            setMessage(e.target.value);
            handleTyping();
          }}
          onKeyDown={handleKeyDown}
          placeholder="Type your message..."
          className="flex-1"
        />
        <Button
          size="icon"
          onClick={handleSend}
          disabled={sendMsg.isPending || !message.trim()}
        >
          <Send className="w-4 h-4" />
        </Button>
      </div>
    </div>
  );
}

import { useState, useEffect, useCallback, useMemo } from "react";
import { useAuth } from "@/_core/hooks/useAuth";
import { useRegion } from "@/contexts/RegionContext";
import { trpc } from "@/lib/trpc";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { AIChatBox, type Message } from "@/components/AIChatBox";
import { MessageCircle, Bot, ExternalLink } from "lucide-react";
import { toast } from "sonner";

const STORAGE_KEY = "babysitter-connect-chat";

export function ChatAssistant() {
  const { isAuthenticated } = useAuth();
  const { region } = useRegion();
  const regionKey = region === "KE" ? "ke" : region === "US" ? "us" : "intl";

  const SUGGESTED_PROMPTS = useMemo(() => region === "KE"
    ? [
        "How do I find a babysitter?",
        "How do I create an account?",
        "How does daily booking work?",
        "How do I get paid?",
      ]
    : [
        "How do I find a babysitter?",
        "What payment methods do you accept?",
        "How do I create an account?",
        "How does booking work?",
      ], [region]);
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [needsHandoff, setNeedsHandoff] = useState(false);
  const [handoffDone, setHandoffDone] = useState(false);

  const chatMutation = trpc.ai.chat.useMutation({
    onSuccess: data => {
      setMessages(prev => [
        ...prev,
        { role: "assistant", content: data.content },
      ]);
      setNeedsHandoff(data.needsHandoff);
    },
    onError: () => {
      toast.error("Failed to get response. Please try again.");
    },
  });

  const handoffMutation = trpc.ai.handoff.useMutation({
    onSuccess: () => {
      setHandoffDone(true);
      toast.success("Support ticket created! Our team will follow up soon.");
    },
    onError: () => {
      toast.error("Failed to create support ticket. Please try again.");
    },
  });

  useEffect(() => {
    if (!isOpen) return;
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          setMessages(parsed);
        }
      }
    } catch {}
  }, [isOpen]);

  useEffect(() => {
    if (messages.length === 0) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(messages));
    } catch {}
  }, [messages]);

  useEffect(() => {
    if (messages.length === 0) {
      setNeedsHandoff(false);
      setHandoffDone(false);
    }
  }, [messages.length]);

  const handleSend = useCallback(
    (content: string) => {
      setNeedsHandoff(false);
      const newMessages: Message[] = [
        ...messages,
        { role: "user", content },
      ];
      setMessages(newMessages);
      chatMutation.mutate({ messages: newMessages, region: regionKey });
    },
    [messages, chatMutation, regionKey]
  );

  const handleHandoff = useCallback(() => {
    if (!isAuthenticated) {
      toast.error("Please sign in to contact support.");
      return;
    }
    handoffMutation.mutate({ messages });
  }, [messages, isAuthenticated, handoffMutation]);

  const handleReset = useCallback(() => {
    setMessages([]);
    localStorage.removeItem(STORAGE_KEY);
  }, []);

  return (
    <>
      <button
        onClick={() => setIsOpen(true)}
        className="fixed bottom-6 right-6 z-50 flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg transition-transform hover:scale-105 active:scale-95"
        aria-label="Open chat assistant"
      >
        <MessageCircle className="size-6" />
      </button>

      <Sheet open={isOpen} onOpenChange={setIsOpen}>
        <SheetContent
          side="right"
          className="flex flex-col p-0 sm:max-w-md"
        >
          <SheetHeader className="flex flex-row items-center gap-3 border-b px-4 py-3 pr-12">
            <div className="flex size-8 items-center justify-center rounded-full bg-primary/10">
              <Bot className="size-4 text-primary" />
            </div>
            <SheetTitle className="text-base">BabyBot</SheetTitle>
          </SheetHeader>

          <div className="flex-1 overflow-hidden">
            <AIChatBox
              messages={messages}
              onSendMessage={handleSend}
              isLoading={chatMutation.isPending}
              emptyStateMessage="Hi! I'm BabyBot. Ask me anything about BabySitter Connect!"
              suggestedPrompts={
                messages.length === 0 ? SUGGESTED_PROMPTS : undefined
              }
              height="100%"
              className="h-full border-none rounded-none shadow-none"
            />
          </div>

          {needsHandoff && !handoffDone && (
            <div className="border-t p-4">
              {isAuthenticated ? (
                <Button
                  onClick={handleHandoff}
                  disabled={handoffMutation.isPending}
                  className="w-full gap-2"
                >
                  {handoffMutation.isPending
                    ? "Connecting..."
                    : "Talk to a human"}
                </Button>
              ) : (
                <p className="text-center text-sm text-muted-foreground">
                  <a
                    href="/login"
                    className="text-primary hover:underline"
                  >
                    Sign in
                  </a>{" "}
                  to contact our support team.
                </p>
              )}
            </div>
          )}

          {handoffDone && (
            <div className="border-t p-4 text-center">
              <p className="mb-2 text-sm text-muted-foreground">
                Support ticket created! Our team will respond shortly.
              </p>
              <a
                href="/support"
                className="inline-flex items-center gap-1 text-sm text-primary hover:underline"
                onClick={() => setIsOpen(false)}
              >
                View in Support <ExternalLink className="size-3" />
              </a>
            </div>
          )}

          {messages.length > 0 && (
            <div className="flex items-center justify-between border-t px-4 py-2">
              <button
                onClick={handleReset}
                className="text-xs text-muted-foreground hover:text-foreground"
              >
                Clear conversation
              </button>
            </div>
          )}
        </SheetContent>
      </Sheet>
    </>
  );
}

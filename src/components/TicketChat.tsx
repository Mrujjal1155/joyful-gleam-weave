import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Send } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

type Message = {
  id: string;
  sender: string;
  body: string;
  created_at: string;
};

export function TicketChat({
  ticketId,
  userId,
  sender,
}: {
  ticketId: string;
  userId: string;
  sender: "customer" | "admin";
}) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState("");
  const bottom = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let alive = true;
    async function load() {
      const { data } = await supabase
        .from("support_messages")
        .select("id, sender, body, created_at")
        .eq("ticket_id", ticketId)
        .order("created_at", { ascending: true });
      if (alive) setMessages((data ?? []) as Message[]);
    }
    void load();
    const channel = supabase
      .channel(`ticket-${ticketId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "support_messages", filter: `ticket_id=eq.${ticketId}` },
        () => void load(),
      )
      .subscribe();
    return () => {
      alive = false;
      void supabase.removeChannel(channel);
    };
  }, [ticketId]);

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  async function send() {
    const value = text.trim();
    if (!value) return;
    setText("");
    const { error } = await supabase
      .from("support_messages")
      .insert({ ticket_id: ticketId, user_id: userId, sender, body: value });
    if (error) {
      toast.error("Message could not be sent.");
      setText(value);
      return;
    }
    await supabase
      .from("support_tickets")
      .update({ status: sender === "admin" ? "answered" : "open" })
      .eq("id", ticketId);
  }

  return (
    <Card className="flex max-h-[70vh] flex-col rounded-2xl">
      <CardHeader className="border-b border-border/60 py-3">
        <CardTitle className="text-base">Live conversation</CardTitle>
      </CardHeader>
      <CardContent className="flex-1 space-y-3 overflow-y-auto py-4">
        {messages.length === 0 ? (
          <p className="text-sm text-muted-foreground">No messages yet.</p>
        ) : (
          messages.map((m) => (
            <div key={m.id} className={cn("flex", m.sender === sender ? "justify-end" : "justify-start")}>
              <div
                className={cn(
                  "max-w-[80%] rounded-2xl px-4 py-2 text-sm",
                  m.sender === sender ? "bg-primary text-primary-foreground" : "bg-secondary text-foreground",
                )}
              >
                <p className="whitespace-pre-wrap">{m.body}</p>
                <p className="mt-1 text-[10px] opacity-70">{new Date(m.created_at).toLocaleString()}</p>
              </div>
            </div>
          ))
        )}
        <div ref={bottom} />
      </CardContent>
      <div className="flex items-end gap-2 border-t border-border/60 p-3">
        <Textarea
          rows={2}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Write a message…"
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void send();
            }
          }}
        />
        <Button onClick={() => void send()} size="icon" className="h-10 w-10 shrink-0">
          <Send className="h-4 w-4" />
        </Button>
      </div>
    </Card>
  );
}

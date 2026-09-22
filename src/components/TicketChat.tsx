import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ImagePlus, Loader2, Send, X } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { signSupportImage, uploadSupportImage } from "@/lib/support.functions";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

type Message = {
  id: string;
  sender: string;
  body: string;
  image_url: string | null;
  created_at: string;
};

function fileToBase64(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read the file."));
    reader.readAsDataURL(file);
  });
}

/**
 * Ticket attachments are private: the stored path is exchanged for a
 * short-lived signed link that only the ticket owner or an admin can obtain.
 */
function Attachment({ url }: { url: string }) {
  const sign = useServerFn(signSupportImage);
  const isPrivate = url.includes("/asset/support/");
  const [src, setSrc] = useState<string | null>(isPrivate ? null : url);

  useEffect(() => {
    if (!isPrivate) {
      setSrc(url);
      return;
    }
    let active = true;
    setSrc(null);
    sign({ data: { url } })
      .then((r) => {
        if (active) setSrc(r.url);
      })
      .catch(() => {
        if (active) setSrc(null);
      });
    return () => {
      active = false;
    };
  }, [url, isPrivate, sign]);

  if (!src) {
    return <p className="text-[11px] opacity-70">📎 Attachment</p>;
  }
  return (
    <a href={src} target="_blank" rel="noreferrer" className="block">
      <img
        src={src}
        alt="Attachment"
        loading="lazy"
        decoding="async"
        className="max-h-56 w-full rounded-xl border border-border/40 object-contain"
      />
    </a>
  );
}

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
  const [image, setImage] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const bottom = useRef<HTMLDivElement | null>(null);
  const upload = useServerFn(uploadSupportImage);

  useEffect(() => {
    let alive = true;
    async function load() {
      const { data } = await supabase
        .from("support_messages")
        .select("id, sender, body, image_url, created_at")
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

  async function pickImage(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    try {
      const dataBase64 = await fileToBase64(file);
      const res = await upload({ data: { filename: file.name, contentType: file.type, dataBase64 } });
      setImage(res.url);
      toast.success("Image attached.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Image upload failed.");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function send() {
    const value = text.trim();
    if (!value && !image) return;
    setText("");
    const attached = image;
    setImage(null);
    const { error } = await supabase.from("support_messages").insert({
      ticket_id: ticketId,
      user_id: userId,
      sender,
      body: value || (attached ? "📎 Image" : ""),
      image_url: attached,
    });
    if (error) {
      toast.error("Message could not be sent.");
      setText(value);
      setImage(attached);
      return;
    }
    await supabase
      .from("support_tickets")
      .update({ status: sender === "admin" ? "answered" : "open" })
      .eq("id", ticketId);
  }

  return (
    <Card className="flex h-[min(38rem,72dvh)] min-h-[24rem] flex-col rounded-xl sm:rounded-2xl">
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
                  "max-w-[88%] space-y-2 overflow-hidden rounded-2xl px-3 py-2 text-sm sm:max-w-[80%] sm:px-4",
                  m.sender === sender ? "bg-primary text-primary-foreground" : "bg-secondary text-foreground",
                )}
              >
                {m.body ? <p className="whitespace-pre-wrap break-words">{m.body}</p> : null}
                {m.image_url ? <Attachment url={m.image_url} /> : null}
                <p className="text-[10px] opacity-70">{new Date(m.created_at).toLocaleString()}</p>
              </div>
            </div>
          ))
        )}
        <div ref={bottom} />
      </CardContent>
      <div className="space-y-2 border-t border-border/60 p-3">
        {image ? (
          <div className="relative inline-block">
            <img src={image} alt="Attachment preview" className="h-20 rounded-lg border border-border object-cover" />
            <button
              type="button"
              onClick={() => setImage(null)}
              className="absolute -right-2 -top-2 rounded-full bg-destructive p-1 text-destructive-foreground"
              aria-label="Remove image"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        ) : null}
        <div className="flex items-end gap-2">
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
            className="hidden"
            onChange={(e) => void pickImage(e.target.files?.[0])}
          />
          <Button
            type="button"
            variant="secondary"
            size="icon"
            className="h-10 w-10 shrink-0"
            disabled={uploading}
            onClick={() => fileRef.current?.click()}
            aria-label="Attach image"
          >
            {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}
          </Button>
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
      </div>
    </Card>
  );
}

import { useState } from "react";
import { Copy, PlayCircle, FileText, Download, ChevronDown, ChevronUp } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

/** Turn any YouTube link into an embeddable URL. Returns null when not YouTube. */
export function youtubeEmbedUrl(raw?: string | null): string | null {
  const url = String(raw ?? "").trim();
  if (!url) return null;
  const m =
    url.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{6,})/i) ?? null;
  if (!m?.[1]) return null;
  return `https://www.youtube-nocookie.com/embed/${m[1]}`;
}

export function deliveredText(content: unknown): string {
  if (content == null) return "";
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content.map((i) => (typeof i === "string" ? i : JSON.stringify(i, null, 2))).join("\n");
  }
  return JSON.stringify(content, null, 2);
}

/** Each delivered item, exactly as the supplier provided it. */
function deliveredItems(content: unknown): string[] {
  if (content == null) return [];
  if (typeof content === "string") {
    const s = content.trim();
    return s ? [s] : [];
  }
  if (Array.isArray(content)) {
    return content.map((i) => (typeof i === "string" ? i.trim() : JSON.stringify(i, null, 2))).filter(Boolean);
  }
  const s = JSON.stringify(content, null, 2);
  return s.trim() ? [s] : [];
}

/** An item that is only a link to a document — render it as a file card, like the supplier did. */
function docLinkOf(item: string): string | null {
  const trimmed = item.trim();
  if (/\s/.test(trimmed.replace(/\s*=\s*\S+/g, "")) === false && trimmed.split(/\s+/).length === 1) {
    const m = trimmed.match(
      /^https?:\/\/\S+?\.(pdf|docx?|xlsx?|txt|zip|rar)(\?\S*)?$|^https?:\/\/(?:docs\.google\.com|drive\.google\.com)\/\S+$/i,
    );
    if (m) return trimmed;
  }
  // A "docs:" style label followed by a link, e.g. "Docs: https://..." on one line.
  const labeled = trimmed.match(/^docs?\s*[:\-]\s*(\S+)\s*$/i);
  if (labeled) {
    const link = labeled[1] ?? "";
    if (/^https?:\/\//i.test(link)) return link;
  }
  return null;
}

function DocCard({ link, index }: { link: string; index?: number | undefined }) {
  return (
    <div className="rounded-xl border border-border bg-secondary/40 p-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
          <FileText className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          {index ? <p className="text-xs font-semibold text-primary">#{index}</p> : null}
          <p className="text-sm font-semibold">Setup document</p>
          <p className="truncate text-xs text-muted-foreground">{link}</p>
        </div>
        <Button asChild size="sm" variant="secondary">
          <a href={link} target="_blank" rel="noreferrer">
            <Download className="mr-1.5 h-4 w-4" /> Open
          </a>
        </Button>
      </div>
    </div>
  );
}

/** One delivered account/credential, shown exactly as the supplier wrote it. */
function CredentialBlock({ text, index }: { text: string; index?: number | undefined }) {
  const label = index ? `Account ${index}` : "Your delivery";
  return (
    <div className="rounded-xl border border-border bg-secondary/40 p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold">
          {label}
          {index ? <span className="ml-2 text-xs font-medium text-primary">#{index}</span> : null}
        </p>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="h-8 gap-1.5 px-2 text-xs"
          onClick={() => {
            void navigator.clipboard.writeText(text);
            toast.success("Copied");
          }}
        >
          <Copy className="h-3.5 w-3.5" /> Copy
        </Button>
      </div>
      <pre className="mt-2 max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-lg border border-border bg-background p-3 text-xs">
        {text}
      </pre>
    </div>
  );
}

/** A clear "this is a video" card — click to open the player right here. */
function VideoGuideCard({ url, embed }: { url: string; embed: string | null }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-xl border border-border bg-secondary/40">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-4 rounded-xl p-4 text-left transition-colors hover:bg-secondary/60"
        aria-expanded={open}
      >
        <span className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
          <PlayCircle className="h-8 w-8" />
          <span className="absolute inset-0 -z-10 animate-ping rounded-full bg-primary/10" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold">Setup guide video</span>
          <span className="mt-0.5 block text-xs text-muted-foreground">
            {open
              ? "Playing below — watch how to set up and use your account."
              : "Click here to watch a short video that shows how to set up your account."}
          </span>
        </span>
        {open ? <ChevronUp className="h-5 w-5 shrink-0 text-muted-foreground" /> : <ChevronDown className="h-5 w-5 shrink-0 text-muted-foreground" />}
      </button>
      {open ? (
        <div className="px-4 pb-4">
          {embed ? (
            <div className="aspect-video w-full overflow-hidden rounded-lg border border-border bg-black">
              <iframe
                src={embed}
                title="Setup guide"
                className="h-full w-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            </div>
          ) : (
            <a href={url} target="_blank" rel="noreferrer" className="block break-all text-sm font-medium text-primary underline">
              {url}
            </a>
          )}
        </div>
      ) : null}
    </div>
  );
}

/**
 * Delivered items for an order:
 *  1. Credentials first — one block per account, numbered 1..N like the supplier delivered them.
 *     Document links are shown as file cards, exactly the way the supplier provides them.
 *  2. Then the setup-guide video card.
 */
export function DeliveryPanel({
  content,
  guideVideoUrl,
}: {
  content: unknown;
  guideVideoUrl?: string | null;
}) {
  const items = deliveredItems(content);
  const link = String(guideVideoUrl ?? "").trim();
  const embed = youtubeEmbedUrl(guideVideoUrl);

  if (!items.length && !link) return null;

  return (
    <div className="space-y-3">
      {items.map((item, i) => {
        const doc = docLinkOf(item);
        return doc ? (
          <DocCard key={i} link={doc} index={items.length > 1 ? i + 1 : undefined} />
        ) : (
          <CredentialBlock key={i} text={item} index={items.length > 1 ? i + 1 : undefined} />
        );
      })}

      {link ? <VideoGuideCard url={link} embed={embed} /> : null}
    </div>
  );
}

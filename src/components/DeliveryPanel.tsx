import { useState } from "react";
import { Copy, PlayCircle } from "lucide-react";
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

/**
 * Delivered credentials for an order, with an optional setup-guide video below.
 * Renders nothing when there is neither delivery content nor a guide link.
 */
export function DeliveryPanel({
  content,
  guideVideoUrl,
}: {
  content: unknown;
  guideVideoUrl?: string | null;
}) {
  const [showGuide, setShowGuide] = useState(false);
  const text = deliveredText(content);
  const embed = youtubeEmbedUrl(guideVideoUrl);
  const link = String(guideVideoUrl ?? "").trim();

  if (!text && !link) return null;

  return (
    <div className="space-y-3">
      {text ? (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-semibold">Your delivery</p>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => {
                void navigator.clipboard.writeText(text);
                toast.success("Copied");
              }}
            >
              <Copy className="mr-1.5 h-3.5 w-3.5" /> Copy
            </Button>
          </div>
          <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-lg border border-border bg-background p-3 text-xs">
            {text}
          </pre>
        </div>
      ) : null}

      {link ? (
        <div className="space-y-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="w-full sm:w-auto"
            onClick={() => setShowGuide((v) => !v)}
          >
            <PlayCircle className="mr-1.5 h-4 w-4" />
            {showGuide ? "Hide setup guide" : "Setup guide video"}
          </Button>
          {showGuide ? (
            embed ? (
              <div className="aspect-video w-full overflow-hidden rounded-xl border border-border bg-black">
                <iframe
                  src={embed}
                  title="Setup guide"
                  className="h-full w-full"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              </div>
            ) : (
              <a
                href={link}
                target="_blank"
                rel="noreferrer"
                className="block break-all text-sm font-medium text-primary underline"
              >
                {link}
              </a>
            )
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

import { useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { uploadSiteAsset } from "@/lib/uploads.functions";
import { cn } from "@/lib/utils";

type Props = {
  value: string;
  onChange: (url: string) => void;
  placeholder?: string;
  compact?: boolean;
};

function readAsBase64(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read the file."));
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.readAsDataURL(file);
  });
}

/** Image field: upload a file from the device, or paste a public image URL. */
export function ImageUploadField({ value, onChange, placeholder = "Image URL", compact }: Props) {
  const upload = useServerFn(uploadSiteAsset);
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  async function pick(file: File | undefined | null) {
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      toast.error("File is too large (max 4 MB).");
      return;
    }
    setBusy(true);
    try {
      const dataBase64 = await readAsBase64(file);
      const res = await upload({
        data: { filename: file.name, contentType: file.type, dataBase64 },
      });
      onChange(res.url);
      toast.success("Image uploaded");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div className={cn("flex gap-2", compact ? "items-center" : "flex-col items-stretch")}>
      <div className="flex items-center gap-2">
        {value ? (
          <img
            src={value}
            alt=""
            loading="lazy"
            decoding="async"
            className="h-10 w-14 shrink-0 rounded border border-border bg-secondary/40 object-contain"
          />
        ) : null}
        <Input
          value={value}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value.trim())}
        />
      </div>

      <div className="flex items-center gap-2">
        <input
          ref={inputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif,image/avif,image/svg+xml,image/x-icon"
          className="hidden"
          onChange={(e) => void pick(e.target.files?.[0])}
        />
        <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => inputRef.current?.click()}>
          {busy ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Upload className="mr-1.5 h-4 w-4" />}
          {busy ? "Uploading…" : "Upload"}
        </Button>
        {value ? (
          <Button type="button" size="sm" variant="ghost" onClick={() => onChange("")}>
            <Trash2 className="mr-1.5 h-4 w-4" />
            Remove
          </Button>
        ) : null}
      </div>
    </div>
  );
}

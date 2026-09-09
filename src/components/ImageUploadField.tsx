import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type Props = {
  value: string;
  onChange: (url: string) => void;
  placeholder?: string;
  compact?: boolean;
};

/** Image field: paste a public image URL (uploads are disabled on this project). */
export function ImageUploadField({ value, onChange, placeholder = "Image URL", compact }: Props) {
  return (
    <div className={cn("flex items-center gap-2", compact ? "" : "flex-col items-stretch")}>
      <Input
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value.trim())}
      />
    </div>
  );
}

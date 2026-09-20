import { cn } from "@/lib/utils";

export function bdt(n: unknown) {
  return `৳${Number(n ?? 0).toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
}

export function when(value: string | null) {
  if (!value) return "—";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleString();
}

const TONES: Record<string, string> = {
  SUCCESS: "bg-success/15 text-success",
  VERIFIED: "bg-success/15 text-success",
  DELIVERED: "bg-success/15 text-success",
  delivered: "bg-success/15 text-success",
  PENDING: "bg-muted text-muted-foreground",
  NONE: "bg-muted text-muted-foreground",
  pending: "bg-muted text-muted-foreground",
  PROCESSING: "bg-primary/15 text-primary",
  INITIALIZED: "bg-primary/15 text-primary",
  CUSTOMER_REDIRECTED: "bg-primary/15 text-primary",
  IPN_RECEIVED: "bg-primary/15 text-primary",
  RECEIVED: "bg-primary/15 text-primary",
  PROCESSED: "bg-primary/15 text-primary",
  VERIFYING: "bg-primary/15 text-primary",
  RETRYING: "bg-warning/15 text-warning",
  FAILED: "bg-destructive/15 text-destructive",
  failed: "bg-destructive/15 text-destructive",
  NOT_PAID: "bg-destructive/10 text-destructive",
  AMOUNT_MISMATCH: "bg-destructive/15 text-destructive",
  CANCELLED: "bg-destructive/10 text-destructive",
  EXPIRED: "bg-destructive/10 text-destructive",
  VERIFICATION_FAILED: "bg-destructive/15 text-destructive",
};

export function StatusBadge({ status }: { status: string }) {
  return (
    <span
      className={cn(
        "inline-flex rounded-full px-2 py-0.5 text-[0.7rem] font-bold uppercase tracking-wide",
        TONES[status] ?? "bg-secondary text-secondary-foreground",
      )}
    >
      {status.replace(/_/g, " ")}
    </span>
  );
}

import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";

import { AdminShell, AdminPanel } from "@/components/AdminShell";
import { StatusBadge, bdt, when } from "@/components/forwarding/bits";
import { fwdListTransactions, fwdListWebsites } from "@/lib/forwarding/admin.functions";

export const Route = createFileRoute("/admin/forwarding/transactions")({
  head: () => ({
    meta: [
      { title: "Forwarded Transactions — EPS Forwarding" },
      { name: "description", content: "Every payment forwarded to EPS on behalf of a connected website." },
      { name: "robots", content: "noindex, nofollow" },
      { property: "og:title", content: "Forwarded Transactions — EPS Forwarding" },
      { property: "og:description", content: "Forwarded payment ledger." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: TransactionsPage,
});

const STATUSES = ["", "PENDING", "PROCESSING", "SUCCESS", "FAILED", "CANCELLED", "EXPIRED", "VERIFICATION_FAILED"];

function TransactionsPage() {
  const listTx = useServerFn(fwdListTransactions);
  const listSites = useServerFn(fwdListWebsites);
  const [websiteId, setWebsiteId] = useState("");
  const [status, setStatus] = useState("");

  const { data: sitesData } = useQuery({ queryKey: ["fwd-websites"], queryFn: () => listSites() });
  const { data, isLoading } = useQuery({
    queryKey: ["fwd-transactions", websiteId, status],
    queryFn: () =>
      listTx({ data: { ...(websiteId ? { websiteId } : {}), ...(status ? { status } : {}), limit: 200 } }),
  });

  const rows = data?.transactions ?? [];

  return (
    <AdminShell title="Forwarded Transactions" subtitle="Mapping of every payment back to its originating website">
      <AdminPanel
        title="Transactions"
        action={
          <div className="flex flex-wrap gap-2">
            <select
              className="h-9 rounded-md border border-border bg-background px-2 text-sm"
              value={websiteId}
              onChange={(e) => setWebsiteId(e.target.value)}
            >
              <option value="">All websites</option>
              {(sitesData?.websites ?? []).map((w) => (
                <option key={w.id} value={w.id}>
                  {w.website_code}
                </option>
              ))}
            </select>
            <select
              className="h-9 rounded-md border border-border bg-background px-2 text-sm"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s || "All statuses"}
                </option>
              ))}
            </select>
          </div>
        }
      >
        {isLoading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[60rem] text-sm">
              <thead className="text-left text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="py-2">Website</th>
                  <th>Order ID</th>
                  <th>Merchant transaction</th>
                  <th>EPS transaction</th>
                  <th>Amount</th>
                  <th>Verified</th>
                  <th>Status</th>
                  <th>Created</th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={8} className="py-6 text-center text-muted-foreground">
                      Nothing here yet.
                    </td>
                  </tr>
                )}
                {rows.map((t) => (
                  <tr key={t.id} className="border-t border-border/60 align-top">
                    <td className="py-2 font-semibold">{t.website_code}</td>
                    <td>{t.order_id}</td>
                    <td className="font-mono text-xs">{t.merchant_transaction_id}</td>
                    <td className="font-mono text-xs">{t.eps_transaction_id ?? "—"}</td>
                    <td>{bdt(t.amount)}</td>
                    <td>{t.verified_amount === null ? "—" : bdt(t.verified_amount)}</td>
                    <td>
                      <StatusBadge status={t.status} />
                      {t.error && <p className="mt-1 max-w-[16rem] text-[0.7rem] text-muted-foreground">{t.error}</p>}
                    </td>
                    <td className="whitespace-nowrap text-xs text-muted-foreground">{when(t.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </AdminPanel>
    </AdminShell>
  );
}

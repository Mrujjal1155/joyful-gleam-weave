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

const STATUSES = [
  "",
  "PENDING",
  "INITIALIZED",
  "PROCESSING",
  "CUSTOMER_REDIRECTED",
  "IPN_RECEIVED",
  "SUCCESS",
  "FAILED",
  "CANCELLED",
  "EXPIRED",
  "VERIFICATION_FAILED",
];

function TransactionsPage() {
  const listTx = useServerFn(fwdListTransactions);
  const listSites = useServerFn(fwdListWebsites);
  const [websiteId, setWebsiteId] = useState("");
  const [status, setStatus] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");

  const { data: sitesData } = useQuery({ queryKey: ["fwd-websites"], queryFn: () => listSites() });
  const { data, isLoading } = useQuery({
    queryKey: ["fwd-transactions", websiteId, status, search],
    queryFn: () =>
      listTx({
        data: {
          ...(websiteId ? { websiteId } : {}),
          ...(status ? { status } : {}),
          ...(search ? { search } : {}),
          limit: 200,
        },
      }),
  });

  const rows = data?.transactions ?? [];

  return (
    <AdminShell title="Forwarded Transactions" subtitle="Mapping of every payment back to its originating website">
      <AdminPanel
        title="Transactions"
        action={
          <div className="grid w-full gap-2 sm:flex sm:w-auto sm:flex-wrap">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setSearch(searchInput.trim());
              }}
              className="grid grid-cols-[minmax(0,1fr)_auto] gap-2"
            >
              <input
                className="h-9 min-w-0 rounded-md border border-border bg-background px-2 text-sm sm:w-56"
                placeholder="Search payment id / order / EPS id"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
              />
              <button
                type="submit"
                className="h-9 rounded-md border border-border px-3 text-sm font-semibold hover:bg-muted"
              >
                Search
              </button>
            </form>
            <select
              className="h-9 min-w-0 rounded-md border border-border bg-background px-2 text-sm"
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
              className="h-9 min-w-0 rounded-md border border-border bg-background px-2 text-sm"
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
          <>
          <div className="grid gap-3 lg:hidden">
            {rows.length === 0 ? <p className="py-4 text-center text-sm text-muted-foreground">Nothing here yet.</p> : null}
            {rows.map((t) => (
              <article key={t.id} className="rounded-lg border border-border/70 bg-background/60 p-3 text-sm">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold">{t.website_name}</p>
                    <p className="text-xs text-muted-foreground">{t.website_code}</p>
                  </div>
                  <StatusBadge status={t.status} />
                </div>
                <dl className="mt-3 grid gap-2 border-t border-border/60 pt-3 text-xs">
                  <div><dt className="text-muted-foreground">Original order</dt><dd className="break-all font-mono">{t.order_id}</dd></div>
                  <div><dt className="text-muted-foreground">Central payment</dt><dd className="break-all font-mono font-semibold">{t.central_payment_id}</dd></div>
                  <div><dt className="text-muted-foreground">EPS merchant transaction</dt><dd className="break-all font-mono">{t.merchant_transaction_id}</dd></div>
                  <div className="grid grid-cols-2 gap-2"><span><dt className="text-muted-foreground">Amount</dt><dd>{bdt(t.amount)}</dd></span><span><dt className="text-muted-foreground">Created</dt><dd>{when(t.created_at)}</dd></span></div>
                </dl>
                <div className="mt-3 flex flex-wrap gap-2 border-t border-border/60 pt-3"><StatusBadge status={t.ipn_status} /><StatusBadge status={t.verification_status} /><StatusBadge status={t.webhook_status} /></div>
                {t.error ? <p className="mt-2 break-words text-xs text-destructive">{t.error}</p> : null}
              </article>
            ))}
          </div>
          <div className="hidden overflow-x-auto lg:block">
            <table className="w-full min-w-[78rem] text-sm">
              <thead className="text-left text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="py-2">Source website</th>
                  <th>Original order</th>
                  <th>Central payment</th>
                  <th>EPS merchant tx</th>
                  <th>EPS transaction</th>
                  <th>Amount</th>
                  <th>Payment</th>
                  <th>IPN</th>
                  <th>Verification</th>
                  <th>Webhook</th>
                  <th>Created</th>
                  <th>Paid</th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={12} className="py-6 text-center text-muted-foreground">
                      Nothing here yet.
                    </td>
                  </tr>
                )}
                {rows.map((t) => (
                  <tr key={t.id} className="border-t border-border/60 align-top">
                    <td className="py-2">
                      <span className="font-semibold">{t.website_name}</span>
                      <p className="text-[0.7rem] text-muted-foreground">{t.website_code}</p>
                    </td>
                    <td className="font-mono text-xs">{t.order_id}</td>
                    <td className="font-mono text-xs font-semibold">{t.central_payment_id}</td>
                    <td className="font-mono text-xs">{t.merchant_transaction_id}</td>
                    <td className="font-mono text-xs">{t.eps_transaction_id ?? "—"}</td>
                    <td>
                      {bdt(t.amount)}
                      {t.verified_amount !== null && (
                        <p className="text-[0.7rem] text-muted-foreground">verified {bdt(t.verified_amount)}</p>
                      )}
                    </td>
                    <td>
                      <StatusBadge status={t.status} />
                      {t.error && <p className="mt-1 max-w-[16rem] text-[0.7rem] text-muted-foreground">{t.error}</p>}
                    </td>
                    <td>
                      <StatusBadge status={t.ipn_status} />
                    </td>
                    <td>
                      <StatusBadge status={t.verification_status} />
                    </td>
                    <td>
                      <StatusBadge status={t.webhook_status} />
                    </td>
                    <td className="whitespace-nowrap text-xs text-muted-foreground">{when(t.created_at)}</td>
                    <td className="whitespace-nowrap text-xs text-muted-foreground">{when(t.paid_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </AdminPanel>
    </AdminShell>
  );
}

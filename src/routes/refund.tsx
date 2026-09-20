import { createFileRoute } from "@tanstack/react-router";
import { LegalPage } from "@/components/LegalPage";
import { productionUrlFor } from "@/lib/site-url";

export const Route = createFileRoute("/refund")({
  head: () => ({
    meta: [
      { title: "Refund Policy — Lovable Credit" },
      {
        name: "description",
        content:
          "When you get a refund, when the warranty applies and how to claim it for orders placed on lovableCredit.com.",
      },
      { property: "og:title", content: "Refund Policy — Lovable Credit" },
      { property: "og:description", content: "Refunds, replacements and warranty claims explained." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { property: "og:url", content: productionUrlFor("/refund") },
    ],
    links: [{ rel: "canonical", href: productionUrlFor("/refund") }],
  }),
  component: () => (
    <LegalPage titleKey="site_page_refund_title" bodyKey="site_page_refund_body" badge="Risk-free ordering" />
  ),
});

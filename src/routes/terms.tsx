import { createFileRoute } from "@tanstack/react-router";
import { LegalPage } from "@/components/LegalPage";
import { productionUrlFor } from "@/lib/site-url";

export const Route = createFileRoute("/terms")({
  head: () => ({
    meta: [
      { title: "Terms of Service — Lovable Credit" },
      {
        name: "description",
        content:
          "The rules for buying, receiving and using digital subscriptions and accounts purchased from lovableCredit.com.",
      },
      { property: "og:title", content: "Terms of Service — Lovable Credit" },
      { property: "og:description", content: "Orders, payments, delivery, warranty and acceptable use." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { property: "og:url", content: productionUrlFor("/terms") },
    ],
    links: [{ rel: "canonical", href: productionUrlFor("/terms") }],
  }),
  component: () => (
    <LegalPage titleKey="site_page_terms_title" bodyKey="site_page_terms_body" badge="Clear and fair terms" />
  ),
});

import { createFileRoute } from "@tanstack/react-router";
import { LegalPage } from "@/components/LegalPage";
import { productionUrlFor } from "@/lib/site-url";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy Policy — Lovable Credit" },
      {
        name: "description",
        content:
          "How lovableCredit.com collects, uses, stores and protects your personal information when you buy digital products.",
      },
      { property: "og:title", content: "Privacy Policy — Lovable Credit" },
      { property: "og:description", content: "What data we collect, why we need it and how we keep it safe." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { property: "og:url", content: productionUrlFor("/privacy") },
    ],
    links: [{ rel: "canonical", href: productionUrlFor("/privacy") }],
  }),
  component: () => (
    <LegalPage titleKey="site_page_privacy_title" bodyKey="site_page_privacy_body" badge="Your data, protected" />
  ),
});

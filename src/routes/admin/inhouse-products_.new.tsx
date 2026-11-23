import { createFileRoute } from "@tanstack/react-router";
import { InhouseEditorScreen } from "@/components/InhouseProductScreens";

export const Route = createFileRoute("/admin/inhouse-products_/new")({
  head: () => ({ meta: [
    { title: "Create In-house Product — Online Safety Tips BD Admin" },
    { name: "description", content: "Create a digital product with an image, sale price, category and setup instructions." },
    { property: "og:title", content: "Create In-house Product — Online Safety Tips BD Admin" },
    { property: "og:description", content: "Add a stock-backed digital product to your store." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex, nofollow" },
  ] }),
  component: () => <InhouseEditorScreen />,
});
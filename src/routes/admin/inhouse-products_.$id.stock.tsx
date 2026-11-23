import { createFileRoute } from "@tanstack/react-router";
import { InhouseStockScreen } from "@/components/InhouseProductScreens";

export const Route = createFileRoute("/admin/inhouse-products_/$id/stock")({
  head: () => ({ meta: [
    { title: "In-house Stock & Delivery — Online Safety Tips BD Admin" },
    { name: "description", content: "Upload unique account stock in seven formats and inspect sold-item history." },
    { property: "og:title", content: "In-house Stock & Delivery — Online Safety Tips BD Admin" },
    { property: "og:description", content: "Manage bulk stock with automatic one-time delivery." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex, nofollow" },
  ] }),
  component: StockPage,
});
function StockPage() { const { id } = Route.useParams(); return <InhouseStockScreen productId={id} />; }
import { createFileRoute } from "@tanstack/react-router";
import { InhouseEditorScreen } from "@/components/InhouseProductScreens";

export const Route = createFileRoute("/admin/inhouse-products_/$id/edit")({
  head: () => ({ meta: [
    { title: "Edit In-house Product — Online Safety Tips BD Admin" },
    { name: "description", content: "Update product images, prices, category, notes and activation." },
    { property: "og:title", content: "Edit In-house Product — Online Safety Tips BD Admin" },
    { property: "og:description", content: "Manage your own digital product details." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex, nofollow" },
  ] }),
  component: EditPage,
});
function EditPage() { const { id } = Route.useParams(); return <InhouseEditorScreen productId={id} />; }
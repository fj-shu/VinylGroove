import { localizeMeta } from "@/lib/localization";
import { createFileRoute } from "@tanstack/react-router";
import { AdminShell } from "@/components/admin/AdminShell";
import { AdminShopEditor } from "@/components/admin/AdminShops";
export const Route = createFileRoute("/admin_/shops_/$shopId")({
  head: ({ match }) => ({
    meta: localizeMeta(match.context.language, [
      { title: "Edit shop — VinylGroove" },
      { name: "robots", content: "noindex" },
    ]),
  }),
  component: Page,
});
function Page() {
  const { shopId } = Route.useParams();
  return (
    <AdminShell>
      <AdminShopEditor key={shopId} id={shopId} />
    </AdminShell>
  );
}

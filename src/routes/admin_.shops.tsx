import { localizeMeta } from "@/lib/localization";
import { createFileRoute } from "@tanstack/react-router";
import { AdminShell } from "@/components/admin/AdminShell";
import { AdminShopList } from "@/components/admin/AdminShops";
export const Route = createFileRoute("/admin_/shops")({
  head: ({ match }) => ({
    meta: localizeMeta(match.context.language, [
      { title: "Manage shops — VinylGroove" },
      { name: "robots", content: "noindex" },
    ]),
  }),
  component: () => (
    <AdminShell>
      <AdminShopList />
    </AdminShell>
  ),
});

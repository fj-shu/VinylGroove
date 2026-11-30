import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { adminQuery } from "@/lib/catalog.functions";
import { shopPresentation, type ShopDetail } from "@/lib/catalog-model";
import { unwrap } from "@/lib/catalog-client";
import { AdminShell } from "@/components/admin/AdminShell";
import { ShopView } from "@/components/ShopView";
export const Route = createFileRoute("/admin_/shops_/$shopId_/preview")({
  head: () => ({
    meta: [
      { title: "Private preview — VinylGroove" },
      { name: "robots", content: "noindex,nofollow" },
    ],
  }),
  loader: async ({ params }) => {
    const result = await adminQuery({ data: { kind: "shop", id: params.shopId } });
    if (!result.ok && [401, 403].includes(result.status)) throw redirect({ to: "/admin/login" });
    return unwrap<ShopDetail>(result);
  },
  component: Page,
});
function Page() {
  const detail = Route.useLoaderData();
  return (
    <AdminShell>
      <Link
        to="/admin/shops/$shopId"
        params={{ shopId: detail.id }}
        className="text-sm text-primary underline"
      >
        ← Back to editor
      </Link>
      <ShopView detail={shopPresentation(detail)} preview />
    </AdminShell>
  );
}

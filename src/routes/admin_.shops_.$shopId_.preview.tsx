import { localizeMeta } from "@/lib/localization";
import { useI18n } from "@/lib/language-context";
import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { adminQuery } from "@/lib/catalog.functions";
import { shopPresentation, type ShopDetail } from "@/lib/catalog-model";
import { unwrap } from "@/lib/catalog-client";
import { AdminShell } from "@/components/admin/AdminShell";
import { ShopView } from "@/components/ShopView";
export const Route = createFileRoute("/admin_/shops_/$shopId_/preview")({
  loader: async ({ params }): Promise<ShopDetail> => {
    const result = await adminQuery({ data: { kind: "shop", id: params.shopId } });
    if (!result.ok && [401, 403].includes(result.status)) throw redirect({ to: "/admin/login" });
    return unwrap<ShopDetail>(result);
  },
  head: ({ match }) => ({
    meta: localizeMeta(match.context.language, [
      { title: "Private preview — VinylGroove" },
      { name: "robots", content: "noindex,nofollow" },
    ]),
  }),
  component: Page,
});
function Page() {
  const { t } = useI18n();

  const detail = Route.useLoaderData();
  if (!detail)
    return (
      <AdminShell>
        <p role="status">{t("Loading shop draft…")}</p>
      </AdminShell>
    );
  return (
    <AdminShell>
      <Link
        to="/admin/shops/$shopId"
        params={{ shopId: detail.id }}
        className="text-sm text-primary underline"
      >
        {t("← Back to editor")}
      </Link>
      <ShopView detail={shopPresentation(detail)} preview />
    </AdminShell>
  );
}

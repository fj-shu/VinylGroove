import { localizeMeta, translate } from "@/lib/localization";
import { createFileRoute, notFound } from "@tanstack/react-router";
import { fetchCatalogShop } from "@/lib/catalog-client";
import { ShopView } from "@/components/ShopView";

export const Route = createFileRoute("/explore_/store/$storeId")({
  loader: async ({ params }) => {
    const detail = await fetchCatalogShop(params.storeId);
    if (!detail) throw notFound();
    return { store: detail.store, detail };
  },
  head: ({ loaderData, match }) => ({
    meta: localizeMeta(
      match.context.language,
      loaderData
        ? [
            {
              title: `${loaderData.store.name}, ${translate(match.context.language, loaderData.store.city)} — VinylGroove`,
            },
            {
              name: "description",
              content: translate(match.context.language, "Dig through the crates at {0} in {1}.", [
                loaderData.store.name,
                translate(match.context.language, loaderData.store.city),
              ]),
            },
            { property: "og:title", content: `${loaderData.store.name} — VinylGroove` },
            {
              property: "og:description",
              content: translate(match.context.language, "Record shop in {0}, {1}.", [
                translate(match.context.language, loaderData.store.city),
                translate(match.context.language, loaderData.store.country),
              ]),
            },
          ]
        : [{ title: "Record shop — VinylGroove" }, { name: "robots", content: "noindex" }],
    ),
  }),
  component: StorePage,
});

function StorePage() {
  const { detail } = Route.useLoaderData();
  return <ShopView detail={detail} />;
}

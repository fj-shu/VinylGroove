import { createFileRoute, notFound } from "@tanstack/react-router";
import { fetchCatalogShop } from "@/lib/catalog-client";
import { ShopView } from "@/components/ShopView";

export const Route = createFileRoute("/explore_/store/$storeId")({
  loader: async ({ params }) => {
    const detail = await fetchCatalogShop(params.storeId);
    if (!detail) throw notFound();
    return { store: detail.store, detail };
  },
  head: ({ loaderData }) => ({
    meta: loaderData
      ? [
          { title: `${loaderData.store.name}, ${loaderData.store.city} — VinylGroove` },
          {
            name: "description",
            content: `Dig through the crates at ${loaderData.store.name} in ${loaderData.store.city}.`,
          },
          { property: "og:title", content: `${loaderData.store.name} — VinylGroove` },
          {
            property: "og:description",
            content: `Record shop in ${loaderData.store.city}, ${loaderData.store.country}.`,
          },
        ]
      : [{ title: "Record shop — VinylGroove" }, { name: "robots", content: "noindex" }],
  }),
  component: StorePage,
});

function StorePage() {
  const { detail } = Route.useLoaderData();
  return <ShopView detail={detail} />;
}

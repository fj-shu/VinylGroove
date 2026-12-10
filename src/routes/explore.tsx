import { fetchCatalogShops } from "@/lib/catalog-client";
import {
  createFileRoute,
  Link,
  useNavigate,
  useRouter,
  useRouterState,
} from "@tanstack/react-router";
import { WORLD, type Store } from "@/lib/records";
import { WorldMap } from "@/components/WorldMap";
import { RegionalMap } from "@/components/RegionalMap";
import { RecordShopIcon } from "@/components/RecordShopIcon";
import { getExplorationMap } from "@/lib/exploration-map";

type Search = {
  continent?: string | undefined;
  country?: string | undefined;
  city?: string | undefined;
};

export const Route = createFileRoute("/explore")({
  validateSearch: (s: Record<string, unknown>): Search => ({
    continent: typeof s["continent"] === "string" ? (s["continent"] as string) : undefined,
    country: typeof s["country"] === "string" ? (s["country"] as string) : undefined,
    city: typeof s["city"] === "string" ? (s["city"] as string) : undefined,
  }),
  loaderDeps: ({ search }) => ({ continent: search.continent, country: search.country }),
  loader: async ({ deps }) => {
    const continent = WORLD.find((c) => c.id === deps.continent);
    const country = continent?.countries.find((c) => c.name === deps.country);
    const map = continent ? await getExplorationMap(continent.id, country?.name) : null;
    let shops: Store[] = [];
    let shopsUnavailable = false;
    if (country) {
      try {
        shops = await fetchCatalogShops(country.name);
      } catch {
        shopsUnavailable = true;
      }
    }
    return { map, shops, shopsUnavailable };
  },
  head: () => ({
    meta: [
      { title: "Explore Record Shops — VinylGroove" },
      {
        name: "description",
        content:
          "Travel the world map, choose a city and walk into its record shops to dig through crates.",
      },
      { property: "og:title", content: "Explore Record Shops — VinylGroove" },
      { property: "og:description", content: "Choose a city and dig through its record shops." },
    ],
  }),
  component: ExplorePage,
});

function ExplorePage() {
  const { continent, country, city: requestedCity } = Route.useSearch();
  const { map, shops, shopsUnavailable } = Route.useLoaderData();
  const navigate = useNavigate({ from: "/explore" });
  const router = useRouter();
  const retrying = useRouterState({ select: (state) => state.isLoading });
  const cont = WORLD.find((c) => c.id === continent);
  const co = cont?.countries.find((c) => c.name === country);
  const city = co?.cities.includes(requestedCity ?? "") ? requestedCity : undefined;

  const crumbs = [
    { label: "World", search: {} },
    cont && { label: cont.name, search: { continent } },
    co && { label: co.name, search: { continent, country } },
    city && { label: city, search: { continent, country, city } },
  ].filter(Boolean) as { label: string; search: Search }[];

  const shopList =
    co && city && !shopsUnavailable ? (
      <section
        id="record-shops"
        className="atlas-shop-section"
        aria-label={`Record shops in ${city}`}
      >
        <h2>Record shops in {city}</h2>
        <div className="atlas-shop-list">
          {shops
            .filter((shop) => shop.city === city)
            .map((shop) => (
              <Link
                key={shop.id}
                to="/explore/store/$storeId"
                params={{ storeId: shop.id }}
                className="shop-entry"
                aria-label={`Enter ${shop.name}`}
              >
                <RecordShopIcon name={shop.name} className="shop-entry-icon" />
                <div className="shop-entry-copy">
                  <h3>{shop.name}</h3>
                  <p>
                    {shop.recordCount !== undefined
                      ? `${shop.recordCount} curated albums · Virtual shop`
                      : `${shop.street} · since ${shop.since}`}
                  </p>
                  <p className="shop-vibe">{shop.vibe}</p>
                  <div className="shop-genres">
                    {shop.genres.map((genre) => (
                      <span key={genre}>{genre}</span>
                    ))}
                  </div>
                  <span className="shop-entry-action">Enter shop →</span>
                </div>
              </Link>
            ))}
          {!shops.some((shop) => shop.city === city) && (
            <p className="page-description">No record shops here yet.</p>
          )}
        </div>
      </section>
    ) : null;

  return (
    <div className="record-page home-container explore-page">
      <h1 className="page-title">Explore</h1>
      <nav className="record-breadcrumbs" aria-label="Location">
        {crumbs.map((crumb, index) => (
          <span key={crumb.label}>
            {index > 0 && <span aria-hidden="true">/</span>}
            <Link
              to="/explore"
              search={crumb.search}
              aria-current={index === crumbs.length - 1 ? "page" : undefined}
            >
              {crumb.label}
            </Link>
          </span>
        ))}
      </nav>
      <div className="atlas-body">
        {co && shopsUnavailable && (
          <div role="status" className="record-notice mb-6">
            <p>Record shops are temporarily unavailable. You can still explore the map.</p>
            <button onClick={() => void router.invalidate()} disabled={retrying}>
              {retrying ? "Retrying…" : "Try again"}
            </button>
          </div>
        )}
        {!cont && (
          <>
            <p className="page-description mb-5">Choose a continent to start digging.</p>
            <WorldMap
              names={Object.fromEntries(WORLD.map((item) => [item.id, item.name]))}
              onPick={(id) => navigate({ search: { continent: id } })}
            />
          </>
        )}
        {cont && !co && map && (
          <RegionalMap
            key={cont.id}
            map={map}
            name={cont.name}
            level="country"
            destinations={cont.countries.map((item) => ({
              id: item.name,
              name: item.name,
              detail: `${item.cities.length} cities to explore`,
            }))}
            onPick={(name) => navigate({ search: { continent, country: name } })}
          />
        )}
        {co && map && (
          <RegionalMap
            key={co.name}
            map={map}
            name={co.name}
            level="city"
            selected={city}
            destinations={co.cities.map((name) => ({
              id: name,
              name,
              detail: shopsUnavailable
                ? "Shop list unavailable"
                : `${shops.filter((shop) => shop.city === name).length} record shops`,
            }))}
            onPick={(name) =>
              navigate({ search: { continent, country, city: name }, hash: "record-shops" })
            }
          >
            {shopList}
          </RegionalMap>
        )}
      </div>
    </div>
  );
}

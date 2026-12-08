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

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <p className="font-display text-xs uppercase tracking-widest text-primary">Exploration</p>
      <nav className="mt-1 flex flex-wrap items-center gap-2 font-display text-2xl font-bold sm:text-3xl">
        {crumbs.map((c, i) => (
          <span key={i} className="flex items-center gap-2">
            {i > 0 && <span className="text-muted-foreground">/</span>}
            <Link
              to="/explore"
              search={c.search}
              className={
                i === crumbs.length - 1
                  ? "text-foreground"
                  : "text-muted-foreground hover:text-accent"
              }
            >
              {c.label}
            </Link>
          </span>
        ))}
      </nav>

      <div className="mt-8">
        {co && shopsUnavailable && (
          <div role="status" className="mb-6 rounded-lg border bg-card p-4 text-sm">
            <p>Record shops are temporarily unavailable. You can still explore the map.</p>
            <button
              onClick={() => void router.invalidate()}
              disabled={retrying}
              className="mt-3 rounded border border-primary px-3 py-1.5 text-primary disabled:opacity-50"
            >
              {retrying ? "Retrying…" : "Try again"}
            </button>
          </div>
        )}
        {!cont && (
          <>
            <p className="mb-4 text-muted-foreground">
              Where do you want to go digging today? Pick a continent.
            </p>
            <WorldMap
              names={Object.fromEntries(WORLD.map((c) => [c.id, c.name]))}
              onPick={(id) => navigate({ search: { continent: id } })}
            />
          </>
        )}
        {cont && !co && map && (
          <>
            <p className="mb-4 text-muted-foreground">
              Pick a highlighted country to find your next record shop.
            </p>
            <RegionalMap
              key={cont.id}
              map={map}
              name={cont.name}
              level="country"
              destinations={cont.countries.map((c) => ({
                id: c.name,
                name: c.name,
                detail: `${c.cities.length} cities to explore`,
              }))}
              onPick={(name) => navigate({ search: { continent, country: name } })}
            />
          </>
        )}
        {co && map && (
          <>
            <p className="mb-4 text-muted-foreground">
              Explore {co.name}. Pick a city on the map to start digging.
            </p>
            <RegionalMap
              key={co.name}
              map={map}
              name={co.name}
              level="city"
              selected={city}
              destinations={co.cities.map((c) => ({
                id: c,
                name: c,
                detail: shopsUnavailable
                  ? "Shop list unavailable"
                  : `${shops.filter((s) => s.city === c).length} record shops`,
              }))}
              onPick={(name) =>
                navigate({ search: { continent, country, city: name }, hash: "record-shops" })
              }
            />
          </>
        )}
        {co && city && !shopsUnavailable && (
          <section
            id="record-shops"
            className="mt-10 scroll-mt-24 space-y-4"
            aria-label={`Record shops in ${city}`}
          >
            <h2 className="text-2xl font-bold">Record shops in {city}</h2>
            <p className="text-muted-foreground">Every crate is a mystery until you walk in.</p>
            {shops
              .filter((s) => s.city === city)
              .map((s) => (
                <Link
                  key={s.id}
                  to="/explore/store/$storeId"
                  params={{ storeId: s.id }}
                  className="group flex flex-col gap-3 rounded-lg border bg-card p-5 transition hover:border-primary sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-center gap-4">
                    <RecordShopIcon name={s.name} />
                    <div>
                      <h3 className="text-lg font-bold group-hover:text-accent">{s.name}</h3>
                      <p className="text-sm text-muted-foreground">
                        {s.recordCount !== undefined
                          ? `${s.recordCount} curated albums · Virtual shop`
                          : `${s.street} · since ${s.since}`}
                      </p>
                      <p className="text-sm italic text-foreground/70">{s.vibe}</p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1 sm:max-w-xs sm:justify-end">
                    {s.genres.map((g) => (
                      <span
                        key={g}
                        className="rounded-full border px-2 py-0.5 text-xs text-muted-foreground"
                      >
                        {g}
                      </span>
                    ))}
                  </div>
                </Link>
              ))}
          </section>
        )}
      </div>
    </div>
  );
}

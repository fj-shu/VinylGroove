import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { WORLD, storesFor } from "@/lib/records";
import { WorldMap } from "@/components/WorldMap";

type Search = { continent?: string | undefined; country?: string | undefined; city?: string | undefined };

export const Route = createFileRoute("/explore")({
  validateSearch: (s: Record<string, unknown>): Search => ({
    continent: typeof s["continent"] === "string" ? (s["continent"] as string) : undefined,
    country: typeof s["country"] === "string" ? (s["country"] as string) : undefined,
    city: typeof s["city"] === "string" ? (s["city"] as string) : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Explore Record Shops — Wax Universe" },
      { name: "description", content: "Travel the world map, choose a city and walk into its record shops to dig through crates." },
      { property: "og:title", content: "Explore Record Shops — Wax Universe" },
      { property: "og:description", content: "Choose a city and dig through its record shops." },
    ],
  }),
  component: ExplorePage,
});

function ExplorePage() {
  const { continent, country, city } = Route.useSearch();
  const navigate = useNavigate({ from: "/explore" });
  const cont = WORLD.find((c) => c.id === continent);
  const co = cont?.countries.find((c) => c.name === country);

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
            <Link to="/explore" search={c.search} className={i === crumbs.length - 1 ? "text-foreground" : "text-muted-foreground hover:text-accent"}>{c.label}</Link>
          </span>
        ))}
      </nav>

      <div className="mt-8">
        {!cont && (
          <>
            <p className="mb-4 text-muted-foreground">Where do you want to go digging today? Pick a continent.</p>
            <WorldMap names={Object.fromEntries(WORLD.map((c) => [c.id, c.name]))} onPick={(id) => navigate({ search: { continent: id } })} />
          </>
        )}
        {cont && !co && (
          <Grid items={cont.countries.map((c) => ({ key: c.name, title: c.name, sub: `${c.cities.length} cities`, search: { continent, country: c.name } }))} />
        )}
        {co && !city && (
          <Grid items={co.cities.map((c) => ({ key: c, title: c, sub: `${storesFor(co.name, c).length} record shops`, search: { continent, country, city: c } }))} />
        )}
        {co && city && (
          <div className="space-y-4">
            <p className="text-muted-foreground">Record shops in {city}. Every crate is a mystery until you walk in.</p>
            {storesFor(co.name, city).map((s) => (
              <Link key={s.id} to="/explore/store/$storeId" params={{ storeId: s.id }}
                className="group flex flex-col gap-3 rounded-lg border bg-card p-5 transition hover:border-primary sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-4">
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded bg-wood font-display text-lg font-bold text-cream">{s.name[0]}</div>
                  <div>
                    <h3 className="text-lg font-bold group-hover:text-accent">{s.name}</h3>
                    <p className="text-sm text-muted-foreground">{s.street} · since {s.since}</p>
                    <p className="text-sm italic text-foreground/70">{s.vibe}</p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1 sm:max-w-xs sm:justify-end">
                  {s.genres.map((g) => <span key={g} className="rounded-full border px-2 py-0.5 text-xs text-muted-foreground">{g}</span>)}
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function Grid({ items }: { items: { key: string; title: string; sub: string; search: Search }[] }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((i) => (
        <Link key={i.key} to="/explore" search={i.search} className="group rounded-lg border bg-card p-6 transition hover:-translate-y-1 hover:border-primary">
          <h3 className="text-xl font-bold group-hover:text-accent">{i.title}</h3>
          <p className="mt-1 text-sm text-muted-foreground">{i.sub} →</p>
        </Link>
      ))}
    </div>
  );
}

import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useState } from "react";
import { findStore, storeCrate, WORLD, type Record as Rec } from "@/lib/records";
import { RecordCover } from "@/components/RecordCover";
import { RecordDialog } from "@/components/RecordDialog";

export const Route = createFileRoute("/explore_/store/$storeId")({
  loader: ({ params }) => {
    const store = findStore(params.storeId);
    if (!store) throw notFound();
    return { store };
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
  const { store } = Route.useLoaderData();
  const [selected, setSelected] = useState<Rec | null>(null);
  const continent = WORLD.find((c) => c.countries.some((co) => co.name === store.country))?.id;

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <Link
        to="/explore"
        search={{ continent, country: store.country, city: store.city }}
        className="font-display text-xs text-muted-foreground hover:text-foreground"
      >
        ← Shops in {store.city}
      </Link>
      <h1 className="mt-2 text-3xl font-bold sm:text-4xl">{store.name}</h1>
      <p className="text-muted-foreground">
        {store.recordCount !== undefined
          ? `${store.city}, ${store.country} · ${store.recordCount} curated albums`
          : `${store.street}, ${store.city}`}{" "}
        · {store.vibe}
      </p>
      {store.recordCount !== undefined && (
        <p className="mt-3 text-xs text-primary">
          Real album artwork and catalog details · Simulated audio on the turntable
        </p>
      )}

      <div className="mt-10 space-y-12">
        {store.genres.map((g) => (
          <Crate key={g} genre={g} records={storeCrate(store.id, g)} onPick={setSelected} />
        ))}
      </div>
      {selected && <RecordDialog record={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}

function Crate({
  genre,
  records,
  onPick,
}: {
  genre: string;
  records: Rec[];
  onPick: (r: Rec) => void;
}) {
  const [front, setFront] = useState(0);
  return (
    <section>
      <div className="mb-3 flex items-baseline justify-between">
        <h2 className="text-xl font-bold">{genre}</h2>
        <span className="font-display text-xs text-muted-foreground">
          {front + 1} / {records.length} · hover to flip through
        </span>
      </div>
      <div className="relative isolate rounded-lg bg-wood p-4 pb-0 shadow-deep">
        <div className="flex h-56 items-end overflow-x-auto overflow-y-hidden pb-6 pt-8 sm:h-64">
          {records.map((r, i) => {
            const isFront = i === front;
            return (
              <button
                key={r.id}
                onMouseEnter={() => setFront(i)}
                onFocus={() => setFront(i)}
                onClick={() => (isFront ? onPick(r) : setFront(i))}
                className="relative -mr-24 w-36 shrink-0 transition-all duration-300 last:mr-0 sm:-mr-28 sm:w-44"
                style={{
                  zIndex: isFront ? 50 : records.length - Math.abs(i - front),
                  transform: isFront
                    ? "translateY(-28px) rotate(-2deg)"
                    : `translateY(${Math.min(Math.abs(i - front) * 2, 12)}px) rotate(${i < front ? -6 : 4}deg)`,
                }}
                aria-label={`${r.title} by ${r.artist}`}
              >
                <RecordCover record={r} className="aspect-square w-full rounded-sm shadow-record" />
                {isFront && (
                  <span className="absolute -bottom-6 left-0 right-0 truncate text-center text-xs text-cream">
                    {r.artist} — {r.title}
                  </span>
                )}
              </button>
            );
          })}
          <div className="w-24 shrink-0" />
        </div>
        <div className="-mx-4 h-4 rounded-b-lg bg-wood-dark" />
      </div>
    </section>
  );
}

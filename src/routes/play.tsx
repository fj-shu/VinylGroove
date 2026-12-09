import { createFileRoute, Link } from "@tanstack/react-router";
import { fetchCatalogAlbum, useCatalogRecords } from "@/lib/catalog-client";
import { useCollection } from "@/lib/collection";
import { Turntable } from "@/components/Turntable";
import { Sleeve } from "@/components/Sleeve";
import { RecordCover } from "@/components/RecordCover";
import { RecordMetadata } from "@/components/RecordMetadata";
import { SpotifyTurntable } from "@/components/SpotifyTurntable";
import { isSpotifyCollectionRecord } from "@/lib/spotify-collection";

export const Route = createFileRoute("/play")({
  validateSearch: (s: Record<string, unknown>) => ({
    record: typeof s["record"] === "string" ? (s["record"] as string) : undefined,
    ...(s["source"] === "demo" || s["source"] === "spotify"
      ? { source: s["source"] as "demo" | "spotify" }
      : {}),
  }),
  loaderDeps: ({ search }) => ({ record: search.record }),
  loader: async ({ deps, context }) => ({
    selected: deps.record ? await fetchCatalogAlbum(context.queryClient, deps.record) : null,
  }),
  head: () => ({
    meta: [
      { title: "Turntable — VinylGroove" },
      {
        name: "description",
        content: "Drop the needle, admire the sleeve and flip the record on a virtual turntable.",
      },
      { property: "og:title", content: "Turntable — VinylGroove" },
      {
        property: "og:description",
        content: "Drop the needle, admire the sleeve and flip the record.",
      },
    ],
  }),
  component: PlayPage,
});

function PlayPage() {
  const { record: id, source } = Route.useSearch();
  const { boxes, ready } = useCollection();
  const { selected } = Route.useLoaderData();
  const all = Array.from(new Set(boxes.flatMap((b) => b.recordIds)));
  const { records } = useCatalogRecords([...all, ...(id ? [id] : [])], selected ? [selected] : []);
  const record = (id ? records.get(id) : null) ?? selected;
  const audioSource = record?.catalog && source === "spotify" ? "spotify" : "demo";
  const loadingLocalAlbum = !!id && isSpotifyCollectionRecord(id) && !ready;

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      {record ? (
        <>
          <div className="mb-8">
            <p className="font-display text-xs uppercase tracking-widest text-primary">
              Now on the platter
            </p>
            <h1 className="text-3xl font-bold">{record.title}</h1>
            <p className="text-muted-foreground">
              {record.artist} · {record.year || "—"}
              {!isSpotifyCollectionRecord(record.id) && ` · ${record.genre}`}
            </p>
            <RecordMetadata record={record} audioSource={audioSource} showPlaybackSummary={false} />
          </div>
          {record.catalog && (
            <nav aria-label="Audio source" className="mb-6 flex flex-wrap gap-2">
              {(["demo", "spotify"] as const).map((value) => (
                <Link
                  key={value}
                  to="/play"
                  search={{ record: record.id, source: value }}
                  replace
                  aria-current={audioSource === value ? "true" : undefined}
                  className={`rounded border px-4 py-2 font-display text-xs ${audioSource === value ? "border-primary bg-primary text-primary-foreground" : "border-border text-muted-foreground"}`}
                >
                  {value === "spotify" ? "Spotify" : "Simulated audio"}
                </Link>
              ))}
            </nav>
          )}
          {audioSource === "spotify" ? (
            <SpotifyTurntable record={record} />
          ) : !record.sides.A.length && !record.sides.B.length ? (
            <p role="status" className="rounded border p-5 text-muted-foreground">
              Refresh the album metadata before using the simulated turntable.
            </p>
          ) : (
            <div className="grid items-start gap-12 lg:grid-cols-[1fr_380px]">
              <Turntable key={record.id} record={record} />
              <Sleeve record={record} />
            </div>
          )}
        </>
      ) : (
        <div className="mb-8">
          <h1 className="text-3xl font-bold">
            {loadingLocalAlbum ? "Loading album…" : id ? "Record unavailable" : "Pick a record"}
          </h1>
          <p className="text-muted-foreground">
            {loadingLocalAlbum
              ? "Restoring your selected Spotify edition."
              : "Choose something from your boxes to put on the turntable."}
          </p>
        </div>
      )}
      {all.length > 0 && (
        <div className="mt-14">
          <p className="mb-3 font-display text-xs uppercase tracking-widest text-muted-foreground">
            From your collection
          </p>
          <div className="flex gap-4 overflow-x-auto pb-4">
            {all.map((rid) => (
              <Link
                key={rid}
                to="/play"
                search={{ record: rid }}
                className={`w-28 shrink-0 ${rid === id ? "opacity-40" : ""}`}
              >
                {records.get(rid) && (
                  <RecordCover
                    record={records.get(rid)!}
                    className="aspect-square w-full rounded-sm shadow-record transition hover:-translate-y-1"
                  />
                )}
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

import { createFileRoute, Link } from "@tanstack/react-router";
import { getRecord } from "@/lib/records";
import { useCollection } from "@/lib/collection";
import { Turntable } from "@/components/Turntable";
import { Sleeve } from "@/components/Sleeve";
import { RecordCover } from "@/components/RecordCover";
import { RecordMetadata } from "@/components/RecordMetadata";

export const Route = createFileRoute("/play")({
  validateSearch: (s: Record<string, unknown>) => ({
    record: typeof s["record"] === "string" ? (s["record"] as string) : undefined,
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
  const { record: id } = Route.useSearch();
  const { boxes } = useCollection();
  const record = id ? getRecord(id) : null;
  const all = Array.from(new Set(boxes.flatMap((b) => b.recordIds)));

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
              {record.artist} · {record.year} · {record.genre}
            </p>
            <RecordMetadata record={record} />
          </div>
          <div className="grid items-start gap-12 lg:grid-cols-[1fr_380px]">
            <Turntable record={record} />
            <Sleeve record={record} />
          </div>
        </>
      ) : (
        <div className="mb-8">
          <h1 className="text-3xl font-bold">Pick a record</h1>
          <p className="text-muted-foreground">
            Choose something from your boxes to put on the turntable.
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
                <RecordCover
                  record={getRecord(rid)}
                  className="aspect-square w-full rounded-sm shadow-record transition hover:-translate-y-1"
                />
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

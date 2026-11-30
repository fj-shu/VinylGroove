import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { collection, useCollection } from "@/lib/collection";
import { useCatalogRecords } from "@/lib/catalog-client";
import { RecordCover } from "@/components/RecordCover";

export const Route = createFileRoute("/collection")({
  head: () => ({
    meta: [
      { title: "Your Collection — VinylGroove" },
      { name: "description", content: "Your boxes of vinyl records, one box at a time." },
      { property: "og:title", content: "Your Collection — VinylGroove" },
      { property: "og:description", content: "Your boxes of vinyl records, one box at a time." },
    ],
  }),
  component: CollectionPage,
});

function CollectionPage() {
  const { boxes, ready } = useCollection();
  const { records, isLoading, error } = useCatalogRecords(boxes.flatMap((box) => box.recordIds));
  const [open, setOpen] = useState<string | null>(null);
  const [name, setName] = useState("");
  const box = boxes.find((b) => b.id === open);

  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-display text-xs uppercase tracking-widest text-primary">
            Your collection
          </p>
          <h1 className="text-3xl font-bold">{box ? box.name : "Boxes"}</h1>
        </div>
        {box ? (
          <button
            onClick={() => setOpen(null)}
            className="font-display text-sm text-muted-foreground hover:text-foreground"
          >
            ← All boxes
          </button>
        ) : (
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              collection.addBox(name.trim());
              setName("");
            }}
          >
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="New box name"
              className="rounded border bg-background px-3 py-2 text-sm"
            />
            <button className="rounded bg-primary px-4 font-display text-sm text-primary-foreground">
              + Box
            </button>
          </form>
        )}
      </div>

      {error && (
        <p role="alert" className="mt-4 text-sm text-destructive">
          {error.message}
        </p>
      )}
      {!ready ? null : !box ? (
        <div className="mt-10 grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
          {boxes.map((b) => {
            const first = b.recordIds[0] ? records.get(b.recordIds[0]) : null;
            return (
              <button key={b.id} onClick={() => setOpen(b.id)} className="group text-left">
                <div className="relative aspect-[4/3] rounded-md bg-wood p-4 shadow-deep">
                  <div className="absolute left-1/2 top-4 w-[62%] -translate-x-1/2 transition-transform duration-300 group-hover:-translate-y-4">
                    {first ? (
                      <RecordCover
                        record={first}
                        className="aspect-square w-full rounded-sm shadow-record"
                      />
                    ) : (
                      <div className="aspect-square w-full rounded-sm border-2 border-dashed border-cream/40" />
                    )}
                  </div>
                  <div className="absolute inset-x-0 bottom-0 h-[45%] rounded-b-md bg-wood-dark shadow-deep">
                    <div className="flex h-full items-center justify-between px-4">
                      <span className="font-display text-sm font-bold text-cream">{b.name}</span>
                      <span className="text-xs text-cream/70">{b.recordIds.length} records</span>
                    </div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="mt-8">
          {box.recordIds.length === 0 && (
            <p className="text-muted-foreground">
              This box is empty.{" "}
              <Link to="/explore" className="text-primary underline">
                Go digging
              </Link>{" "}
              to fill it.
            </p>
          )}
          <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-5">
            {box.recordIds.map((id) => {
              const r = records.get(id);
              if (!r)
                return (
                  <div key={id} className="rounded border p-4 text-sm text-muted-foreground">
                    {isLoading ? "Loading album…" : "Album unavailable"}
                    <button
                      className="mt-2 block underline"
                      onClick={() => collection.removeRecord(box.id, id)}
                    >
                      Remove from box
                    </button>
                  </div>
                );
              return (
                <div key={id} className="group">
                  <Link to="/play" search={{ record: id }}>
                    <RecordCover
                      record={r}
                      className="aspect-square w-full rounded-sm shadow-record transition group-hover:-translate-y-1"
                    />
                  </Link>
                  <p className="mt-2 truncate text-sm font-medium">{r.title}</p>
                  <div className="flex justify-between text-xs text-muted-foreground">
                    <span className="truncate">{r.artist}</span>
                    <button
                      onClick={() => collection.removeRecord(box.id, id)}
                      className="hover:text-destructive"
                    >
                      remove
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
          <button
            onClick={() => {
              collection.removeBox(box.id);
              setOpen(null);
            }}
            className="mt-12 text-xs text-muted-foreground hover:text-destructive"
          >
            Delete this box
          </button>
        </div>
      )}
    </div>
  );
}

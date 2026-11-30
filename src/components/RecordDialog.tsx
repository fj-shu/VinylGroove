import { Link } from "@tanstack/react-router";
import { useState } from "react";
import type { Record } from "@/lib/records";
import { collection, useCollection } from "@/lib/collection";
import { RecordCover } from "./RecordCover";
import { RecordMetadata } from "./RecordMetadata";

export function RecordDialog({
  record,
  onClose,
  readOnly = false,
}: {
  record: Record;
  onClose: () => void;
  readOnly?: boolean;
}) {
  const { boxes } = useCollection();
  const [newName, setNewName] = useState("");
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`${record.title} record details`}
        className="grid max-h-[90dvh] w-full max-w-2xl gap-6 overflow-y-auto rounded-lg border bg-card p-6 shadow-deep sm:grid-cols-2"
        onClick={(e) => e.stopPropagation()}
      >
        <RecordCover record={record} className="aspect-square w-full rounded-sm shadow-record" />
        <div className="flex flex-col gap-3">
          <div>
            <p className="font-display text-xs uppercase tracking-widest text-primary">
              {record.genre} · {record.year || "—"}
            </p>
            <h3 className="text-xl font-bold">{record.title}</h3>
            <p className="text-muted-foreground">{record.artist}</p>
          </div>
          <RecordMetadata record={record} />
          {record.curatorNote && (
            <p className="rounded bg-muted p-3 text-sm">{record.curatorNote}</p>
          )}
          {readOnly ? (
            <p className="text-sm text-muted-foreground">
              Publish the shop before collecting or playing its new albums.
            </p>
          ) : (
            <>
              <Link
                to="/play"
                search={{ record: record.id }}
                className="rounded-md bg-primary px-4 py-2 text-center font-display text-sm text-primary-foreground hover:opacity-90"
              >
                ▶ Listen on the turntable
              </Link>
              <p className="mt-2 font-display text-xs uppercase tracking-widest text-muted-foreground">
                Put in a box
              </p>
              <div className="flex max-h-40 flex-col gap-1 overflow-auto">
                {boxes.map((b) => {
                  const has = b.recordIds.includes(record.id);
                  return (
                    <button
                      key={b.id}
                      onClick={() =>
                        has
                          ? collection.removeRecord(b.id, record.id)
                          : collection.addRecord(b.id, record.id)
                      }
                      className={`flex justify-between rounded border px-3 py-1.5 text-sm transition ${has ? "border-primary bg-primary/15 text-accent" : "hover:bg-muted"}`}
                    >
                      <span>{b.name}</span>
                      <span>{has ? "✓ In box" : "+ Add"}</span>
                    </button>
                  );
                })}
              </div>
              <form
                className="flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  const id = collection.addBox(newName.trim());
                  collection.addRecord(id, record.id);
                  setNewName("");
                }}
              >
                <input
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  aria-label="New box name"
                  placeholder="New box name"
                  className="min-w-0 flex-1 rounded border bg-background px-3 py-1.5 text-sm"
                />
                <button className="rounded border border-primary px-3 text-sm text-primary hover:bg-primary hover:text-primary-foreground">
                  Create
                </button>
              </form>
            </>
          )}
          <button
            onClick={onClose}
            className="mt-auto text-sm text-muted-foreground hover:text-foreground"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

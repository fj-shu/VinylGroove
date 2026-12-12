import { useI18n } from "@/lib/language-context";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { Archive, Check, Play, Plus } from "lucide-react";
import type { Record } from "@/lib/records";
import { collection, useCollection } from "@/lib/collection";
import { RecordCover } from "./RecordCover";
import { RecordMetadata } from "./RecordMetadata";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "./ui/dialog";

export function RecordDialog({
  record,
  onClose,
  readOnly = false,
}: {
  record: Record;
  onClose: () => void;
  readOnly?: boolean;
}) {
  const { t } = useI18n();

  const { boxes } = useCollection();
  const [newName, setNewName] = useState("");
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="block max-h-[90dvh] w-[calc(100%-2rem)] max-w-3xl overflow-y-auto rounded-lg bg-card p-5 shadow-deep sm:max-w-3xl sm:p-7">
        <p className="mb-6 pr-8 font-display text-xs uppercase tracking-widest text-muted-foreground">
          {t("Record details")}
        </p>
        <div className="grid items-start gap-7 sm:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] sm:gap-8">
          <div className="min-w-0 break-words space-y-6">
            <RecordCover
              record={record}
              className="mx-auto aspect-square w-full max-w-72 rounded-sm shadow-record sm:max-w-none"
            />
            {!!record.catalog?.sources.length && (
              <section aria-label={t("Sources")} className="space-y-3">
                <h3 className="font-display text-xs uppercase tracking-widest text-muted-foreground">
                  {t("Sources")}
                </h3>
                <RecordMetadata
                  record={record}
                  section="sources"
                  className="text-sm leading-relaxed"
                />
              </section>
            )}
          </div>
          <div className="min-w-0 space-y-6">
            <div>
              <DialogTitle className="break-words text-2xl leading-tight sm:text-3xl">
                {record.title}
              </DialogTitle>
              <DialogDescription className="mt-2 break-words text-base leading-relaxed">
                {record.artist}
              </DialogDescription>
            </div>
            {(record.catalog?.editionNote || record.catalog?.releaseNote) && (
              <section aria-label={t("Edition")} className="space-y-2">
                <h3 className="font-display text-xs uppercase tracking-widest text-muted-foreground">
                  {t("Edition")}
                </h3>
                <RecordMetadata
                  record={record}
                  section="edition"
                  className="space-y-2 text-sm leading-relaxed"
                />
              </section>
            )}
            {record.label.trim() && (
              <dl className="grid grid-cols-[5rem_minmax(0,1fr)] items-baseline gap-3">
                <dt className="font-display text-xs uppercase tracking-widest text-muted-foreground">
                  {t("Label")}
                </dt>
                <dd className="break-words text-sm leading-relaxed text-muted-foreground">
                  {record.label}
                </dd>
              </dl>
            )}
            {record.curatorNote && (
              <section aria-label={t("Shop note")} className="space-y-2 rounded-md bg-muted p-4">
                <h3 className="font-display text-xs uppercase tracking-widest text-muted-foreground">
                  {t("Shop note")}
                </h3>
                <p className="whitespace-pre-line break-words text-sm leading-relaxed">
                  {record.curatorNote}
                </p>
              </section>
            )}
            {readOnly ? (
              <div className="space-y-3 border-t pt-5">
                <RecordMetadata
                  record={record}
                  section="notices"
                  className="space-y-2 text-xs leading-relaxed"
                />
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {t("Publish the shop before collecting or playing its new albums.")}
                </p>
              </div>
            ) : (
              <>
                <section aria-label={t("Playback")} className="space-y-3 border-t pt-5">
                  <RecordMetadata
                    record={record}
                    section="notices"
                    className="space-y-2 text-xs leading-relaxed"
                  />
                  <Link
                    to="/play"
                    search={{ record: record.id }}
                    className="flex min-h-11 items-center justify-center gap-2 rounded-md bg-primary px-4 py-3 text-center font-display text-sm text-primary-foreground hover:opacity-90"
                  >
                    <Play className="size-4 shrink-0" aria-hidden="true" />{" "}
                    {t(" Listen on the turntable")}
                  </Link>
                </section>
                <section aria-label={t("Collection")} className="space-y-3">
                  <h3 className="font-display text-xs uppercase tracking-widest text-muted-foreground">
                    {t("Add to a box")}
                  </h3>
                  <div className="flex max-h-44 flex-col gap-2 overflow-auto">
                    {boxes.map((b) => {
                      const has = b.recordIds.includes(record.id);
                      return (
                        <button
                          key={b.id}
                          aria-pressed={has}
                          onClick={() =>
                            has
                              ? collection.removeRecord(b.id, record.id)
                              : collection.addRecord(b.id, record.id)
                          }
                          className={`flex min-h-11 items-center justify-between gap-3 rounded-md border px-3 py-2.5 text-left text-sm transition ${has ? "border-primary bg-primary/15 text-accent" : "hover:bg-muted"}`}
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            <Archive className="size-4 shrink-0" aria-hidden="true" />
                            <span className="min-w-0 break-words">{b.name}</span>
                          </span>
                          <span className="flex shrink-0 items-center gap-1 text-xs text-primary">
                            {has ? (
                              <Check className="size-3.5" aria-hidden="true" />
                            ) : (
                              <Plus className="size-3.5" aria-hidden="true" />
                            )}
                            {has ? t("In box") : t("Add")}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <form
                    className="flex gap-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!newName.trim()) return;
                      const id = collection.addBox(newName.trim());
                      collection.addRecord(id, record.id);
                      setNewName("");
                    }}
                  >
                    <input
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      aria-label={t("New box name")}
                      placeholder={t("New box name")}
                      required
                      className="min-h-11 min-w-0 flex-1 rounded-md border bg-background px-3 py-2 text-base sm:text-sm"
                    />
                    <button
                      disabled={!newName.trim()}
                      className="min-h-11 rounded-md border border-primary px-3 text-sm text-primary hover:bg-primary hover:text-primary-foreground disabled:opacity-40"
                    >
                      {t("Create")}
                    </button>
                  </form>
                </section>
              </>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

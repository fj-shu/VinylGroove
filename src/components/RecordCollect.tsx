import { useI18n } from "@/lib/language-context";
import { useState } from "react";
import { Archive, Check, Plus } from "lucide-react";
import { collection, useCollection } from "@/lib/collection";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";

export function RecordCollect({
  recordId,
  title,
  beforeSave,
}: {
  recordId: string;
  title: string;
  beforeSave?: (() => void) | undefined;
}) {
  const { t, te } = useI18n();

  const { boxes, ready } = useCollection();
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const collected = boxes.some((box) => box.recordIds.includes(recordId));
  const save = (boxId?: string) => {
    setError("");
    setNotice("");
    try {
      beforeSave?.();
      const target = boxId ?? collection.addBox(name.trim());
      collection.addRecord(target, recordId);
      if (!boxId) setName("");
      setNotice("Added to collection.");
    } catch {
      setError("Could not save this album. Check your browser storage and try again.");
    }
  };
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          aria-label={t("Add to collection")}
          className="flex min-h-10 items-center justify-center gap-2 rounded border px-3 py-2 text-sm text-primary hover:bg-muted"
        >
          {collected ? (
            <Check className="size-4" aria-hidden="true" />
          ) : (
            <Plus className="size-4" aria-hidden="true" />
          )}
          <span>{t("Collect")}</span>
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="max-h-[var(--radix-popover-content-available-height)] w-72 max-w-[calc(100vw-2rem)] space-y-4 overflow-y-auto"
        aria-label={t("Add album to collection")}
      >
        <div>
          <h3 className="font-display text-sm">{t("Add to a box")}</h3>
          <p className="mt-1 truncate text-xs text-muted-foreground">{title}</p>
        </div>
        {error && (
          <p role="alert" className="text-xs text-destructive">
            {te(error)}
          </p>
        )}
        {notice && (
          <p role="status" className="text-xs text-accent">
            {t(notice)}
          </p>
        )}
        <div className="max-h-48 space-y-2 overflow-y-auto">
          {boxes.map((box) => {
            const has = box.recordIds.includes(recordId);
            return (
              <button
                key={box.id}
                disabled={has || !ready}
                onClick={() => save(box.id)}
                className="flex min-h-11 w-full items-center justify-between gap-3 rounded border px-3 py-2 text-left text-sm hover:bg-muted disabled:opacity-70"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <Archive className="size-4 shrink-0" aria-hidden="true" />
                  <span className="min-w-0 break-words">{box.name}</span>
                </span>
                {has ? (
                  <Check className="size-4 shrink-0 text-primary" aria-label={t("In box")} />
                ) : (
                  <Plus className="size-4 shrink-0" aria-hidden="true" />
                )}
              </button>
            );
          })}
        </div>
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (name.trim()) save();
          }}
        >
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            aria-label={t("New collection box name")}
            placeholder={t("New box name")}
            required
            className="min-h-11 min-w-0 flex-1 rounded border bg-background px-3 py-2 text-base sm:text-sm"
          />
          <button
            disabled={!ready || !name.trim()}
            className="rounded border border-primary px-3 text-sm text-primary disabled:opacity-40"
          >
            {t("Create")}
          </button>
        </form>
      </PopoverContent>
    </Popover>
  );
}

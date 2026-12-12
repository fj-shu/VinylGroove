import { useI18n } from "@/lib/language-context";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { WORLD, type Record as Rec } from "@/lib/records";
import type { PublicShop } from "@/lib/catalog-model";
import { RecordCover } from "./RecordCover";
import { RecordDialog } from "./RecordDialog";
import { useCatalogRecords } from "@/lib/catalog-client";

export function ShopView({ detail, preview = false }: { detail: PublicShop; preview?: boolean }) {
  const { t } = useI18n();

  const { store } = detail;
  const fresh = useCatalogRecords(preview ? [] : detail.records.map((r) => r.id), detail.records);
  const records = detail.records.map((record) => ({
    ...(fresh.records.get(record.id) ?? record),
    genre: record.genre,
    ...(record.curatorNote ? { curatorNote: record.curatorNote } : {}),
  }));
  const [selected, setSelected] = useState<Rec | null>(null);
  const continent = WORLD.find((c) => c.countries.some((co) => co.name === store.country))?.id;
  return (
    <div className="record-page home-container shop-page">
      {preview && (
        <p role="status" className="mb-5 rounded border border-primary p-4 text-sm text-primary">
          {t("Private draft preview — visitors cannot see these changes until you publish.")}
        </p>
      )}
      <Link
        to="/explore"
        search={{ continent, country: store.country, city: store.city }}
        className="font-display text-xs text-muted-foreground"
      >
        {t("← Shops in ")}
        {t(store.city)}
      </Link>
      <h1 className="page-title mt-3">{store.name}</h1>
      <p className="text-muted-foreground">
        {t(store.city)}, {t(store.country)} · {t(store.vibe)}
      </p>
      {store.recordCount !== undefined && (
        <p className="mt-3 text-xs text-primary">
          {store.recordCount}{" "}
          {t(" curated albums · Virtual record shop · Spotify or simulated audio")}
        </p>
      )}
      {detail.archived && !preview ? (
        <p role="status" className="mt-8 rounded border p-6">
          {t(
            "This shop has been archived. Albums you collected are still available in your collection.",
          )}
        </p>
      ) : (
        <div className="mt-10 space-y-12">
          {store.genres.map((genre) => {
            const crate = records.filter((record) => record.genre === genre);
            return crate.length ? (
              <Crate key={genre} genre={genre} records={crate} onPick={setSelected} />
            ) : (
              <p key={genre} className="text-sm text-muted-foreground">
                {t(genre === "World" ? "genre.World" : genre)}
                {t(": no albums in this crate yet.")}
              </p>
            );
          })}
        </div>
      )}
      {selected && (
        <RecordDialog
          record={records.find((r) => r.id === selected.id) ?? selected}
          onClose={() => setSelected(null)}
          readOnly={preview}
        />
      )}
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
  const { t } = useI18n();

  const [front, setFront] = useState(0);
  return (
    <section>
      <div className="mb-3 flex items-baseline justify-between">
        <h2 className="text-xl font-bold">{t(genre === "World" ? "genre.World" : genre)}</h2>
        <span className="font-display text-xs text-muted-foreground">
          {front + 1} / {records.length} {t(" · hover to flip through")}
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
                onClick={() => onPick(r)}
                className={`relative shrink-0 transition-transform duration-300 ${isFront ? "w-36 sm:w-44" : "w-12 sm:w-14"}`}
                style={{
                  zIndex: isFront ? 50 : records.length - Math.abs(i - front),
                  transform: isFront
                    ? "translateY(-28px) rotate(-2deg)"
                    : `translateY(${Math.min(Math.abs(i - front) * 2, 12)}px) rotate(${i < front ? -6 : 4}deg)`,
                }}
                aria-label={t("{0} by {1}", [r.title, r.artist])}
              >
                <RecordCover
                  record={r}
                  className="pointer-events-none aspect-square w-36 max-w-none rounded-sm shadow-record sm:w-44"
                />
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

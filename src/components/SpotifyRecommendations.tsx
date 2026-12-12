import { useI18n } from "@/lib/language-context";
import { useEffect, useState } from "react";
import { useCollection } from "@/lib/collection";
import { useCatalogRecords } from "@/lib/catalog-client";
import { linkedSpotifyAlbum } from "@/lib/spotify-catalog";
import { RecordCover } from "./RecordCover";

export function SpotifyRecommendations({ onSearch }: { onSearch: (query: string) => void }) {
  const { t } = useI18n();

  const { boxes } = useCollection();
  const ids = [...new Set(boxes.flatMap((box) => box.recordIds))].sort();
  const collectionKey = JSON.stringify(ids);
  const { records } = useCatalogRecords(ids);
  const [order, setOrder] = useState<string[]>([]);

  useEffect(() => {
    const current: string[] = JSON.parse(collectionKey);
    setOrder((previous) => {
      const retained = previous.filter((id) => current.includes(id));
      const added = current.filter((id) => !previous.includes(id));
      // Shuffle once on entry. Later collection changes retain the existing order.
      for (let index = added.length - 1; index > 0; index--) {
        const other = Math.floor(Math.random() * (index + 1));
        [added[index], added[other]] = [added[other]!, added[index]!];
      }
      return retained.length === previous.length && !added.length
        ? previous
        : [...retained, ...added];
    });
  }, [collectionKey]);

  const seen = new Set<string>();
  const recommended = order
    .flatMap((id) => {
      const record = records.get(id);
      if (!record || record.catalog?.metadataStatus === "unavailable") return [];
      const spotifyId = record.catalog?.spotifyAlbumId || linkedSpotifyAlbum(record.id);
      const identity = spotifyId ? `spotify:${spotifyId}` : `record:${id}`;
      if (seen.has(identity)) return [];
      seen.add(identity);
      return [record];
    })
    .slice(0, 5);

  if (!recommended.length) return null;
  return (
    <section aria-label={t("Recommended")} className="spotify-recommendations border-t pt-6">
      <h3 className="font-display text-base">{t("Recommended")}</h3>
      <div className="flex gap-3 overflow-x-auto pb-2">
        {recommended.map((record) => (
          <button
            key={record.id}
            onClick={() => onSearch(`${record.artist} ${record.title}`)}
            aria-label={t("Search {0} by {1}", [record.title, record.artist])}
            className="w-28 min-w-0 shrink-0 rounded-sm transition-shadow hover:ring-2 hover:ring-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary sm:w-auto"
          >
            <RecordCover
              record={record}
              showText={false}
              className="aspect-square w-full rounded-sm shadow-record"
            />
          </button>
        ))}
      </div>
    </section>
  );
}

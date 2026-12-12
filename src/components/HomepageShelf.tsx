import { useI18n } from "@/lib/language-context";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { fetchCatalogShop } from "@/lib/catalog-client";
import { DRAGON_GROOVE_STORE_ID } from "@/lib/dragon-groove";
import { sampleShelfRecords } from "@/lib/homepage-shelf";
import { RecordDialog } from "./RecordDialog";
import { RecordShelf } from "./RecordShelf";

export function HomepageShelf() {
  const { t } = useI18n();

  const [mounted, setMounted] = useState(false);
  const [sample, setSample] = useState<string[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  useEffect(() => setMounted(true), []);
  const shop = useQuery({
    queryKey: ["catalog", "shop", DRAGON_GROOVE_STORE_ID],
    queryFn: () => fetchCatalogShop(DRAGON_GROOVE_STORE_ID),
    enabled: mounted,
    staleTime: 60000,
    refetchOnWindowFocus: false,
    retry: 1,
  });
  useEffect(() => {
    if (shop.data !== undefined)
      setSample(
        (current) =>
          current ??
          sampleShelfRecords(shop.data?.archived ? [] : (shop.data?.records ?? [])).map(
            (record) => record.id,
          ),
      );
  }, [shop.data]);

  const available = new Map(
    (shop.data?.archived ? [] : (shop.data?.records ?? [])).map((record) => [record.id, record]),
  );
  const records = (sample ?? []).flatMap((id) => {
    const record = available.get(id);
    return record ? [record] : [];
  });
  const selected = selectedId ? records.find((record) => record.id === selectedId) : null;
  const loading = !shop.isError && sample === null;

  return (
    <section className="home-shelf home-container" aria-labelledby="home-shelf-title">
      {records.length ? (
        <RecordShelf
          records={records}
          onSelect={(record) => setSelectedId(record.id)}
          dialogOpen={!!selected}
        />
      ) : (
        <>
          <div className="home-shelf-heading">
            <h2 id="home-shelf-title">{t("On the shelf")}</h2>
          </div>
          {loading ? (
            <div className="home-shelf-loading" role="status">
              <span className="sr-only">{t("Loading records")}</span>
              {Array.from({ length: 8 }, (_, index) => (
                <span key={index} aria-hidden="true" />
              ))}
            </div>
          ) : shop.isError ? (
            <div className="home-shelf-message" role="status">
              <p>{t("The shelf couldn’t load.")}</p>
              <button type="button" disabled={shop.isFetching} onClick={() => void shop.refetch()}>
                {shop.isFetching ? t("Trying…") : t("Try again")}
              </button>
            </div>
          ) : (
            <p className="home-shelf-message">{t("No records on the shelf yet.")}</p>
          )}
        </>
      )}
      {selected && <RecordDialog record={selected} onClose={() => setSelectedId(null)} />}
    </section>
  );
}

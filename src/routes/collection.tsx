import { localizeMeta } from "@/lib/localization";
import { useI18n } from "@/lib/language-context";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, type CSSProperties } from "react";
import { Archive } from "lucide-react";
import { collection, useCollection } from "@/lib/collection";
import { useCatalogRecords } from "@/lib/catalog-client";
import { RecordCover } from "@/components/RecordCover";

export const Route = createFileRoute("/collection")({
  head: ({ match }) => ({
    meta: localizeMeta(match.context.language, [
      { title: "Your Collection — VinylGroove" },
      { name: "description", content: "Your boxes of vinyl records, one box at a time." },
      { property: "og:title", content: "Your Collection — VinylGroove" },
      { property: "og:description", content: "Your boxes of vinyl records, one box at a time." },
    ]),
  }),
  component: CollectionPage,
});

function CollectionPage() {
  const { t, te } = useI18n();

  const { boxes, ready } = useCollection();
  const { records, isLoading, error } = useCatalogRecords(boxes.flatMap((box) => box.recordIds));
  const [open, setOpen] = useState<string | null>(null);
  const [name, setName] = useState("");
  const box = boxes.find((b) => b.id === open);

  return (
    <div className="record-page home-container collection-page">
      <div className="page-heading">
        <div>
          {box && <p className="page-eyebrow">{t("Your collection")}</p>}
          <h1 className="page-title">{box ? box.name : t("Collection")}</h1>
          <p className="page-description">
            {box ? t("{0} records", [box.recordIds.length]) : t("Your boxes of records.")}
          </p>
        </div>
        {box ? (
          <button onClick={() => setOpen(null)} className="collection-back">
            {t("← All boxes")}
          </button>
        ) : (
          <form
            className="collection-create"
            onSubmit={(event) => {
              event.preventDefault();
              if (!name.trim()) return;
              collection.addBox(name.trim());
              setName("");
            }}
          >
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              aria-label={t("New box name")}
              placeholder={t("New box name")}
              className="record-input"
              required
            />
            <button className="record-button" disabled={!name.trim()}>
              {t("+ Box")}
            </button>
          </form>
        )}
      </div>
      {error && (
        <p role="alert" className="record-notice mb-6">
          {te(error.message)}
        </p>
      )}
      {!ready ? (
        <p role="status" className="page-description">
          {t("Loading your collection…")}
        </p>
      ) : !box ? (
        <div className="collection-boxes">
          {boxes.map((item) => {
            const previews = item.recordIds.slice(0, 3).reverse();
            return (
              <button
                key={item.id}
                onClick={() => setOpen(item.id)}
                className="collection-crate"
                aria-label={t("Open {0}", [item.name])}
              >
                <span className="crate-back" aria-hidden="true" />
                <span className="crate-sleeves" aria-hidden="true">
                  {previews.length ? (
                    previews.map((id, index) => (
                      <span
                        key={id}
                        className="crate-preview"
                        style={
                          {
                            "--record-depth":
                              previews.length === 1 ? 2 : (index * 2) / (previews.length - 1),
                          } as CSSProperties
                        }
                      >
                        {records.get(id) ? (
                          <RecordCover
                            record={records.get(id)!}
                            showText={false}
                            className="h-full w-full"
                          />
                        ) : (
                          <span className="crate-empty">
                            <Archive />
                          </span>
                        )}
                      </span>
                    ))
                  ) : (
                    <span
                      className="crate-preview"
                      style={{ "--record-depth": 2 } as CSSProperties}
                    >
                      <span className="crate-empty">
                        <Archive />
                      </span>
                    </span>
                  )}
                </span>
                <span className="crate-front">
                  <span className="crate-label">
                    <span className="crate-name">{item.name}</span>
                    <span className="crate-label-meta">
                      <span>{t("{0} records", [item.recordIds.length])}</span>
                      <strong>{t("Open box →")}</strong>
                    </span>
                  </span>
                </span>
              </button>
            );
          })}
          {!boxes.length && (
            <p className="page-description">{t("Create a box for your next finds.")}</p>
          )}
        </div>
      ) : (
        <div>
          {!box.recordIds.length && (
            <p className="page-description">
              {t("This box is empty.")}{" "}
              <Link to="/explore" className="text-primary underline">
                {t("Go digging")}
              </Link>{" "}
              {t("to fill it.")}
            </p>
          )}
          <div className="collection-records">
            {box.recordIds.map((id) => {
              const record = records.get(id);
              if (!record)
                return (
                  <div key={id} className="record-notice">
                    <p>{isLoading ? t("Loading album…") : t("Album unavailable")}</p>
                    <button onClick={() => collection.removeRecord(box.id, id)}>
                      {t("Remove from box")}
                    </button>
                  </div>
                );
              return (
                <article key={id} className="collection-record">
                  <Link
                    to="/play"
                    search={{ record: id }}
                    className="collection-record-art"
                    aria-label={t("Play {0} by {1}", [record.title, record.artist])}
                  >
                    <RecordCover
                      record={record}
                      showText={false}
                      className="aspect-square w-full rounded-sm"
                    />
                  </Link>
                  <h2>{record.title}</h2>
                  <div className="collection-record-meta">
                    <span>{record.artist}</span>
                    <button
                      onClick={() => collection.removeRecord(box.id, id)}
                      className="collection-remove"
                      aria-label={t("Remove {0} from {1}", [record.title, box.name])}
                    >
                      {t("Remove")}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
          <button
            onClick={() => {
              collection.removeBox(box.id);
              setOpen(null);
            }}
            className="collection-delete"
          >
            {t("Delete this box")}
          </button>
        </div>
      )}
    </div>
  );
}

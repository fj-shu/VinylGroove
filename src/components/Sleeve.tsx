import { useI18n } from "@/lib/language-context";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import type { Record } from "@/lib/records";
import { fmt } from "@/lib/records";
import { RecordCover } from "./RecordCover";
import { RecordMetadata } from "./RecordMetadata";

const FLIP_INTERVAL = 10000;

type SleeveDetails = Pick<Record, "title" | "artist" | "label"> & {
  year: string | number;
  genre?: string;
  sides: {
    A: { title: string; seconds: number; durationEstimated?: boolean }[];
    B: { title: string; seconds: number; durationEstimated?: boolean }[];
  };
};

export function Sleeve({ record }: { record: Record }) {
  const { t } = useI18n();
  return (
    <aside className="play-sleeve">
      <RecordSleeve
        key={record.id}
        record={{ ...record, year: record.year || "—" }}
        artwork={<RecordCover record={record} className="h-full w-full" />}
        footer={`${record.label} · ${t(record.genre === "World" ? "genre.World" : record.genre)} · ${record.catalog ? t("Virtual A/B sides") : "33⅓ RPM"}`}
      />
      <SleeveMetadata
        edition={
          record.catalog ? (
            <RecordMetadata record={record} section="edition" className="space-y-2" />
          ) : (
            `${record.year || "—"} · 33⅓ RPM`
          )
        }
        label={record.label}
      >
        <RecordMetadata record={record} section="sources" className="space-y-2" />
      </SleeveMetadata>
    </aside>
  );
}

export function SleeveMetadata({
  edition,
  label,
  children,
}: {
  edition: ReactNode;
  label: string;
  children?: ReactNode;
}) {
  const { t } = useI18n();

  return (
    <>
      <dl className="sleeve-metadata">
        <div>
          <dt>{t("Edition")}</dt>
          <dd>{edition}</dd>
        </div>
        {label.trim() && (
          <div>
            <dt>{t("Label")}</dt>
            <dd>{label}</dd>
          </div>
        )}
      </dl>
      {children && <div className="sleeve-sources">{children}</div>}
    </>
  );
}

export function RecordSleeve({
  record,
  artwork,
  footer,
}: {
  record: SleeveDetails;
  artwork: ReactNode;
  footer: string;
}) {
  const { t } = useI18n();

  const [back, setBack] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const flip = useCallback(function flipSleeve() {
    setBack((value) => !value);
    // Cancel immediately on a manual click, including just before an automatic flip.
    clearTimeout(timer.current);
    timer.current = setTimeout(flipSleeve, FLIP_INTERVAL);
  }, []);

  useEffect(() => {
    timer.current = setTimeout(flip, FLIP_INTERVAL);
    return () => clearTimeout(timer.current);
  }, [flip]);
  return (
    <div className="flex flex-col items-center gap-4">
      <div className="sleeve-object w-full max-w-[380px] [perspective:1400px]">
        <button
          onClick={flip}
          className="relative block aspect-square w-full preserve-3d transition-transform duration-700 motion-reduce:transition-none"
          style={{ transform: back ? "rotateY(180deg)" : "none" }}
          aria-label={t("Flip sleeve")}
          aria-pressed={back}
          title={t("Tap to flip the sleeve")}
        >
          <div
            aria-hidden={back}
            className="absolute inset-0 overflow-hidden rounded-sm shadow-deep backface-hidden"
          >
            {artwork}
          </div>
          <div
            aria-hidden={!back}
            className="absolute inset-0 flex flex-col overflow-hidden rounded-sm bg-cream p-6 text-left text-background shadow-deep backface-hidden [transform:rotateY(180deg)]"
          >
            <p className="font-display text-lg font-bold leading-tight">{record.title}</p>
            <p className="text-sm">
              {record.artist} · {record.year}
            </p>
            <div className="mt-4 grid min-h-0 flex-1 grid-cols-2 gap-4 overflow-y-auto text-xs">
              {(["A", "B"] as const).map((s) => (
                <div key={s}>
                  <p className="mb-1 font-display font-bold">
                    {t("SIDE ")}
                    {s}
                  </p>
                  {record.sides[s].map((t, i) => (
                    <p key={i} className="flex justify-between gap-2">
                      <span className="truncate">
                        {i + 1}. {t.title}
                      </span>
                      <span>
                        {t.durationEstimated ? "~" : ""}
                        {fmt(t.seconds)}
                      </span>
                    </p>
                  ))}
                </div>
              ))}
            </div>
            <p className="font-display text-[10px] uppercase tracking-widest opacity-70">
              {footer}
            </p>
          </div>
        </button>
      </div>
      <p className="font-display text-xs uppercase tracking-widest text-muted-foreground">
        {t("Tap the sleeve to flip it")}
      </p>
    </div>
  );
}

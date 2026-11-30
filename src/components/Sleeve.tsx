import { useState, type ReactNode } from "react";
import type { Record } from "@/lib/records";
import { fmt } from "@/lib/records";
import { RecordCover } from "./RecordCover";

type SleeveDetails = Pick<Record, "title" | "artist" | "label"> & {
  year: string | number;
  genre?: string;
  sides: {
    A: { title: string; seconds: number; durationEstimated?: boolean }[];
    B: { title: string; seconds: number; durationEstimated?: boolean }[];
  };
};

export function Sleeve({ record }: { record: Record }) {
  return (
    <RecordSleeve
      key={record.id}
      record={{ ...record, year: record.year || "—" }}
      artwork={<RecordCover record={record} className="h-full w-full" />}
      footer={`${record.label} · ${record.genre} · ${record.catalog ? "Virtual A/B sides" : "33⅓ RPM"}`}
    />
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
  const [back, setBack] = useState(false);
  return (
    <div className="flex flex-col items-center gap-4">
      <div className="w-full max-w-[380px] [perspective:1400px]">
        <button
          onClick={() => setBack((b) => !b)}
          className="relative block aspect-square w-full preserve-3d transition-transform duration-700"
          style={{ transform: back ? "rotateY(180deg)" : "none" }}
          aria-label="Flip sleeve"
          aria-pressed={back}
          title="Tap to flip the sleeve"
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
                  <p className="mb-1 font-display font-bold">SIDE {s}</p>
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
        Tap the sleeve to flip it
      </p>
    </div>
  );
}

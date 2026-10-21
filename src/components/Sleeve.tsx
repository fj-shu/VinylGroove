import { useState } from "react";
import type { Record } from "@/lib/records";
import { fmt } from "@/lib/records";
import { RecordCover } from "./RecordCover";

export function Sleeve({ record }: { record: Record }) {
  const [back, setBack] = useState(false);
  return (
    <div className="flex flex-col items-center gap-4">
      <div className="w-full max-w-[380px] [perspective:1400px]">
        <button
          onClick={() => setBack((b) => !b)}
          className="relative block aspect-square w-full preserve-3d transition-transform duration-700"
          style={{ transform: back ? "rotateY(180deg)" : "none" }}
          aria-label="Flip sleeve"
        >
          <div className="absolute inset-0 overflow-hidden rounded-sm shadow-deep backface-hidden">
            <RecordCover record={record} className="h-full w-full" />
          </div>
          <div className="absolute inset-0 flex flex-col overflow-hidden rounded-sm bg-cream p-6 text-left text-background shadow-deep backface-hidden [transform:rotateY(180deg)]">
            <p className="font-display text-lg font-bold leading-tight">{record.title}</p>
            <p className="text-sm">{record.artist} · {record.year}</p>
            <div className="mt-4 grid flex-1 grid-cols-2 gap-4 text-xs">
              {(["A", "B"] as const).map((s) => (
                <div key={s}>
                  <p className="mb-1 font-display font-bold">SIDE {s}</p>
                  {record.sides[s].map((t, i) => (
                    <p key={i} className="flex justify-between gap-2"><span className="truncate">{i + 1}. {t.title}</span><span>{fmt(t.seconds)}</span></p>
                  ))}
                </div>
              ))}
            </div>
            <p className="font-display text-[10px] uppercase tracking-widest opacity-70">{record.label} · {record.genre} · 33⅓ RPM</p>
          </div>
        </button>
      </div>
      <p className="font-display text-xs uppercase tracking-widest text-muted-foreground">Tap the sleeve to flip it</p>
    </div>
  );
}

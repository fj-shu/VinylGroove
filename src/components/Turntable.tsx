import { useEffect, useRef, useState } from "react";
import type { Record } from "@/lib/records";
import { fmt } from "@/lib/records";
import { VinylAudio } from "@/lib/audio";
import { RecordCover } from "./RecordCover";

// Geometry (px inside a fixed 460x400 deck)
const W = 460, H = 400;
const CX = 200, CY = 200, R = 175;
const PIVOT = { x: 425, y: 55 };
const ARM_LEN = 305;
const REST = 0, START = 22, END = 44;

export function Turntable({ record }: { record: Record }) {
  const [side, setSide] = useState<"A" | "B">("A");
  const [angle, setAngle] = useState(REST);
  const [dragging, setDragging] = useState(false);
  const [flipping, setFlipping] = useState(false);
  const deckRef = useRef<HTMLDivElement>(null);
  const audio = useRef<VinylAudio | null>(null);

  const tracks = record.sides[side];
  const total = tracks.reduce((s, t) => s + t.seconds, 0);
  const onRecord = angle >= START && angle <= END;
  const progress = onRecord ? (angle - START) / (END - START) : 0;
  const elapsed = progress * total;
  let acc = 0, trackIdx = -1;
  if (onRecord) for (let i = 0; i < tracks.length; i++) { if (elapsed < acc + tracks[i]!.seconds || i === tracks.length - 1) { trackIdx = i; break; } acc += tracks[i]!.seconds; }
  const playing = onRecord && !dragging && !flipping && progress < 1;

  useEffect(() => { audio.current = new VinylAudio(); return () => audio.current?.stop(); }, []);
  useEffect(() => { setAngle(REST); setSide("A"); }, [record.id]);

  // audio follows the needle
  useEffect(() => {
    if (playing && trackIdx >= 0) audio.current?.play(tracks[trackIdx]!.seed);
    else audio.current?.stop();
  }, [playing, trackIdx, tracks]);

  // the arm creeps inward while the record plays (sped up 6x for the demo)
  useEffect(() => {
    if (!playing) return;
    let last = performance.now(), id = 0;
    const tick = (now: number) => {
      const dt = (now - last) / 1000; last = now;
      setAngle((a) => Math.min(END, a + ((END - START) * dt * 6) / total));
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [playing, total]);

  const pointerAngle = (e: React.PointerEvent) => {
    const rect = deckRef.current!.getBoundingClientRect();
    const s = rect.width / W;
    const dx = (e.clientX - rect.left) / s - PIVOT.x;
    const dy = (e.clientY - rect.top) / s - PIVOT.y;
    const deg = (Math.atan2(-dx, dy) * 180) / Math.PI;
    return Math.max(REST, Math.min(END, deg));
  };

  const jumpTo = (i: number) => {
    const before = tracks.slice(0, i).reduce((s, t) => s + t.seconds, 0);
    setAngle(START + (before / total) * (END - START) + 0.05);
  };

  const flip = () => {
    setAngle(REST);
    setFlipping(true);
    setTimeout(() => { setSide((s) => (s === "A" ? "B" : "A")); setFlipping(false); }, 600);
  };

  return (
    <div className="flex flex-col items-center gap-6">
      <div className="w-full max-w-[460px]">
        <div ref={deckRef} className="relative origin-top-left" style={{ width: "100%", aspectRatio: `${W}/${H}` }}>
          <div className="absolute inset-0 rounded-xl bg-wood shadow-deep" />
          {/* platter */}
          <div className="absolute rounded-full bg-muted" style={pct(CX - R - 8, CY - R - 8, (R + 8) * 2, (R + 8) * 2)} />
          <div
            className={`absolute transition-transform duration-500 ${flipping ? "[transform:rotateY(180deg)_scale(0.9)]" : ""}`}
            style={pct(CX - R, CY - R, R * 2, R * 2)}
          >
            <div className={`relative h-full w-full ${playing ? "animate-record" : ""}`}>
              <div className="absolute inset-0 vinyl-disc shadow-record" />
              <div className="absolute inset-[33%] overflow-hidden rounded-full">
                <RecordCover record={record} className="h-full w-full" showText={false} />
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center font-display text-[min(2.4vw,10px)] leading-tight text-cream">
                  <span className="rounded bg-background/70 px-1">{record.label}</span>
                  <span className="mt-1 rounded bg-background/70 px-1 text-[1.5em] font-bold">SIDE {side}</span>
                </div>
              </div>
              <div className="absolute left-1/2 top-1/2 h-[3%] w-[3%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-cream" />
            </div>
            <div className="pointer-events-none absolute inset-0 vinyl-shine" />
          </div>
          {/* arm rest */}
          <div className="absolute rounded-full bg-wood-dark" style={pct(PIVOT.x - 10, PIVOT.y + ARM_LEN - 20, 20, 40)} />
          {/* tonearm */}
          <div
            className={`absolute touch-none ${dragging ? "cursor-grabbing" : "cursor-grab"}`}
            style={{ ...pct(PIVOT.x - 8, PIVOT.y, 16, ARM_LEN + 30), transformOrigin: "50% 0", transform: `rotate(${angle}deg)`, transition: dragging || playing ? "none" : "transform 0.4s ease" }}
            onPointerDown={(e) => { (e.target as HTMLElement).setPointerCapture(e.pointerId); setDragging(true); }}
            onPointerMove={(e) => dragging && setAngle(pointerAngle(e))}
            onPointerUp={(e) => { setDragging(false); const a = pointerAngle(e); setAngle(a < START ? REST : a); }}
            aria-label="Tonearm — drag onto the record"
            role="slider"
            aria-valuenow={Math.round(progress * 100)}
          >
            <div className="absolute left-1/2 top-0 h-full w-[25%] -translate-x-1/2 rounded-full bg-cream/90" />
            <div className={`absolute bottom-0 left-1/2 h-[9%] w-[160%] -translate-x-1/2 rounded-sm bg-copper transition-transform ${onRecord && !dragging ? "" : "-translate-y-1"}`} />
          </div>
          <div className="absolute rounded-full border-4 border-copper bg-wood-dark" style={pct(PIVOT.x - 22, PIVOT.y - 22, 44, 44)} />
          <div className="absolute font-display text-[10px] uppercase tracking-widest text-cream/60" style={pct(330, 370, 120, 20)}>
            {dragging ? "cueing…" : playing ? "● playing" : onRecord ? "end of side" : "drag the arm"}
          </div>
        </div>
      </div>

      <div className="flex w-full max-w-[460px] items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-display text-sm text-accent">
            {trackIdx >= 0 ? `${side}${trackIdx + 1}. ${tracks[trackIdx]!.title}` : "Needle up"}
          </p>
          <p className="text-xs text-muted-foreground">{fmt(Math.floor(elapsed))} / {fmt(total)} · Side {side}</p>
        </div>
        <button onClick={flip} className="shrink-0 rounded-md border border-primary px-4 py-2 font-display text-xs uppercase text-primary transition hover:bg-primary hover:text-primary-foreground">
          Flip to side {side === "A" ? "B" : "A"}
        </button>
      </div>

      <ol className="w-full max-w-[460px] space-y-1">
        {tracks.map((t, i) => (
          <li key={i}>
            <button onClick={() => jumpTo(i)} className={`flex w-full justify-between rounded px-3 py-1.5 text-left text-sm transition hover:bg-muted ${i === trackIdx ? "bg-muted text-accent" : ""}`}>
              <span><span className="font-display text-muted-foreground">{side}{i + 1}</span>  {t.title}</span>
              <span className="text-muted-foreground">{fmt(t.seconds)}</span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}

function pct(x: number, y: number, w: number, h: number): React.CSSProperties {
  return { left: `${(x / W) * 100}%`, top: `${(y / H) * 100}%`, width: `${(w / W) * 100}%`, height: `${(h / H) * 100}%` };
}

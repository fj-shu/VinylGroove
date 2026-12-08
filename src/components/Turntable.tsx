import { useEffect, useRef, useState } from "react";
import type { Record } from "@/lib/records";
import { fmt } from "@/lib/records";
import { VinylAudio } from "@/lib/audio";
import { RecordCover } from "./RecordCover";

import {
  TurntableDeck,
  NEEDLE_REST as REST,
  NEEDLE_START as START,
  NEEDLE_END as END,
} from "./TurntableDeck";

export function Turntable({ record }: { record: Record }) {
  const [side, setSide] = useState<"A" | "B">("A");
  const [angle, setAngle] = useState(REST);
  const [dragging, setDragging] = useState(false);
  const [flipping, setFlipping] = useState(false);
  const audio = useRef<VinylAudio | null>(null);
  const flipTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const tracks = record.sides[side];
  const total = tracks.reduce((s, t) => s + t.seconds, 0);
  const onRecord = angle >= START && angle <= END;
  const progress = onRecord ? (angle - START) / (END - START) : 0;
  const elapsed = progress * total;
  let acc = 0,
    trackIdx = -1;
  if (onRecord)
    for (let i = 0; i < tracks.length; i++) {
      if (elapsed < acc + tracks[i]!.seconds || i === tracks.length - 1) {
        trackIdx = i;
        break;
      }
      acc += tracks[i]!.seconds;
    }
  const playing = onRecord && !dragging && !flipping && progress < 1;

  useEffect(() => {
    audio.current = new VinylAudio();
    return () => {
      if (flipTimer.current) clearTimeout(flipTimer.current);
      audio.current?.dispose();
    };
  }, []);
  useEffect(() => {
    setAngle(REST);
    setSide("A");
  }, [record.id]);

  // audio follows the needle
  useEffect(() => {
    if (playing && trackIdx >= 0) audio.current?.play(tracks[trackIdx]!.seed);
    else audio.current?.stop();
  }, [playing, trackIdx, tracks]);

  // the arm creeps inward while the record plays (sped up 6x for the demo)
  useEffect(() => {
    if (!playing) return;
    let last = performance.now(),
      id = 0;
    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      setAngle((a) => Math.min(END, a + ((END - START) * dt * 6) / total));
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [playing, total]);

  const jumpTo = (i: number) => {
    const before = tracks.slice(0, i).reduce((s, t) => s + t.seconds, 0);
    setAngle(START + (before / total) * (END - START) + 0.05);
  };

  const flip = () => {
    if (flipping || !record.sides[side === "A" ? "B" : "A"].length) return;
    setAngle(REST);
    setFlipping(true);
    flipTimer.current = setTimeout(() => {
      setSide((s) => (s === "A" ? "B" : "A"));
      setFlipping(false);
    }, 600);
  };

  return (
    <div className="flex flex-col items-center gap-6">
      <TurntableDeck
        artwork={<RecordCover record={record} className="h-full w-full" showText={false} />}
        label={record.label}
        side={side}
        angle={angle}
        playing={playing}
        dragging={dragging}
        flipping={flipping}
        disabled={flipping}
        status={
          dragging ? "cueing…" : playing ? "● playing" : onRecord ? "end of side" : "drag the arm"
        }
        onDragStart={() => setDragging(true)}
        onAngleChange={setAngle}
        onDrop={(a) => {
          setDragging(false);
          setAngle(a < START ? REST : a);
        }}
        onDragCancel={() => setDragging(false)}
      />

      <div className="flex w-full max-w-[460px] items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-display text-sm text-accent">
            {trackIdx >= 0 ? `${side}${trackIdx + 1}. ${tracks[trackIdx]!.title}` : "Needle up"}
          </p>
          <p className="text-xs text-muted-foreground">
            {fmt(Math.floor(elapsed))} / {fmt(total)} · Side {side}
          </p>
        </div>
        <button
          onClick={flip}
          disabled={flipping || !record.sides[side === "A" ? "B" : "A"].length}
          className="shrink-0 rounded-md border border-primary px-4 py-2 font-display text-xs uppercase text-primary transition hover:bg-primary hover:text-primary-foreground disabled:cursor-not-allowed disabled:opacity-50"
        >
          Flip to side {side === "A" ? "B" : "A"}
        </button>
      </div>

      <ol className="w-full max-w-[460px] space-y-1">
        {tracks.map((t, i) => (
          <li key={i}>
            <button
              onClick={() => jumpTo(i)}
              className={`flex w-full justify-between rounded px-3 py-1.5 text-left text-sm transition hover:bg-muted ${i === trackIdx ? "bg-muted text-accent" : ""}`}
            >
              <span>
                <span className="font-display text-muted-foreground">
                  {side}
                  {i + 1}
                </span>{" "}
                {t.title}
              </span>
              <span className="text-muted-foreground">
                {t.durationEstimated ? "~" : ""}
                {fmt(t.seconds)}
              </span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}

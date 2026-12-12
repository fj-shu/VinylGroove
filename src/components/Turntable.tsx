import { useI18n } from "@/lib/language-context";
import { useEffect, useRef, useState } from "react";
import type { Record } from "@/lib/records";
import { fmt } from "@/lib/records";
import { VinylAudio } from "@/lib/audio";
import { RecordCover } from "./RecordCover";
import { RecordCollect } from "./RecordCollect";
import { PlayerSurface } from "./PlayerSurface";

import {
  TurntableDeck,
  NEEDLE_REST as REST,
  NEEDLE_START as START,
  NEEDLE_END as END,
} from "./TurntableDeck";

export function Turntable({ record }: { record: Record }) {
  const { t } = useI18n();

  const [side, setSide] = useState<"A" | "B">("A");
  const [angle, setAngle] = useState(REST);
  const [pausedAngle, setPausedAngle] = useState(REST);
  const [dragging, setDragging] = useState(false);
  const [flipping, setFlipping] = useState(false);
  const audio = useRef<VinylAudio | null>(null);
  const flipTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const tracks = record.sides[side];
  const total = tracks.reduce((s, t) => s + t.seconds, 0);
  const onRecord = angle >= START && angle <= END;
  const positionAngle = onRecord ? angle : pausedAngle;
  const hasPosition = positionAngle >= START && positionAngle <= END;
  const progress = hasPosition ? (positionAngle - START) / (END - START) : 0;
  const elapsed = progress * total;
  let acc = 0,
    trackIdx = -1;
  if (hasPosition)
    for (let i = 0; i < tracks.length; i++) {
      if (elapsed < acc + tracks[i]!.seconds || i === tracks.length - 1) {
        trackIdx = i;
        break;
      }
      acc += tracks[i]!.seconds;
    }
  const playing = onRecord && !dragging && !flipping && total > 0 && progress < 1;
  const disabled = dragging || flipping || !tracks.length;

  useEffect(() => {
    audio.current = new VinylAudio();
    return () => {
      if (flipTimer.current) clearTimeout(flipTimer.current);
      audio.current?.dispose();
    };
  }, []);
  useEffect(() => {
    if (flipTimer.current) clearTimeout(flipTimer.current);
    setAngle(REST);
    setPausedAngle(REST);
    setSide("A");
    setDragging(false);
    setFlipping(false);
  }, [record.id]);

  // audio follows the needle
  useEffect(() => {
    if (playing && trackIdx >= 0) audio.current?.play(tracks[trackIdx]!.seed);
    else audio.current?.stop();
  }, [playing, trackIdx, tracks]);

  // the arm creeps inward while the record plays (sped up 6x for the demo)
  useEffect(() => {
    if (!playing) return;
    let last: number | null = null;
    let id = 0;
    const tick = (now: number) => {
      // Use frame timestamps throughout: the first frame can precede performance.now().
      const dt = last === null ? 0 : Math.max(0, (now - last) / 1000);
      last = now;
      setAngle((a) => Math.min(END, a + ((END - START) * dt * 6) / total));
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [playing, total]);

  const jumpTo = (i: number) => {
    if (disabled || i < 0 || i >= tracks.length) return;
    const before = tracks.slice(0, i).reduce((s, t) => s + t.seconds, 0);
    setAngle(START + (before / total) * (END - START) + 0.05);
  };

  const lift = () => {
    if (onRecord) setPausedAngle(angle);
    setAngle(REST);
  };

  const flip = () => {
    if (dragging || flipping || !record.sides[side === "A" ? "B" : "A"].length) return;
    setAngle(REST);
    setPausedAngle(REST);
    setFlipping(true);
    flipTimer.current = setTimeout(() => {
      setSide((s) => (s === "A" ? "B" : "A"));
      setFlipping(false);
    }, 600);
  };

  return (
    <PlayerSurface artworkUrl={record.artworkUrl} colors={record.colors}>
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
          dragging
            ? "cueing…"
            : playing
              ? "● playing"
              : onRecord
                ? "end of side"
                : hasPosition
                  ? "needle up"
                  : "drag the arm"
        }
        onDragStart={() => {
          if (onRecord) setPausedAngle(angle);
          setDragging(true);
        }}
        onAngleChange={setAngle}
        onDrop={(a) => {
          setDragging(false);
          if (a < START) lift();
          else setAngle(a);
        }}
        onDragCancel={() => setDragging(false)}
      />

      <div className="record-player-summary">
        <div className="min-w-0">
          <p className="truncate font-display text-sm text-accent">
            {trackIdx >= 0 ? `${side}${trackIdx + 1}. ${tracks[trackIdx]!.title}` : t("Needle up")}
          </p>
          <p className="text-xs text-muted-foreground">
            {fmt(Math.floor(elapsed))} / {fmt(total)} {t("· Side {0}", [side])}
          </p>
        </div>
        <button
          onClick={flip}
          disabled={dragging || flipping || !record.sides[side === "A" ? "B" : "A"].length}
          className="shrink-0 rounded-md border border-primary px-4 py-2 font-display text-xs uppercase text-primary transition hover:bg-primary hover:text-primary-foreground disabled:cursor-not-allowed disabled:opacity-50"
        >
          {t("Flip to side {0}", [side === "A" ? "B" : "A"])}
        </button>
      </div>

      <div className="record-player-controls">
        <button
          disabled={disabled || trackIdx <= 0}
          onClick={() => jumpTo(trackIdx - 1)}
          className="rounded border px-3 py-2 text-sm disabled:opacity-40"
        >
          {t("Prev")}
        </button>
        <button
          disabled={disabled}
          onClick={() => {
            if (playing) lift();
            else setAngle(hasPosition && progress < 1 ? positionAngle : START);
          }}
          className="rounded bg-primary px-4 py-2 text-sm text-primary-foreground disabled:opacity-40"
        >
          {playing ? t("Lift needle") : t("Drop needle")}
        </button>
        <div className="flex gap-2">
          <button
            disabled={disabled || trackIdx < 0 || trackIdx >= tracks.length - 1}
            onClick={() => jumpTo(trackIdx + 1)}
            className="rounded border px-3 py-2 text-sm disabled:opacity-40"
          >
            {t("Next")}
          </button>
          <RecordCollect recordId={record.id} title={record.title} />
        </div>
      </div>

      <ol aria-label={t("Side {0} tracks", [side])} className="record-track-list">
        {tracks.map((t, i) => (
          <li key={i}>
            <button
              disabled={disabled}
              onClick={() => jumpTo(i)}
              aria-current={i === trackIdx ? "true" : undefined}
              className={`flex w-full justify-between rounded px-3 py-1.5 text-left text-sm transition hover:bg-muted disabled:opacity-40 ${i === trackIdx ? "bg-muted text-accent" : ""}`}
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
    </PlayerSurface>
  );
}

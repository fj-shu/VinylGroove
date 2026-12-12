import { useI18n } from "@/lib/language-context";
import { useRef, type ReactNode, type PointerEvent } from "react";

export const NEEDLE_REST = 0;
export const NEEDLE_START = 22;
export const NEEDLE_END = 44;
const W = 460,
  H = 400;
const CX = 200,
  CY = 200,
  R = 175;
const PIVOT = { x: 425, y: 55 };
const ARM_LEN = 305;

type Props = {
  artwork: ReactNode;
  label: string;
  side: "A" | "B";
  angle: number;
  playing: boolean;
  dragging: boolean;
  flipping: boolean;
  disabled?: boolean;
  status: string;
  onDragStart: () => void;
  onAngleChange: (angle: number) => void;
  onDrop: (angle: number) => void;
  onDragCancel: () => void;
};

// The demo and Spotify share the same deck; each supplies its own playback engine.
export function TurntableDeck({
  artwork,
  label,
  side,
  angle,
  playing,
  dragging,
  flipping,
  disabled = false,
  status,
  onDragStart,
  onAngleChange,
  onDrop,
  onDragCancel,
}: Props) {
  const { t } = useI18n();

  const deckRef = useRef<HTMLDivElement>(null);
  const activePointer = useRef<number | null>(null);
  const onRecord = angle >= NEEDLE_START;
  const progress = onRecord ? (angle - NEEDLE_START) / (NEEDLE_END - NEEDLE_START) : 0;

  const pointerAngle = (event: PointerEvent) => {
    const rect = deckRef.current!.getBoundingClientRect();
    const scale = rect.width / W;
    const dx = (event.clientX - rect.left) / scale - PIVOT.x;
    const dy = (event.clientY - rect.top) / scale - PIVOT.y;
    return Math.max(NEEDLE_REST, Math.min(NEEDLE_END, (Math.atan2(-dx, dy) * 180) / Math.PI));
  };

  return (
    <div className="record-deck">
      <div
        ref={deckRef}
        className="relative origin-top-left"
        style={{ width: "100%", aspectRatio: `${W}/${H}` }}
      >
        <div className="deck-plinth absolute inset-0 rounded-xl bg-wood shadow-deep" />
        <div
          className="deck-rim absolute rounded-full bg-muted"
          style={pct(CX - R - 8, CY - R - 8, (R + 8) * 2, (R + 8) * 2)}
        />
        <div
          className={`absolute transition-transform duration-500 ${flipping ? "[transform:rotateY(180deg)_scale(0.9)]" : ""}`}
          style={pct(CX - R, CY - R, R * 2, R * 2)}
        >
          <div
            className="relative h-full w-full animate-record"
            style={{ animationPlayState: playing ? "running" : "paused" }}
          >
            <div className="deck-vinyl absolute inset-0 vinyl-disc shadow-record" />
            <div className="absolute inset-[33%] overflow-hidden rounded-full">
              {artwork}
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center font-display text-[min(2.4vw,10px)] leading-tight text-cream">
                <span className="max-w-full truncate rounded bg-background/70 px-1">{label}</span>
                <span className="mt-1 rounded bg-background/70 px-1 text-[1.5em] font-bold">
                  {t("SIDE ")}
                  {side}
                </span>
              </div>
            </div>
            <div className="absolute left-1/2 top-1/2 h-[3%] w-[3%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-cream" />
          </div>
          <div className="pointer-events-none absolute inset-0 vinyl-shine" />
        </div>
        <div
          className="absolute rounded-full bg-wood-dark"
          style={pct(PIVOT.x - 10, PIVOT.y + ARM_LEN - 20, 20, 40)}
        />
        <div
          className={`absolute touch-none rounded focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary ${disabled ? "cursor-not-allowed opacity-50" : dragging ? "cursor-grabbing" : "cursor-grab"}`}
          style={{
            ...pct(PIVOT.x - 8, PIVOT.y, 16, ARM_LEN + 30),
            transformOrigin: "50% 0",
            transform: `rotate(${angle}deg)`,
            transition: dragging || playing ? "none" : "transform 0.4s ease",
          }}
          onPointerDown={(e) => {
            if (disabled || !e.isPrimary || e.button !== 0) return;
            e.preventDefault();
            activePointer.current = e.pointerId;
            e.currentTarget.setPointerCapture(e.pointerId);
            onDragStart();
          }}
          onPointerMove={(e) => {
            if (activePointer.current === e.pointerId) onAngleChange(pointerAngle(e));
          }}
          onPointerUp={(e) => {
            if (activePointer.current !== e.pointerId) return;
            activePointer.current = null;
            onDrop(pointerAngle(e));
            e.currentTarget.releasePointerCapture(e.pointerId);
          }}
          onPointerCancel={() => {
            activePointer.current = null;
            onDragCancel();
          }}
          onLostPointerCapture={() => {
            if (activePointer.current !== null) {
              activePointer.current = null;
              onDragCancel();
            }
          }}
          onKeyDown={(e) => {
            if (disabled) return;
            let next: number;
            if (e.key === "Home") next = NEEDLE_REST;
            else if (e.key === "End") next = NEEDLE_END;
            else if (e.key === "ArrowRight" || e.key === "ArrowUp")
              next = Math.min(NEEDLE_END, Math.max(NEEDLE_START, angle) + 0.22);
            else if (e.key === "ArrowLeft" || e.key === "ArrowDown")
              next = Math.max(NEEDLE_START, angle - 0.22);
            else return;
            e.preventDefault();
            onDrop(next);
          }}
          aria-label={t("Tonearm — drag onto the record")}
          role="slider"
          tabIndex={disabled ? -1 : 0}
          aria-disabled={disabled}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress * 100)}
          aria-valuetext={
            onRecord ? t("{0}% of side {1}", [Math.round(progress * 100), side]) : t("Needle up")
          }
        >
          <div className="deck-arm-body absolute left-1/2 top-0 h-full w-[25%] -translate-x-1/2 rounded-full bg-cream/90" />
          <div
            className={`deck-headshell absolute bottom-0 left-1/2 h-[9%] w-[160%] -translate-x-1/2 rounded-sm bg-copper transition-transform ${onRecord && !dragging ? "" : "-translate-y-1"}`}
          />
        </div>
        <div
          className="deck-pivot absolute rounded-full border-4 border-copper bg-wood-dark"
          style={pct(PIVOT.x - 22, PIVOT.y - 22, 44, 44)}
        />
        <div
          className="pointer-events-none absolute font-display text-[10px] uppercase tracking-widest text-cream/80"
          style={pct(315, 370, 140, 20)}
        >
          {t(status)}
        </div>
      </div>
    </div>
  );
}

function pct(x: number, y: number, w: number, h: number): React.CSSProperties {
  return {
    left: `${(x / W) * 100}%`,
    top: `${(y / H) * 100}%`,
    width: `${(w / W) * 100}%`,
    height: `${(h / H) * 100}%`,
  };
}

import { useI18n } from "@/lib/language-context";
import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import type { Record as VinylRecord } from "@/lib/records";
import { RecordCover } from "./RecordCover";

export function RecordShelf({
  records,
  onSelect,
  dialogOpen = false,
}: {
  records: VinylRecord[];
  onSelect: (record: VinylRecord) => void;
  dialogOpen?: boolean;
}) {
  const { t } = useI18n();

  const viewport = useRef<HTMLDivElement>(null);
  const group = useRef<HTMLDivElement>(null);
  const interactionTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [cycleWidth, setCycleWidth] = useState(0);
  const [canScroll, setCanScroll] = useState(false);
  const [manualPause, setManualPause] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [interacting, setInteracting] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [hidden, setHidden] = useState(false);
  const paused =
    manualPause || hovered || focused || interacting || reducedMotion || hidden || dialogOpen;
  const recordKey = records.map((record) => record.id).join("|");

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updateMotion = () => setReducedMotion(media.matches);
    const updateVisibility = () => setHidden(document.hidden);
    updateMotion();
    updateVisibility();
    media.addEventListener("change", updateMotion);
    document.addEventListener("visibilitychange", updateVisibility);
    return () => {
      media.removeEventListener("change", updateMotion);
      document.removeEventListener("visibilitychange", updateVisibility);
      if (interactionTimer.current) clearTimeout(interactionTimer.current);
    };
  }, []);

  useEffect(() => {
    const measure = () => {
      const width = group.current?.getBoundingClientRect().width ?? 0;
      setCycleWidth(width);
      setCanScroll(width > (viewport.current?.clientWidth ?? 0) + 1);
    };
    measure();
    const observer = new ResizeObserver(measure);
    if (group.current) observer.observe(group.current);
    if (viewport.current) observer.observe(viewport.current);
    return () => observer.disconnect();
  }, [recordKey]);

  const looping = canScroll && !reducedMotion;
  useEffect(() => {
    if (viewport.current) viewport.current.scrollLeft = looping ? cycleWidth : 0;
  }, [cycleWidth, looping, recordKey]);

  useEffect(() => {
    if (paused || !looping || !cycleWidth) return;
    const element = viewport.current;
    if (!element) return;
    let last: number | null = null;
    let position = element.scrollLeft;
    let frame = 0;
    const tick = (now: number) => {
      const elapsed = last === null ? 0 : Math.min(0.1, Math.max(0, (now - last) / 1000));
      last = now;
      // Retain fractional pixels even when the browser rounds scrollLeft.
      position += elapsed * 22;
      // Identical neighbours make wrapping invisible, including after a swipe.
      while (position >= cycleWidth * 2) position -= cycleWidth;
      while (position < cycleWidth) position += cycleWidth;
      element.scrollLeft = position;
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [paused, looping, cycleWidth]);

  const beginInteraction = () => {
    if (interactionTimer.current) clearTimeout(interactionTimer.current);
    setInteracting(true);
  };
  const endInteraction = () => {
    if (interactionTimer.current) clearTimeout(interactionTimer.current);
    interactionTimer.current = setTimeout(() => setInteracting(false), 1200);
  };

  return (
    <>
      <div className="home-shelf-heading">
        <h2 id="home-shelf-title">{t("On the shelf")}</h2>
        {canScroll && !reducedMotion && (
          <button
            type="button"
            className="home-shelf-toggle"
            aria-label={manualPause ? t("Resume album scrolling") : t("Pause album scrolling")}
            aria-pressed={manualPause}
            onClick={() => setManualPause((value) => !value)}
          >
            {manualPause ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}
          </button>
        )}
      </div>
      <div
        ref={viewport}
        className="home-shelf-viewport"
        aria-label={t("Dragon Groove album covers")}
        onPointerEnter={(event) => {
          if (event.pointerType === "mouse" || event.pointerType === "pen") setHovered(true);
        }}
        onPointerLeave={() => {
          setHovered(false);
          if (interacting) endInteraction();
        }}
        onFocusCapture={() => setFocused(true)}
        onBlurCapture={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
        }}
        onPointerDown={beginInteraction}
        onPointerUp={endInteraction}
        onPointerCancel={endInteraction}
        onWheel={() => {
          beginInteraction();
          endInteraction();
        }}
      >
        <div className="home-shelf-track">
          {(looping ? [0, 1, 2] : [1]).map((copy) => (
            <div
              key={copy}
              ref={copy === 1 ? group : undefined}
              className="home-shelf-group"
              aria-hidden={copy !== 1 ? true : undefined}
            >
              {records.map((record) => (
                <button
                  key={record.id}
                  type="button"
                  className="home-shelf-cover"
                  tabIndex={copy === 1 ? 0 : -1}
                  aria-label={t("View {0} by {1}", [record.title, record.artist])}
                  onClick={() => onSelect(record)}
                >
                  <RecordCover record={record} showText={false} className="h-full w-full" />
                </button>
              ))}
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

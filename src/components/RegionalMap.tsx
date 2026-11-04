import { useId, useState } from "react";
import type { ExplorationMap } from "@/lib/exploration-map";

type Destination = { id: string; name: string; detail: string };
type Props = {
  map: ExplorationMap;
  name: string;
  level: "country" | "city";
  destinations: Destination[];
  selected?: string | undefined;
  onPick: (id: string) => void;
};

export function RegionalMap({ map, name, level, destinations, selected, onPick }: Props) {
  const id = useId().replace(/:/g, "");
  const [hovered, setHovered] = useState<string | null>(null);
  const active = hovered ?? selected;

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_230px]">
      <div className="min-w-0 overflow-hidden rounded-lg border bg-sea">
        <svg
          viewBox="0 0 1000 600"
          className="block w-full"
          role="group"
          aria-label={`${name} map — choose a ${level}`}
        >
          <defs>
            <radialGradient id={`${id}-sea`} cx="50%" cy="40%" r="75%">
              <stop offset="0%" stopColor="var(--sea)" />
              <stop offset="100%" stopColor="var(--background)" />
            </radialGradient>
            <clipPath id={`${id}-bounds`}>
              <rect x="15" y="15" width="970" height="570" rx="6" />
            </clipPath>
          </defs>
          <rect width="1000" height="600" fill={`url(#${id}-sea)`} />
          <g clipPath={`url(#${id}-bounds)`}>
            <path
              d={map.graticule}
              fill="none"
              className="stroke-copper/15"
              strokeWidth="0.7"
              aria-hidden="true"
            />
            <path
              d={map.context}
              className="fill-land/30 stroke-copper/35"
              strokeWidth="0.8"
              strokeLinejoin="round"
              aria-hidden="true"
            />
            {map.outline && (
              <path
                d={map.outline}
                className="fill-land stroke-copper"
                strokeWidth="1.5"
                strokeLinejoin="round"
                aria-hidden="true"
              />
            )}
            {map.locations.map((location) => {
              const destination = destinations.find((d) => d.id === location.id);
              if (!destination || !location.d) return null;
              const highlighted = active === location.id;
              return (
                <g
                  key={location.id}
                  role="button"
                  tabIndex={0}
                  aria-label={destination.name}
                  aria-pressed={selected === location.id}
                  className="group cursor-pointer outline-none"
                  onMouseEnter={() => setHovered(location.id)}
                  onMouseLeave={() => setHovered(null)}
                  onFocus={() => setHovered(location.id)}
                  onBlur={() => setHovered(null)}
                  onClick={() => onPick(location.id)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      onPick(location.id);
                    }
                  }}
                >
                  <title>{`${destination.name} · ${destination.detail}`}</title>
                  {location.d && (
                    <path
                      d={location.d}
                      className={`stroke-copper transition-colors duration-200 group-focus-visible:stroke-cream ${highlighted ? "fill-land-hover" : "fill-land"}`}
                      strokeWidth="1.2"
                      strokeLinejoin="round"
                    />
                  )}
                </g>
              );
            })}
          </g>
          {/* Labels and markers sit above every boundary so neighboring regions cannot cover them. */}
          {map.locations.map((location) => {
            const destination = destinations.find((d) => d.id === location.id);
            if (!destination) return null;
            const highlighted = active === location.id;
            const width = destination.name.length * 9.4 + 18;
            const [x, y] = location.point;
            const [lx, ly] = location.label;
            return (
              <g
                key={location.id}
                className="cursor-pointer outline-none"
                aria-hidden={level === "country" ? true : undefined}
                role={level === "city" ? "button" : undefined}
                tabIndex={level === "city" ? 0 : undefined}
                aria-label={level === "city" ? destination.name : undefined}
                aria-pressed={level === "city" ? selected === location.id : undefined}
                onFocus={() => setHovered(location.id)}
                onBlur={() => setHovered(null)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    onPick(location.id);
                  }
                }}
                onMouseEnter={() => setHovered(location.id)}
                onMouseLeave={() => setHovered(null)}
                onClick={() => onPick(location.id)}
              >
                <title>{`${destination.name} · ${destination.detail}`}</title>
                <path
                  d={`M${x},${y}L${lx},${ly - 7}`}
                  fill="none"
                  className={highlighted ? "stroke-cream/80" : "stroke-copper/70"}
                  strokeWidth="1.1"
                />
                <circle cx={x} cy={y} r={level === "city" ? 8 : 17} fill="transparent" />
                <circle
                  cx={x}
                  cy={y}
                  r={highlighted ? 11 : 8}
                  className={`stroke-cream/80 transition-all duration-150 ${highlighted ? "fill-cream" : "fill-copper"}`}
                  strokeWidth="1.5"
                />
                <circle cx={x} cy={y} r="3" className="fill-background" />
                <rect
                  x={location.anchor === "end" ? lx - width + 8 : lx - 8}
                  y={ly - 22}
                  width={width}
                  height="31"
                  rx="4"
                  className={`fill-background/90 ${highlighted ? "stroke-cream/60" : "stroke-copper/40"}`}
                />
                <text
                  x={lx}
                  y={ly}
                  textAnchor={location.anchor}
                  className={`pointer-events-none font-display text-[16px] font-bold ${highlighted ? "fill-accent" : "fill-cream"}`}
                >
                  {destination.name}
                </text>
              </g>
            );
          })}
        </svg>
        <div className="flex items-center gap-2 border-t px-4 py-3 text-xs text-muted-foreground">
          <span className="h-2 w-2 shrink-0 rounded-full bg-copper" />
          {level === "country"
            ? "Highlighted countries have record shops to explore."
            : "Pick a city to discover its record shops."}
        </div>
      </div>
      <div
        className="min-w-0"
        aria-label={`${level === "country" ? "Countries" : "Cities"} in ${name}`}
      >
        <p className="mb-3 font-display text-xs uppercase tracking-widest text-primary">
          {level === "country" ? "Choose a country" : "Choose a city"}
        </p>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-1">
          {destinations.map((destination) => (
            <button
              key={destination.id}
              onClick={() => onPick(destination.id)}
              onMouseEnter={() => setHovered(destination.id)}
              onMouseLeave={() => setHovered(null)}
              onFocus={() => setHovered(destination.id)}
              onBlur={() => setHovered(null)}
              aria-pressed={selected === destination.id}
              className={`flex items-center justify-between gap-3 rounded-md border px-4 py-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-primary ${active === destination.id ? "border-primary bg-primary/10" : "bg-card hover:border-primary"}`}
            >
              <span className="min-w-0">
                <span className="block text-sm font-medium">{destination.name}</span>
                <span className="mt-1 block text-xs text-muted-foreground">
                  {destination.detail}
                </span>
              </span>
              <span className="text-primary" aria-hidden="true">
                →
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

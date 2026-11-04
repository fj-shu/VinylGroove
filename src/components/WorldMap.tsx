import { useId } from "react";
import { MAP_ANTARCTICA, MAP_CONTINENTS, MAP_GRATICULE, MAP_OUTLINE } from "@/lib/world-map-paths";

export function WorldMap({
  names,
  onPick,
}: {
  names: Record<string, string>;
  onPick: (id: string) => void;
}) {
  const id = useId().replace(/:/g, "");

  return (
    <div>
      <svg
        viewBox="0 0 1000 520"
        className="block w-full rounded-lg border bg-sea"
        role="group"
        aria-label="World map — choose a continent"
      >
        <defs>
          <radialGradient id={`${id}-sea`} cx="50%" cy="40%" r="70%">
            <stop offset="0%" stopColor="var(--sea)" />
            <stop offset="100%" stopColor="var(--background)" />
          </radialGradient>
          <filter id={`${id}-land-shadow`} x="-10%" y="-10%" width="120%" height="120%">
            <feDropShadow dx="0" dy="2" stdDeviation="2" floodColor="#000" floodOpacity="0.25" />
          </filter>
        </defs>
        <path
          d={MAP_OUTLINE}
          fill={`url(#${id}-sea)`}
          className="stroke-copper/20"
          strokeWidth="0.8"
          aria-hidden="true"
        />
        <path
          d={MAP_GRATICULE}
          fill="none"
          className="stroke-copper/15"
          strokeWidth="0.5"
          aria-hidden="true"
        />
        <path
          d={MAP_ANTARCTICA}
          className="fill-land/30 stroke-copper/25"
          strokeWidth="0.6"
          aria-hidden="true"
        />
        {MAP_CONTINENTS.map((continent) => {
          const name = names[continent.id] ?? continent.id;
          const lines = continent.id.endsWith("america") ? name.split(" ") : [name];
          return (
            <g
              key={continent.id}
              className="group cursor-pointer outline-none"
              onClick={() => onPick(continent.id)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  onPick(continent.id);
                }
              }}
              role="button"
              tabIndex={0}
              aria-label={name}
            >
              <title>{name}</title>
              <path
                d={continent.d}
                filter={`url(#${id}-land-shadow)`}
                className="fill-land stroke-copper transition-colors duration-200 group-hover:fill-land-hover group-focus-visible:fill-land-hover group-focus-visible:stroke-cream"
                strokeWidth="0.75"
                strokeLinejoin="round"
              />
              <text
                x={continent.label[0]}
                y={continent.label[1]}
                textAnchor="middle"
                aria-hidden="true"
                className="pointer-events-none fill-cream font-display text-[13px] font-bold uppercase tracking-[1.5px]"
                style={{
                  paintOrder: "stroke",
                  stroke: "var(--sea)",
                  strokeWidth: 3,
                  strokeLinejoin: "round",
                }}
              >
                {lines.map((line, index) => (
                  <tspan key={line} x={continent.label[0]} dy={index ? 17 : 0}>
                    {line}
                  </tspan>
                ))}
              </text>
            </g>
          );
        })}
      </svg>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:hidden" aria-label="Choose a continent">
        {MAP_CONTINENTS.map((continent) => (
          <button
            key={continent.id}
            onClick={() => onPick(continent.id)}
            className="rounded border bg-card px-3 py-2 text-left font-display text-xs text-foreground transition hover:border-primary hover:text-accent focus-visible:outline-2 focus-visible:outline-primary"
          >
            {names[continent.id]}
          </button>
        ))}
      </div>
    </div>
  );
}

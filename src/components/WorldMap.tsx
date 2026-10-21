// Stylized hand-drawn world map; each continent is a clickable shape.
const SHAPES: { id: string; d: string; lx: number; ly: number }[] = [
  { id: "north-america", d: "M90 90 L210 60 L330 70 L360 110 L300 150 L280 200 L240 230 L215 280 L185 260 L150 200 L100 170 L70 120Z", lx: 210, ly: 150 },
  { id: "south-america", d: "M240 290 L300 290 L350 330 L340 380 L300 430 L280 470 L260 460 L255 400 L235 340Z", lx: 290, ly: 360 },
  { id: "europe", d: "M450 80 L540 70 L590 90 L570 130 L530 150 L480 155 L455 130Z", lx: 515, ly: 115 },
  { id: "africa", d: "M460 180 L560 175 L610 220 L600 290 L570 360 L530 400 L505 390 L490 320 L450 260 L440 210Z", lx: 525, ly: 270 },
  { id: "asia", d: "M600 70 L760 50 L890 80 L910 140 L850 190 L800 240 L740 260 L690 230 L640 200 L600 150Z", lx: 750, ly: 150 },
  { id: "oceania", d: "M790 340 L880 330 L920 370 L890 410 L820 410 L780 380Z M930 410 L950 400 L955 430 L935 440Z", lx: 850, ly: 375 },
];

export function WorldMap({ names, onPick }: { names: Record<string, string>; onPick: (id: string) => void }) {
  return (
    <svg viewBox="0 0 1000 500" className="w-full rounded-lg border bg-sea">
      <defs>
        <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
          <path d="M40 0H0V40" fill="none" className="stroke-border" strokeWidth="0.5" />
        </pattern>
      </defs>
      <rect width="1000" height="500" fill="url(#grid)" />
      {SHAPES.map((s) => (
        <g key={s.id} className="group cursor-pointer" onClick={() => onPick(s.id)} role="button" aria-label={names[s.id]}>
          <path d={s.d} className="fill-land stroke-copper transition-colors duration-300 group-hover:fill-land-hover" strokeWidth="2" strokeLinejoin="round" />
          <text x={s.lx} y={s.ly} textAnchor="middle" className="pointer-events-none fill-cream font-display text-[16px] font-bold uppercase">{names[s.id]}</text>
        </g>
      ))}
    </svg>
  );
}

import type { Record } from "@/lib/records";
import { useState } from "react";
import { rng, hash } from "@/lib/records";

// Generative album art. Colors come from record data (artwork), so inline fills are intentional.
export function RecordCover({
  record,
  className = "",
  showText = true,
}: {
  record: Record;
  className?: string;
  showText?: boolean;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  if (record.artworkUrl && failedSrc !== record.artworkUrl) {
    return (
      <img
        src={record.artworkUrl}
        alt={`${record.title} — ${record.artist}`}
        className={`${className} bg-background object-contain`}
        loading="lazy"
        decoding="async"
        onError={() => setFailedSrc(record.artworkUrl!)}
      />
    );
  }
  return <GeneratedCover record={record} className={className} showText={showText} />;
}

function GeneratedCover({
  record,
  className,
  showText,
}: {
  record: Record;
  className: string;
  showText: boolean;
}) {
  const [a, b, c] = record.colors;
  const r = rng(hash(record.id + "art"));
  const shapes = [];
  switch (record.pattern) {
    case 0:
      for (let i = 0; i < 6; i++)
        shapes.push(<circle key={i} cx={50} cy={50} r={45 - i * 7} fill={i % 2 ? b : c} />);
      break;
    case 1:
      for (let i = 0; i < 10; i++)
        shapes.push(
          <rect
            key={i}
            x={0}
            y={i * 10}
            width={100}
            height={5}
            fill={i % 2 ? b : c}
            transform={`skewY(${-8})`}
          />,
        );
      break;
    case 2:
      shapes.push(<circle key="s" cx={50} cy={60} r={28} fill={c} />);
      for (let i = 0; i < 5; i++)
        shapes.push(<rect key={i} x={0} y={62 + i * 8} width={100} height={4} fill={a} />);
      break;
    case 3:
      for (let i = 0; i < 16; i++)
        shapes.push(
          <rect
            key={i}
            x={(i % 4) * 25 + 3}
            y={Math.floor(i / 4) * 25 + 3}
            width={19}
            height={19}
            fill={r() > 0.5 ? b : c}
            rx={r() > 0.5 ? 10 : 0}
          />,
        );
      break;
    case 4:
      for (let i = 0; i < 7; i++)
        shapes.push(
          <polygon
            key={i}
            points={`${r() * 100},${r() * 100} ${r() * 100},${r() * 100} ${r() * 100},${r() * 100}`}
            fill={i % 2 ? b : c}
            opacity={0.85}
          />,
        );
      break;
    default:
      shapes.push(
        <path key="w" d="M0 60 Q 25 40 50 60 T 100 60 V100 H0Z" fill={b} />,
        <path key="w2" d="M0 75 Q 25 55 50 75 T 100 75 V100 H0Z" fill={c} />,
        <circle key="m" cx={72} cy={28} r={12} fill={c} />,
      );
  }
  return (
    <svg viewBox="0 0 100 100" className={className} preserveAspectRatio="xMidYMid slice">
      <rect width={100} height={100} fill={a} />
      {shapes}
      {showText && (
        <g fontFamily="Space Mono, monospace" fill={record.pattern === 3 ? a : "#f0e2c4"}>
          <rect x={4} y={4} width={92} height={13} fill={a} opacity={0.75} />
          <text x={7} y={13} fontSize={6} fontWeight={700}>
            {record.title.toUpperCase().slice(0, 22)}
          </text>
        </g>
      )}
    </svg>
  );
}

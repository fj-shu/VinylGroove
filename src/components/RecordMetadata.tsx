import type { Record } from "@/lib/records";

export function RecordMetadata({ record }: { record: Record }) {
  if (!record.catalog) return null;
  const estimated = [...record.sides.A, ...record.sides.B].some((track) => track.durationEstimated);
  return (
    <div className="mt-3 space-y-2 text-xs">
      <p className="font-display text-primary">Simulated audio · Virtual A/B sides</p>
      {record.catalog.releaseNote && <p className="text-accent">{record.catalog.releaseNote}</p>}
      <p className="text-muted-foreground">{record.catalog.editionNote}</p>
      {estimated && (
        <p className="text-muted-foreground">
          ~ marks a demo duration where the source does not list a time.
        </p>
      )}
      <div className="flex flex-wrap gap-x-4 gap-y-1">
        {record.catalog.sources.map((source) => (
          <a
            key={source.url}
            href={source.url}
            target="_blank"
            rel="noreferrer"
            className="text-primary underline underline-offset-2"
          >
            {source.label} ↗
          </a>
        ))}
      </div>
    </div>
  );
}

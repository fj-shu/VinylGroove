import type { Record } from "@/lib/records";

export function RecordMetadata({
  record,
  audioSource = "catalog",
  showPlaybackSummary = true,
}: {
  record: Record;
  audioSource?: "demo" | "spotify" | "catalog";
  showPlaybackSummary?: boolean;
}) {
  if (!record.catalog) return null;
  const estimated = [...record.sides.A, ...record.sides.B].some((track) => track.durationEstimated);
  return (
    <div className="mt-3 space-y-2 text-xs">
      {showPlaybackSummary && (
        <p className="font-display text-primary">
          {audioSource === "spotify"
            ? "Spotify playback"
            : audioSource === "demo"
              ? "Simulated audio"
              : "Spotify playback or simulated audio"}{" "}
          · Virtual A/B sides
        </p>
      )}
      {record.catalog.releaseNote && <p className="text-accent">{record.catalog.releaseNote}</p>}
      <p className="text-muted-foreground">{record.catalog.editionNote}</p>
      {record.catalog.metadataStatus === "unavailable" && (
        <p role="status" className="text-accent">
          Source metadata could not be refreshed. The shop and your collection are preserved.
        </p>
      )}
      {record.catalog.managed && !record.catalog.spotifyAlbumId && (
        <p className="text-muted-foreground">
          No shared Spotify match is confirmed yet. Simulated audio remains available.
        </p>
      )}
      {estimated && audioSource !== "spotify" && (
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

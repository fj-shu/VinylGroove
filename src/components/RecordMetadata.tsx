import { useI18n } from "@/lib/language-context";
import type { Record } from "@/lib/records";

export function RecordMetadata({
  record,
  audioSource = "catalog",
  showPlaybackSummary = true,
  section = "all",
  className,
}: {
  record: Record;
  audioSource?: "demo" | "spotify" | "catalog";
  showPlaybackSummary?: boolean;
  section?: "all" | "edition" | "notices" | "sources";
  className?: string;
}) {
  const { t } = useI18n();

  if (!record.catalog) return null;
  const estimated = [...record.sides.A, ...record.sides.B].some((track) => track.durationEstimated);
  const edition = section === "all" || section === "edition";
  const notices = section === "all" || section === "notices";
  const sources = section === "all" || section === "sources";
  if (
    section === "notices" &&
    record.catalog.metadataStatus !== "unavailable" &&
    !(record.catalog.managed && !record.catalog.spotifyAlbumId) &&
    !(estimated && audioSource !== "spotify")
  )
    return null;
  return (
    <div className={className ?? "mt-3 space-y-2 text-xs"}>
      {section === "all" && showPlaybackSummary && (
        <p className="font-display text-primary">
          {audioSource === "spotify"
            ? t("Spotify playback")
            : audioSource === "demo"
              ? t("Simulated audio")
              : t("Spotify playback or simulated audio")}{" "}
          {t("· Virtual A/B sides")}
        </p>
      )}
      {edition && record.catalog.releaseNote && (
        <p className="text-accent">{t(record.catalog.releaseNote)}</p>
      )}
      {edition && (
        <p className="text-muted-foreground">
          {t(
            record.catalog.editionNote
              .replace(/Static catalog snapshot: \d{4}-\d{2}-\d{2}\./g, "")
              .trim(),
          )}
        </p>
      )}
      {notices && record.catalog.metadataStatus === "unavailable" && (
        <p role="status" className="text-accent">
          {t("Source metadata could not be refreshed. The shop and your collection are preserved.")}
        </p>
      )}
      {notices && record.catalog.managed && !record.catalog.spotifyAlbumId && (
        <p className="text-muted-foreground">
          {t("No shared Spotify match is confirmed yet. Simulated audio remains available.")}
        </p>
      )}
      {notices && estimated && audioSource !== "spotify" && (
        <p className="text-muted-foreground">
          {t("~ marks a demo duration where the source does not list a time.")}
        </p>
      )}
      {sources && (
        <div className="flex flex-wrap gap-x-4 gap-y-2">
          {record.catalog.sources.map((source) => (
            <a
              key={source.url}
              href={source.url}
              target="_blank"
              rel="noreferrer"
              className="max-w-full break-words text-primary underline underline-offset-2"
            >
              {source.label} ↗
            </a>
          ))}
        </div>
      )}
    </div>
  );
}

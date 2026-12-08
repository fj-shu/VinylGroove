import { z } from "zod";
import { hash, type Record as VinylRecord } from "./records";
import { splitAlbumSides, type SpotifyAlbum } from "./spotify-record";

const KEY = "vinylgroove.spotify.collection.v1";
const snapshotSchema = z.object({
  id: z.string().regex(/^[a-zA-Z0-9]{22}$/),
  name: z.string().min(1),
  artists: z.array(z.object({ name: z.string() })),
  cover: z
    .string()
    .url()
    .regex(/^https?:\/\//)
    .nullable(),
  releaseDate: z.string(),
  label: z.string(),
  tracks: z
    .array(z.object({ name: z.string(), durationMs: z.number().finite().nonnegative() }))
    .min(1),
});

export const isSpotifyCollectionRecord = (id: string) => /^spotify\.[a-zA-Z0-9]{22}$/.test(id);

function readSnapshots(): Record<string, unknown> {
  if (typeof window === "undefined") return {};
  try {
    const value: unknown = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return value && typeof value === "object" && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

// Persist public album metadata only. OAuth tokens and SDK/device state never enter this cache.
export function rememberSpotifyCollectionAlbum(album: SpotifyAlbum) {
  const snapshot = snapshotSchema.parse({
    id: album.id,
    name: album.name,
    artists: album.artists.map(({ name }) => ({ name })),
    cover: album.images[0]?.url ?? null,
    releaseDate: album.release_date,
    label: album.label ?? "",
    tracks: (album.allTracks ?? album.tracks).map((track) => ({
      name: track.name,
      durationMs: track.duration_ms,
    })),
  });
  const id = `spotify.${snapshot.id}`;
  localStorage.setItem(KEY, JSON.stringify({ ...readSnapshots(), [id]: snapshot }));
  return id;
}

export function savedSpotifyCollectionRecord(id: string): VinylRecord | null {
  if (!isSpotifyCollectionRecord(id)) return null;
  const snapshots = readSnapshots();
  if (!Object.hasOwn(snapshots, id)) return null;
  const parsed = snapshotSchema.safeParse(snapshots[id]);
  if (!parsed.success || id !== `spotify.${parsed.data.id}`) return null;
  const album = parsed.data;
  const normalized = album.tracks.map((track, index) => ({
    id: String(index),
    uri: "",
    name: track.name,
    duration_ms: track.durationMs || 180000,
  }));
  const split = splitAlbumSides(normalized).A.length;
  const tracks = album.tracks.map((track, index) => ({
    title: track.name,
    seconds: track.durationMs > 0 ? Math.max(1, Math.round(track.durationMs / 1000)) : 180,
    seed: hash(`${id}:${index}:${track.name}`),
    ...(track.durationMs === 0 ? { durationEstimated: true } : {}),
  }));
  const year = Number.parseInt(album.releaseDate.slice(0, 4), 10) || 0;
  return {
    id,
    title: album.name,
    artist: album.artists.map((artist) => artist.name).join(", ") || "Unknown artist",
    year,
    // Spotify album responses omit genre; use the existing generic audio fallback.
    genre: "World",
    label: album.label,
    colors: ["#6b3a2a", "#cd7f32", "#e8c07a"],
    pattern: hash(id) % 6,
    ...(album.cover ? { artworkUrl: album.cover } : {}),
    sides: { A: tracks.slice(0, split), B: tracks.slice(split) },
    catalog: {
      editionNote: `${year || "Spotify"} album · ${tracks.length} tracks.`,
      sources: [{ label: "Spotify", url: `https://open.spotify.com/album/${album.id}` }],
      spotifyAlbumId: album.id,
    },
  };
}

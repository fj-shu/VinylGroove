import { api } from "./spotify";

export type Side = "A" | "B";
export type SpotifyAlbumSummary = {
  id: string;
  uri: string;
  name: string;
  artists: { name: string }[];
  images: { url: string }[];
  release_date?: string;
  total_tracks?: number;
};
export type SpotifyTrack = {
  id: string;
  uri: string;
  name: string;
  duration_ms: number;
  is_playable?: boolean;
  linked_from?: { id: string; uri: string };
};
export type SpotifyAlbum = SpotifyAlbumSummary & {
  release_date: string;
  label?: string;
  tracks: SpotifyTrack[];
  allTracks?: SpotifyTrack[];
  unavailableTracks?: number;
};
type TrackPage = { items: SpotifyTrack[]; next: string | null; total: number };

export async function getSpotifyAlbum(id: string, signal?: AbortSignal): Promise<SpotifyAlbum> {
  const init = { signal: signal ?? null };
  const album = await api<Omit<SpotifyAlbum, "tracks"> & { tracks: TrackPage }>(
    `/albums/${encodeURIComponent(id)}`,
    init,
  );
  const tracks = [...album.tracks.items];
  let page = album.tracks;
  while (page.next) {
    page = await api<TrackPage>(
      `/albums/${encodeURIComponent(id)}/tracks?limit=50&offset=${tracks.length}`,
      init,
    );
    if (!page.items.length)
      throw new Error("Spotify returned an incomplete album track list. Please try again.");
    tracks.push(...page.items);
  }
  const playable = tracks.filter((t) => t.is_playable !== false && t.duration_ms > 0);
  return {
    ...album,
    tracks: playable,
    allTracks: tracks,
    unavailableTracks: tracks.length - playable.length,
  };
}

// Spotify has no vinyl-side metadata. Keep album order and balance total duration.
export function splitAlbumSides(tracks: SpotifyTrack[]): Record<Side, SpotifyTrack[]> {
  if (tracks.length < 2) return { A: tracks, B: [] };
  const half = sideDuration(tracks) / 2;
  let elapsed = 0,
    best = 1,
    difference = Infinity;
  for (let i = 1; i < tracks.length; i++) {
    elapsed += tracks[i - 1]!.duration_ms;
    const distance = Math.abs(half - elapsed);
    if (distance < difference) {
      difference = distance;
      best = i;
    }
  }
  return { A: tracks.slice(0, best), B: tracks.slice(best) };
}

export const sideDuration = (tracks: SpotifyTrack[]) =>
  tracks.reduce((sum, t) => sum + t.duration_ms, 0);

export function trackAtPosition(tracks: SpotifyTrack[], position: number) {
  if (!tracks.length) return null;
  let remaining = Math.max(0, Math.min(position, sideDuration(tracks) - 1));
  for (let index = 0; index < tracks.length; index++) {
    const track = tracks[index]!;
    if (remaining < track.duration_ms) return { track, index, position: Math.floor(remaining) };
    remaining -= track.duration_ms;
  }
  return null;
}

export function matchesTrack(track: SpotifyTrack, current: { id: string; uri: string }) {
  return (
    track.id === current.id ||
    track.uri === current.uri ||
    track.linked_from?.id === current.id ||
    track.linked_from?.uri === current.uri
  );
}

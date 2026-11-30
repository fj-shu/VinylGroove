import { api } from "./spotify";
import type { SpotifyAlbumSummary } from "./spotify-record";

const KEY = "vinylgroove.spotify.albums.v1";
const albumId = /^[a-zA-Z0-9]{22}$/;
const recordIdPattern = /^[a-zA-Z0-9._~:-]{1,160}$/;

// Accept only Spotify album links/URIs, never a caller-supplied API URL.
export function parseSpotifyAlbumId(input: string): string | null {
  const value = input.trim();
  if (albumId.test(value)) return value;
  const uri = value.match(/^spotify:album:([a-zA-Z0-9]{22})$/);
  if (uri) return uri[1]!;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.hostname !== "open.spotify.com") return null;
    return url.pathname.match(/^\/(?:intl-[a-z-]+\/)?album\/([a-zA-Z0-9]{22})\/?$/)?.[1] ?? null;
  } catch {
    return null;
  }
}

function readLinks(): Record<string, string> {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(KEY) || "{}");
    if (!data || typeof data !== "object" || Array.isArray(data)) return {};
    return Object.fromEntries(
      Object.entries(data).filter(
        ([key, id]) => recordIdPattern.test(key) && typeof id === "string" && albumId.test(id),
      ),
    );
  } catch {
    return {};
  }
}

export function linkedSpotifyAlbum(recordId: string) {
  const links = readLinks();
  return Object.hasOwn(links, recordId) ? links[recordId]! : null;
}

export function linkSpotifyAlbum(recordId: string, id: string | null) {
  if (!recordIdPattern.test(recordId) || (id !== null && !albumId.test(id)))
    throw new Error("Invalid Spotify album link.");
  const links = readLinks();
  if (id === null) delete links[recordId];
  else links[recordId] = id;
  localStorage.setItem(KEY, JSON.stringify(links));
}

export async function searchSpotifyAlbums(query: string, signal?: AbortSignal, offset = 0) {
  const params = new URLSearchParams({
    q: query.trim(),
    type: "album",
    limit: "10",
    offset: String(offset),
  });
  const result = await api<{
    albums: { items: (SpotifyAlbumSummary | null)[]; next?: string | null };
  }>(`/search?${params}`, { signal: signal ?? null });
  return {
    items: result.albums.items.filter((album): album is SpotifyAlbumSummary => !!album),
    nextOffset: result.albums.next ? offset + 10 : null,
  };
}

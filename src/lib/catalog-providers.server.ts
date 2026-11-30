import { metadataGenre, metadataSchema, type AlbumMetadata } from "./catalog-model";
import { CatalogError, catalogSettings } from "./catalog-auth.server";

export type DiscogsReference = { type: "master" | "release"; id: number };
export function parseDiscogsReference(input: string): DiscogsReference | null {
  const text = input.trim();
  const compact = text.match(/^(master|release):(\d+)$/);
  if (compact && Number.isSafeInteger(Number(compact[2])) && Number(compact[2]) > 0)
    return { type: compact[1] as "master" | "release", id: Number(compact[2]) };
  try {
    const url = new URL(text);
    if (url.protocol !== "https:" || !["www.discogs.com", "discogs.com"].includes(url.hostname))
      return null;
    const match = url.pathname.match(/^\/(?:[a-z]{2}\/)?(master|release)\/(\d+)(?:-[^/]*)?\/?$/);
    if (!match || !Number.isSafeInteger(Number(match[2])) || Number(match[2]) <= 0) return null;
    return { type: match[1] as "master" | "release", id: Number(match[2]) };
  } catch {
    return null;
  }
}
// A single worker queue prevents a page full of expired albums from bursting the provider.
let discogsQueue: Promise<unknown> = Promise.resolve();
async function discogs(path: string) {
  const token = catalogSettings().discogsToken;
  if (!token)
    throw new CatalogError(
      503,
      "Set DISCOGS_TOKEN on the server to search or refresh Discogs metadata.",
    );
  const task = discogsQueue
    .catch(() => {})
    .then(async () => {
      let response: Response;
      try {
        response = await fetch(`https://api.discogs.com${path}`, {
          headers: {
            Authorization: `Discogs token=${token}`,
            "User-Agent": "VinylGroove/0.1 (private curated catalog)",
          },
          signal: AbortSignal.timeout(15000),
        });
      } catch {
        throw new CatalogError(
          503,
          "Discogs could not be reached. Saved shop drafts are unaffected.",
        );
      }
      if (response.status === 429)
        throw new CatalogError(
          429,
          "Discogs is rate limiting requests. Wait a moment and retry; your draft is saved.",
        );
      if (response.status === 404)
        throw new CatalogError(404, "Discogs could not find this album source.");
      if (!response.ok)
        throw new CatalogError(
          502,
          "Discogs could not return this album. Check the server token and retry.",
        );
      try {
        return await response.json();
      } catch {
        throw new CatalogError(502, "Discogs returned invalid metadata. Please retry.");
      }
    });
  discogsQueue = task.finally(() => new Promise((resolve) => setTimeout(resolve, 1050)));
  // The queue owns failures; callers receive the original task's rejection.
  void discogsQueue.catch(() => {});
  return task;
}
export async function searchDiscogs(query: string) {
  const ref = parseDiscogsReference(query);
  if (ref)
    return [
      { ...ref, title: `${ref.type === "master" ? "Album" : "Album source"} ${ref.id}`, thumb: "" },
    ];
  if (/^https?:|^\w+:\/\//i.test(query))
    throw new CatalogError(
      400,
      "Paste a valid discogs.com master/release URL, or search by album and artist.",
    );
  const params = new URLSearchParams({ q: query, type: "master", per_page: "20", page: "1" });
  const result = (await discogs(`/database/search?${params}`)) as {
    results?: { id: number; type: string; title: string; thumb?: string }[];
  };
  return (result.results ?? [])
    .filter((r) => r.type === "master")
    .map((r) => ({ type: "master" as const, id: r.id, title: r.title, thumb: r.thumb ?? "" }));
}
type DiscogsTrack = {
  title?: string;
  position?: string;
  duration?: string;
  type_?: string;
  sub_tracks?: DiscogsTrack[];
};
function flattenTracks(input: DiscogsTrack[]): AlbumMetadata["tracks"] {
  return input.flatMap((track) => {
    if (track.type_ === "heading") return [];
    if (track.sub_tracks?.length) return flattenTracks(track.sub_tracks);
    if (!track.title?.trim()) return [];
    const time = track.duration?.match(/^(\d+):(\d{2})$/);
    return [
      {
        title: track.title.trim(),
        position: track.position ?? "",
        seconds: time ? Number(time[1]) * 60 + Number(time[2]) : null,
      },
    ];
  });
}
export async function fetchDiscogsAlbum(reference: DiscogsReference): Promise<AlbumMetadata> {
  const data = (await discogs(
    `/${reference.type === "master" ? "masters" : "releases"}/${reference.id}`,
  )) as {
    title?: string;
    year?: number;
    artists?: { name: string; join?: string }[];
    genres?: string[];
    styles?: string[];
    labels?: { name: string }[];
    images?: { uri?: string }[];
    tracklist?: DiscogsTrack[];
  };
  const parsed = metadataSchema.safeParse({
    title: data.title,
    artist: data.artists?.map((a) => a.name.replace(/\s*\(\d+\)$/, "")).join(" & "),
    year: data.year && data.year >= 1800 ? data.year : null,
    genre: metadataGenre(data.genres?.[0] ?? "World"),
    label: data.labels?.map((l) => l.name).join(" / ") ?? "",
    artworkUrl: data.images?.[0]?.uri ?? null,
    tracks: flattenTracks(data.tracklist ?? []),
    sources: [
      {
        label: "Data provided by Discogs",
        url: `https://www.discogs.com/${reference.type}/${reference.id}`,
      },
    ],
    note: "Album track list; physical pressing variants are not separate collection items.",
  });
  if (!parsed.success)
    throw new CatalogError(
      502,
      "Discogs returned an incomplete album or track list. Choose another source link.",
    );
  return parsed.data;
}
export async function fetchSpotifyMatch(id: string, token: string) {
  async function request(path: string) {
    let response: Response;
    try {
      response = await fetch(`https://api.spotify.com/v1${path}`, {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(15000),
      });
    } catch {
      throw new CatalogError(503, "Spotify could not be reached. Reconnect Spotify and retry.");
    }
    if (!response.ok)
      throw new CatalogError(
        response.status === 401 ? 401 : 502,
        "Spotify could not verify this album. Reconnect Spotify and retry.",
      );
    return response.json();
  }
  const album = (await request(`/albums/${encodeURIComponent(id)}`)) as {
    name: string;
    artists: { name: string }[];
    tracks: { items: { name: string }[]; next: string | null };
  };
  const tracks = [...album.tracks.items];
  let next = album.tracks.next;
  while (next) {
    if (tracks.length >= 500) throw new CatalogError(400, "Album is too large to match.");
    const page = (await request(`/albums/${id}/tracks?limit=50&offset=${tracks.length}`)) as {
      items: { name: string }[];
      next: string | null;
    };
    if (!page.items.length)
      throw new CatalogError(502, "Spotify returned an incomplete track list.");
    tracks.push(...page.items);
    next = page.next;
  }
  // Do not filter by is_playable: matching and regional playback are different concerns.
  return {
    title: album.name,
    artist: album.artists.map((a) => a.name).join(", "),
    tracks: tracks.map((t) => ({ title: t.name })),
  };
}

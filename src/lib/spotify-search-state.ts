import { z } from "zod";
import type { SpotifyAlbumSummary } from "./spotify-record";

const KEY = "vinylgroove.spotify.search.v1";
const stateSchema = z.object({
  query: z.string().max(2000),
  lastQuery: z.string().max(2000),
  albums: z
    .array(
      z
        .object({
          id: z.string().regex(/^[a-zA-Z0-9]{22}$/),
          uri: z.string(),
          name: z.string(),
          artists: z.array(z.object({ name: z.string() })),
          images: z.array(z.object({ url: z.string() })),
          release_date: z.string().optional(),
          total_tracks: z.number().int().nonnegative().optional(),
        })
        .transform(({ release_date, total_tracks, ...album }): SpotifyAlbumSummary => ({
          ...album,
          ...(release_date !== undefined ? { release_date } : {}),
          ...(total_tracks !== undefined ? { total_tracks } : {}),
        })),
    )
    .max(1000),
  nextOffset: z.number().int().nonnegative().nullable(),
  searched: z.boolean(),
});

export type SpotifySearchState = z.infer<typeof stateSchema>;

export function readSpotifySearchState(): SpotifySearchState | null {
  if (typeof window === "undefined") return null;
  try {
    const result = stateSchema.safeParse(JSON.parse(sessionStorage.getItem(KEY) ?? "null"));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

export function saveSpotifySearchState(state: SpotifySearchState) {
  try {
    // The schema strips extra API fields; only search UI data is kept in this tab.
    sessionStorage.setItem(KEY, JSON.stringify(stateSchema.parse(state)));
  } catch {
    // Searching still works when the browser cannot preserve navigation state.
  }
}

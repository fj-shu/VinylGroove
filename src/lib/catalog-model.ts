import { z } from "zod";
import {
  GENRES,
  WORLD,
  slug,
  getRecord,
  hash,
  type Genre,
  type Record as VinylRecord,
  type Store,
} from "./records";

export const CATALOG_GENRES = [...GENRES, "Pop", "R&B"] as const;
export const CATALOG_CITIES = WORLD.flatMap((continent) =>
  continent.countries.flatMap((country) =>
    country.cities.map((name) => ({
      id: `${slug(country.name)}:${slug(name)}`,
      name,
      country: country.name,
      continent: continent.id,
    })),
  ),
);
export const idSchema = z
  .string()
  .min(1)
  .max(160)
  .regex(/^[a-zA-Z0-9._~:-]+$/);
export const genreSchema = z.enum(CATALOG_GENRES);
export const metadataSchema = z.object({
  title: z.string().trim().min(1).max(500),
  artist: z.string().trim().min(1).max(500),
  year: z.number().int().min(1800).max(2200).nullable(),
  genre: genreSchema,
  label: z.string().max(500),
  artworkUrl: z
    .string()
    .max(3000)
    .refine(
      (url) => url.startsWith("/covers/") || url.startsWith("https://"),
      "Artwork must use HTTPS or a local cover asset.",
    )
    .nullable(),
  tracks: z
    .array(
      z.object({
        title: z.string().min(1).max(1000),
        seconds: z.number().nonnegative().nullable(),
        position: z.string().max(40).optional(),
      }),
    )
    .min(1)
    .max(500),
  sources: z
    .array(z.object({ label: z.string().max(120), url: z.string().url().max(3000) }))
    .max(10),
  note: z.string().max(2000).default(""),
});
export type AlbumMetadata = z.infer<typeof metadataSchema>;
export const shopDraftSchema = z
  .object({
    id: idSchema.optional(),
    name: z.string().trim().min(1).max(120),
    cityId: z
      .string()
      .refine((id) => CATALOG_CITIES.some((c) => c.id === id), "Choose an existing city."),
    description: z.string().trim().min(1).max(2000),
    genres: z.array(genreSchema).min(1).max(12),
    entries: z
      .array(
        z.object({ albumId: idSchema, genre: genreSchema, note: z.string().max(1000).default("") }),
      )
      .max(300),
  })
  .superRefine((data, ctx) => {
    if (new Set(data.entries.map((e) => e.albumId)).size !== data.entries.length)
      ctx.addIssue({ code: "custom", message: "An album can appear only once in a shop." });
    if (data.entries.some((entry) => !data.genres.includes(entry.genre)))
      ctx.addIssue({
        code: "custom",
        message: "Each album must belong to one of this shop's genres.",
      });
  });
export type ShopDraft = z.infer<typeof shopDraftSchema>;
export type CatalogAlbum = {
  id: string;
  fingerprint: string;
  trackKey: string;
  source_kind: "seed" | "discogs";
  source_type: "master" | "release" | null;
  source_id: number | null;
  ever_published: boolean;
  metadata: AlbumMetadata | null;
  metadataStatus: "fresh" | "seed" | "unavailable";
  metadataExpiresAt?: string | null;
  spotify: { album_id: string; status: "confirmed" | "needs_review"; verified_at: string } | null;
};
export type ShopDetail = {
  id: string;
  draft: ShopDraft;
  published: boolean;
  archived: boolean;
  revisionId: string;
  albums: CatalogAlbum[];
};
export type PublicShop = {
  store: Store;
  records: VinylRecord[];
  entries: ShopDraft["entries"];
  archived: boolean;
};
export type AdminSession = {
  configured: boolean;
  authenticated: boolean;
  discogsConfigured: boolean;
  email: string | null;
  missing: string[];
};
export type CatalogFailure = { ok: false; error: string; status: number };
export type CatalogResult<T> = { ok: true; value: T } | CatalogFailure;

// Version-neutral comparison: keep live/remix/acoustic words, ignore remaster labels.
export function normalizeMusicText(text: string) {
  return text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(
      /\s*[([{\-–—:]\s*(?:\d{4}\s*)?(?:re-?master(?:ed)?)(?:\s+(?:in\s+)?\d{4})?(?:\s+(?:edition|version))?\s*[)\]}]?\s*$/i,
      "",
    )
    .toLocaleLowerCase("en")
    .replace(/[^\p{L}\p{N}]/gu, "");
}
export function trackMultiset(tracks: { title: string }[]) {
  return tracks.map((track) => normalizeMusicText(track.title)).sort();
}
export function albumIdentity(metadata: AlbumMetadata) {
  const title = metadata.title.replace(
    /\s*[([{\-–—:]\s*(?:(?:deluxe|expanded|legacy|special|anniversary)(?:\s+\d+)?(?:\s+edition)?|\d{4}\s+remaster(?:ed)?)\s*[)\]}]?\s*$/i,
    "",
  );
  const artist = metadata.artist.replace(/\s*\(\d+\)/g, "");
  return JSON.stringify([
    normalizeMusicText(artist),
    normalizeMusicText(title),
    trackMultiset(metadata.tracks),
  ]);
}
export function compareTracklists(expected: { title: string }[], actual: { title: string }[]) {
  const remaining = new Map<string, number>();
  expected.forEach((t) => {
    const key = normalizeMusicText(t.title);
    remaining.set(key, (remaining.get(key) ?? 0) + 1);
  });
  const extra: string[] = [];
  actual.forEach((t) => {
    const key = normalizeMusicText(t.title),
      count = remaining.get(key) ?? 0;
    if (count) remaining.set(key, count - 1);
    else extra.push(t.title);
  });
  const missing: string[] = [];
  expected.forEach((t) => {
    const key = normalizeMusicText(t.title),
      count = remaining.get(key) ?? 0;
    if (count) {
      missing.push(t.title);
      remaining.set(key, count - 1);
    }
  });
  return { matches: !missing.length && !extra.length && expected.length > 0, missing, extra };
}

export function metadataGenre(value: string): Genre {
  if (CATALOG_GENRES.includes(value as Genre)) return value as Genre;
  return /funk|soul/i.test(value) ? "Soul & Funk" : /hip.?hop/i.test(value) ? "Hip-Hop" : "World";
}

export function catalogAlbumRecord(album: CatalogAlbum, genre?: Genre, note?: string): VinylRecord {
  const meta = album.metadata;
  const { artworkUrl: _oldArtwork, ...base } = getRecord(album.id);
  const tracks = (meta?.tracks ?? []).map((t, index) => ({
    title: t.title,
    seconds: t.seconds && t.seconds > 0 ? t.seconds : 180,
    seed: hash(`${album.id}:${index}:${t.title}`),
    ...(!t.seconds ? { durationEstimated: true } : {}),
  }));
  let split = 1,
    elapsed = 0,
    best = Infinity;
  const half = tracks.reduce((sum, t) => sum + t.seconds, 0) / 2;
  for (let i = 1; i < tracks.length; i++) {
    elapsed += tracks[i - 1]!.seconds;
    if (Math.abs(half - elapsed) < best) {
      best = Math.abs(half - elapsed);
      split = i;
    }
  }
  return {
    ...base,
    title: meta?.title ?? "Album details unavailable",
    artist: meta?.artist ?? "Source metadata could not be refreshed",
    year: meta?.year ?? 0,
    genre: genre ?? meta?.genre ?? "World",
    label: meta?.label ?? "",
    sides: { A: tracks.slice(0, split), B: tracks.slice(split) },
    ...(meta?.artworkUrl ? { artworkUrl: meta.artworkUrl } : {}),
    catalog: {
      sources: meta?.sources ?? [],
      editionNote:
        meta?.note ?? "External metadata is temporarily unavailable; your collection is preserved.",
      managed: true,
      metadataStatus: album.metadataStatus,
      metadataExpiresAt: album.metadataExpiresAt ?? null,
      spotifyAlbumId: album.spotify?.status === "confirmed" ? album.spotify.album_id : null,
    },
    ...(note ? { curatorNote: note } : {}),
  };
}

export function withoutExpiredMetadata(record: VinylRecord, now = Date.now()): VinylRecord {
  const expiry = record.catalog?.metadataExpiresAt;
  if (!expiry || Date.parse(expiry) > now || record.catalog?.metadataStatus === "unavailable")
    return record;
  const { artworkUrl: _art, ...rest } = record;
  return {
    ...rest,
    title: "Album details unavailable",
    artist: "Source metadata could not be refreshed",
    year: 0,
    label: "",
    genre: "World",
    sides: { A: [], B: [] },
    catalog: {
      ...record.catalog!,
      sources: [],
      editionNote: "External metadata has expired. Your shop and collection are preserved.",
      metadataStatus: "unavailable",
    },
  };
}

export function shopPresentation(detail: ShopDetail): PublicShop {
  const city = CATALOG_CITIES.find((city) => city.id === detail.draft.cityId)!;
  const records = detail.draft.entries.flatMap((entry) => {
    const album = detail.albums.find((a) => a.id === entry.albumId);
    return album ? [catalogAlbumRecord(album, entry.genre, entry.note)] : [];
  });
  return {
    store: {
      id: detail.id,
      name: detail.draft.name,
      city: city.name,
      country: city.country,
      street: city.name,
      vibe: detail.draft.description,
      genres: detail.draft.genres,
      since: 2026,
      recordCount: detail.draft.entries.length,
    },
    records,
    entries: detail.draft.entries,
    archived: detail.archived,
  };
}

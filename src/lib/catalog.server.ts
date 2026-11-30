import { shopPresentation } from "./catalog-model";
import { catalogSeed } from "./catalog-seed";
import { getRecord, storesFor, WORLD, type Record as VinylRecord, type Store } from "./records";
import { DRAGON_GROOVE_ALBUMS, DRAGON_GROOVE_STORE_ID } from "./dragon-groove";
import {
  albumIdentity,
  CATALOG_CITIES,
  catalogAlbumRecord,
  compareTracklists,
  metadataSchema,
  trackMultiset,
  type AlbumMetadata,
  type CatalogAlbum,
  type PublicShop,
  type ShopDetail,
  type ShopDraft,
} from "./catalog-model";
import { CatalogError, catalogSettings, requireAdmin } from "./catalog-auth.server";
import { fetchDiscogsAlbum, fetchSpotifyMatch, searchDiscogs } from "./catalog-providers.server";

export type AlbumRow = Omit<CatalogAlbum, "metadata" | "metadataStatus" | "trackKey"> & {
  track_key: string;
  cached_metadata: unknown;
  expires_at: string | null;
};
type ShopRow = Omit<ShopDetail, "albums"> & { albums?: AlbumRow[] };

export async function catalogRpc<T>(action: string, payload: unknown = {}): Promise<T> {
  const { url, key } = catalogSettings();
  if (!url || !key) throw new CatalogError(503, "The catalog database is not configured.");
  let response: Response;
  try {
    response = await fetch(`${url}/rest/v1/rpc/vg_catalog`, {
      method: "POST",
      headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ action, payload }),
      signal: AbortSignal.timeout(20000),
    });
  } catch {
    throw new CatalogError(
      503,
      "The catalog database is unavailable. Retry without discarding your draft.",
    );
  }
  if (!response.ok)
    throw new CatalogError(
      503,
      "The catalog database rejected this operation. Check the migration/setup, refresh the editor and retry. Saved and published content is unchanged.",
    );
  return response.json() as Promise<T>;
}
const refreshing = new Map<string, Promise<AlbumRow>>();
const retryAfter = new Map<string, number>();
async function refreshRow(row: AlbumRow) {
  if (!row.source_type || !row.source_id) return row;
  if ((retryAfter.get(row.id) ?? 0) > Date.now()) return row;
  let pending = refreshing.get(row.id);
  if (!pending) {
    pending = (async () => {
      const metadata = await fetchDiscogsAlbum({ type: row.source_type!, id: row.source_id! });
      return catalogRpc<AlbumRow>("refresh_cache", {
        id: row.id,
        metadata,
        trackKey: JSON.stringify(trackMultiset(metadata.tracks)),
      });
    })()
      .catch((error: unknown) => {
        retryAfter.set(row.id, Date.now() + 60000);
        throw error;
      })
      .finally(() => refreshing.delete(row.id));
    refreshing.set(row.id, pending);
  }
  return pending;
}
export async function hydrateAlbum(row: AlbumRow): Promise<CatalogAlbum> {
  let current = row;
  const expired =
    row.source_kind === "discogs" && (!row.expires_at || Date.parse(row.expires_at) <= Date.now());
  if (expired) {
    try {
      current = await refreshRow(row);
    } catch {
      /* serve own curation, not expired provider content */
    }
  }
  const valid =
    current.source_kind === "seed" ||
    (!!current.expires_at && Date.parse(current.expires_at) > Date.now());
  const parsed = valid ? metadataSchema.safeParse(current.cached_metadata) : null;
  return {
    id: current.id,
    fingerprint: current.fingerprint,
    trackKey: current.track_key,
    source_kind: current.source_kind,
    source_type: current.source_type,
    source_id: current.source_id,
    ever_published: current.ever_published,
    metadata: parsed?.success ? parsed.data : null,
    metadataStatus: parsed?.success
      ? current.source_kind === "seed"
        ? "seed"
        : "fresh"
      : "unavailable",
    metadataExpiresAt: current.expires_at,
    spotify: current.spotify,
  };
}
async function hydrateShop(row: ShopRow): Promise<ShopDetail> {
  // Sequential loading cooperates with the shared provider queue and prevents request bursts.
  const albums: CatalogAlbum[] = [];
  for (const album of row.albums ?? []) albums.push(await hydrateAlbum(album));
  return { ...row, albums };
}
const databaseConfigured = () => {
  const config = catalogSettings();
  return !!config.url && !!config.key;
};
function legacyAlbum(id: string): VinylRecord | null {
  if (
    DRAGON_GROOVE_ALBUMS.some((a) => id === `dragongroove.${a.key}`) ||
    /^starter\.[a-z0-9-]+\.\d+$/.test(id) ||
    /^[a-z0-9-]+~\d+\.[a-z0-9-]+\.\d+$/.test(id)
  )
    return getRecord(id);
  return null;
}
export async function publicAlbums(ids: string[]) {
  if (!ids.length) return [];
  const rows = databaseConfigured() ? await catalogRpc<AlbumRow[]>("public_albums", { ids }) : [];
  const result: VinylRecord[] = [];
  for (const id of ids) {
    const row = rows.find((row) => row.id === id);
    if (row) result.push(catalogAlbumRecord(await hydrateAlbum(row)));
    else {
      const legacy = legacyAlbum(id);
      if (legacy) result.push(legacy);
    }
  }
  return result;
}
export async function publicShops(country: string) {
  const region = WORLD.flatMap((c) => c.countries).find((c) => c.name === country);
  if (!region) throw new CatalogError(400, "Choose an existing country or region.");
  const legacy = region.cities.flatMap((city) => storesFor(country, city));
  if (!databaseConfigured()) return legacy;
  const data = await catalogRpc<{ legacyManaged: boolean; shops: ShopRow[] }>("public_shops", {
    country,
  });
  const managed = data.shops.map((row) => shopPresentation({ ...row, albums: [] }).store);
  return [
    ...managed,
    ...legacy.filter(
      (s) =>
        !managed.some((m) => m.id === s.id) &&
        !(data.legacyManaged && s.id === DRAGON_GROOVE_STORE_ID),
    ),
  ];
}
export async function publicShop(id: string): Promise<PublicShop | null> {
  if (databaseConfigured()) {
    const row = await catalogRpc<ShopRow | null>("public_shop", { id });
    if (row) return shopPresentation(await hydrateShop(row));
    if (id === DRAGON_GROOVE_STORE_ID) {
      const data = await catalogRpc<{ legacyManaged: boolean }>("public_shops", {
        country: "Japan",
      });
      if (data.legacyManaged) return null;
    }
  }
  const country = WORLD.flatMap((c) => c.countries).find((co) =>
    co.cities.some((city) => storesFor(co.name, city).some((shop) => shop.id === id)),
  );
  if (!country) return null;
  const store = country.cities
    .flatMap((city) => storesFor(country.name, city))
    .find((shop) => shop.id === id)!;
  const { storeCrate } = await import("./records");
  const records = store.genres.flatMap((genre) => storeCrate(id, genre));
  return {
    store,
    records,
    entries: records.map((record) => ({ albumId: record.id, genre: record.genre, note: "" })),
    archived: false,
  };
}
export async function initializeCatalog() {
  await requireAdmin();
  return catalogRpc("seed", catalogSeed());
}
export async function adminShops() {
  await requireAdmin();
  const rows = await catalogRpc<ShopRow[]>("admin_shops");
  return rows.map((r) => ({ ...r, albums: [] }));
}
export async function adminShop(id: string) {
  await requireAdmin();
  const row = await catalogRpc<ShopRow | null>("admin_shop", { id });
  if (!row) throw new CatalogError(404, "Shop not found.");
  return hydrateShop(row);
}
export async function adminAlbums() {
  await requireAdmin();
  const rows = await catalogRpc<AlbumRow[]>("admin_albums");
  const albums: CatalogAlbum[] = [];
  for (const row of rows) albums.push(await hydrateAlbum(row));
  return albums;
}
export async function saveShop(draft: ShopDraft) {
  await requireAdmin();
  return hydrateShop(await catalogRpc<ShopRow>("save_shop", draft));
}
export async function publishShop(id: string) {
  const detail = await adminShop(id);
  if (!detail.draft.entries.length)
    throw new CatalogError(400, "Add at least one album before publishing.");
  if (detail.albums.some((a) => !a.metadata))
    throw new CatalogError(400, "Refresh the unavailable album metadata before publishing.");
  return hydrateShop(await catalogRpc<ShopRow>("publish_shop", { id }));
}
export async function archiveShop(id: string) {
  await requireAdmin();
  await catalogRpc("archive_shop", { id });
  return { archived: true };
}
export async function discogsSearch(query: string) {
  await requireAdmin();
  return searchDiscogs(query);
}
export async function importAlbum(sourceType: "master" | "release", sourceId: number) {
  await requireAdmin();
  const metadata = await fetchDiscogsAlbum({ type: sourceType, id: sourceId });
  return hydrateAlbum(
    await catalogRpc<AlbumRow>("import_album", {
      sourceType,
      sourceId,
      identity: albumIdentity(metadata),
      trackKey: JSON.stringify(trackMultiset(metadata.tracks)),
      metadata,
    }),
  );
}
export async function confirmSpotify(id: string, spotifyId: string, token: string) {
  await requireAdmin();
  const rows = await catalogRpc<AlbumRow[]>("admin_albums");
  const row = rows.find((a) => a.id === id);
  if (!row) throw new CatalogError(404, "Album not found.");
  const album = await hydrateAlbum(row);
  if (!album.metadata)
    throw new CatalogError(400, "Refresh the album metadata before matching Spotify.");
  const candidate = await fetchSpotifyMatch(spotifyId, token);
  const comparison = compareTracklists(album.metadata.tracks, candidate.tracks);
  if (!comparison.matches)
    throw new CatalogError(
      400,
      `Track lists do not match. Missing: ${comparison.missing.length}; extra: ${comparison.extra.length}. Nothing was changed.`,
    );
  // The database rechecks the track signature against concurrent source refreshes.
  return hydrateAlbum(
    await catalogRpc<AlbumRow>("confirm_spotify", { id, spotifyId, trackKey: album.trackKey }),
  );
}

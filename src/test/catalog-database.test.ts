// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { catalogSeed } from "@/lib/catalog-seed";
import {
  albumIdentity,
  trackMultiset,
  type AlbumMetadata,
  type ShopDraft,
} from "@/lib/catalog-model";

type Document = { id: string; draft: ShopDraft; archived: boolean };
type DatabaseAlbum = {
  id: string;
  track_key: string;
  cached_metadata: AlbumMetadata;
  spotify: { status: string } | null;
};
const database = new PGlite();
async function rpc<T = unknown>(action: string, payload: unknown = {}): Promise<T> {
  const result = await database.query<{ value: T }>(
    "select public.vg_catalog($1,$2::jsonb) as value",
    [action, JSON.stringify(payload)],
  );
  return result.rows[0]!.value;
}
beforeAll(async () => {
  await database.exec(
    "create role anon; create role authenticated; create role service_role bypassrls;",
  );
  await database.exec(
    readFileSync(
      new URL("../../supabase/migrations/202611070001_catalog.sql", import.meta.url),
      "utf8",
    ),
  );
}, 30000);
beforeEach(async () => {
  await database.exec(
    "truncate vg_shops,vg_shop_revisions,vg_shop_albums,vg_albums,vg_spotify_links,vg_external_metadata_cache,vg_cities cascade",
  );
  await rpc("seed", catalogSeed());
});
afterAll(async () => {
  await database.close();
});

describe("Catalog PostgreSQL transactions", () => {
  it("migrates all 19 legacy albums and 48 cities without changing their IDs", async () => {
    const albums = await rpc<{ id: string }[]>("public_albums", {
      ids: catalogSeed().albums.map((a) => a.id),
    });
    expect(albums).toHaveLength(19);
    expect(albums.map((a) => a.id)).toContain("dragongroove.blonde");
    expect(await rpc("cities")).toHaveLength(48);
    await rpc("seed", catalogSeed());
    expect((await database.query("select id from vg_albums")).rows).toHaveLength(19);
  });
  it("keeps draft edits private and publishes a complete revision atomically", async () => {
    const old = await rpc<Document>("public_shop", { id: "tokyo~dragongroove" });
    await rpc("save_shop", {
      ...old.draft,
      name: "Private new name",
      description: "Private draft",
      entries: old.draft.entries.slice(0, 2),
    });
    const live = await rpc<Document>("public_shop", { id: old.id });
    expect(live.draft.name).toBe("DragonGroove");
    expect(live.draft.entries).toHaveLength(19);
    const draft = await rpc<Document>("admin_shop", { id: old.id });
    expect(draft.draft.name).toBe("Private new name");
    await rpc("publish_shop", { id: old.id });
    expect((await rpc<Document>("public_shop", { id: old.id })).draft.entries).toHaveLength(2);
  });
  it("hides never-published albums but preserves collections after a shop is archived", async () => {
    const metadata = { ...catalogSeed().albums[0]!.metadata, title: "A private album" };
    const imported = await rpc<DatabaseAlbum>("import_album", {
      sourceType: "master",
      sourceId: 123,
      metadata,
      identity: albumIdentity(metadata),
      trackKey: JSON.stringify(trackMultiset(metadata.tracks)),
    });
    expect(await rpc("public_albums", { ids: [imported.id] })).toEqual([]);
    expect(
      (await rpc<{ shops: Document[] }>("public_shops", { country: "Japan" })).shops,
    ).toHaveLength(1);
    await rpc("archive_shop", { id: "tokyo~dragongroove" });
    expect((await rpc<{ shops: Document[] }>("public_shops", { country: "Japan" })).shops).toEqual(
      [],
    );
    expect((await rpc<Document>("public_shop", { id: "tokyo~dragongroove" })).archived).toBe(true);
    expect(await rpc("public_albums", { ids: ["dragongroove.blonde"] })).toHaveLength(1);
  });
  it("reuses the same album for reordered/remastered source variants and multiple shops", async () => {
    const source = catalogSeed().albums[0]!;
    const metadata = {
      ...source.metadata,
      title: `${source.metadata.title} (Deluxe Edition)`,
      tracks: [...source.metadata.tracks]
        .reverse()
        .map((t) => ({ ...t, title: `${t.title} - 2020 Remaster` })),
    };
    const imported = await rpc<DatabaseAlbum>("import_album", {
      sourceType: "release",
      sourceId: 456,
      metadata,
      identity: albumIdentity(metadata),
      trackKey: JSON.stringify(trackMultiset(metadata.tracks)),
    });
    expect(imported.id).toBe(source.id);
    const shop = await rpc<Document>("save_shop", {
      name: "Another shop",
      cityId: "japan:osaka",
      description: "Another curator",
      genres: ["Jazz"],
      entries: [{ albumId: source.id, genre: "Jazz", note: "My own note" }],
    });
    await rpc("publish_shop", { id: shop.id });
    expect((await rpc<Document>("public_shop", { id: shop.id })).draft.entries[0]!.note).toBe(
      "My own note",
    );
    expect((await database.query("select id from vg_albums")).rows).toHaveLength(19);
  });
  it("rolls back malformed saves and rejects publishing empty drafts", async () => {
    const before = (await database.query("select id from vg_shop_revisions")).rows.length;
    await expect(
      rpc("save_shop", {
        name: "Bad shop",
        cityId: "japan:tokyo",
        description: "Bad",
        genres: ["Jazz"],
        entries: [{ albumId: "unknown", genre: "Jazz" }],
      }),
    ).rejects.toThrow();
    expect((await database.query("select id from vg_shop_revisions")).rows).toHaveLength(before);
    const shop = await rpc<Document>("save_shop", {
      name: "Empty shop",
      cityId: "japan:tokyo",
      description: "Draft",
      genres: ["Jazz"],
      entries: [],
    });
    await expect(rpc("publish_shop", { id: shop.id })).rejects.toThrow("at least one");
  });
  it("does not let a stale confirmation validate a changed song list", async () => {
    const row = (await rpc<DatabaseAlbum[]>("admin_albums")).find(
      (a) => a.id === "dragongroove.blonde",
    )!;
    await rpc("confirm_spotify", {
      id: row.id,
      spotifyId: "a".repeat(22),
      trackKey: row.track_key,
    });
    await rpc("refresh_cache", {
      id: row.id,
      metadata: row.cached_metadata,
      trackKey: JSON.stringify(["changed song"]),
    });
    expect(
      (await rpc<DatabaseAlbum[]>("admin_albums")).find((a) => a.id === row.id)!.spotify!.status,
    ).toBe("needs_review");
    await expect(
      rpc("confirm_spotify", { id: row.id, spotifyId: "b".repeat(22), trackKey: row.track_key }),
    ).rejects.toThrow("changed");
  });
  it("denies direct anonymous table and RPC access", async () => {
    await database.exec("set role anon");
    await expect(database.query("select * from public.vg_shops")).rejects.toThrow(
      "permission denied",
    );
    await expect(rpc("admin_albums")).rejects.toThrow("permission denied");
    await database.exec("reset role");
  });
});

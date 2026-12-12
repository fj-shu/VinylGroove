// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { catalogSeed } from "@/lib/catalog-seed";
import {
  replaceWithGreatestHeat,
  GREATEST_HEAT_ID,
  RETIRED_WIND_BLOWS_ON_ID,
} from "@/lib/catalog-curation.server";
import {
  albumIdentity,
  trackMultiset,
  type AlbumMetadata,
  type ShopDraft,
} from "@/lib/catalog-model";

type Document = { id: string; revisionId: string; draft: ShopDraft; archived: boolean };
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
  async function originalCatalog() {
    await database.exec(
      "truncate vg_shops,vg_shop_revisions,vg_shop_albums,vg_albums,vg_spotify_links,vg_external_metadata_cache,vg_cities cascade",
    );
    const seed = catalogSeed();
    const metadata: AlbumMetadata = {
      title: "風繼續吹",
      artist: "張國榮",
      year: 1983,
      genre: "Rock",
      label: "華星唱片",
      artworkUrl: null,
      sources: [],
      note: "Retired album migration fixture",
      tracks: [{ title: "風繼續吹", seconds: 307 }],
    };
    const entries = seed.shop.entries.filter((entry) => entry.albumId !== GREATEST_HEAT_ID);
    entries.splice(12, 0, {
      albumId: RETIRED_WIND_BLOWS_ON_ID,
      genre: "Rock",
      note: "Old album note",
    });
    await rpc("seed", {
      ...seed,
      albums: [
        ...seed.albums.filter((album) => album.id !== GREATEST_HEAT_ID),
        {
          id: RETIRED_WIND_BLOWS_ON_ID,
          identity: albumIdentity(metadata),
          trackKey: JSON.stringify(trackMultiset(metadata.tracks)),
          metadata,
        },
      ],
      shop: { ...seed.shop, entries },
    });
  }
  function maintenance() {
    return {
      verifyAdmin: vi.fn(async () => {}),
      rpc,
      upsertSeedAlbum: vi.fn(async (album: ReturnType<typeof catalogSeed>["albums"][number]) => {
        const result = await database.query<{ id: string }>(
          "select public.vg_upsert_album($1::jsonb,true) as id",
          [JSON.stringify(album)],
        );
        return result.rows[0]!.id;
      }),
      assertRemovalAllowed: vi.fn(async () => {
        const refs = await database.query(
          "select r.shop_id from vg_shop_albums sa join vg_shop_revisions r on r.id=sa.revision_id where sa.album_id=$1 and r.shop_id<>$2",
          [RETIRED_WIND_BLOWS_ON_ID, "tokyo~dragongroove"],
        );
        if (refs.rows.length) throw new Error("Another shop references this album");
      }),
      removeOldAlbum: vi.fn(async () => {
        const live = await rpc<Document>("public_shop", { id: "tokyo~dragongroove" });
        expect(live.draft.entries.some((entry) => entry.albumId === GREATEST_HEAT_ID)).toBe(true);
        expect(live.draft.entries.some((entry) => entry.albumId === RETIRED_WIND_BLOWS_ON_ID)).toBe(
          false,
        );
        const old = await database.query<{ cache_key: string }>(
          "select cache_key from vg_albums where id=$1",
          [RETIRED_WIND_BLOWS_ON_ID],
        );
        await database.query("delete from vg_spotify_links where album_id=$1", [
          RETIRED_WIND_BLOWS_ON_ID,
        ]);
        await database.query("delete from vg_shop_albums where album_id=$1", [
          RETIRED_WIND_BLOWS_ON_ID,
        ]);
        await database.query("delete from vg_albums where id=$1", [RETIRED_WIND_BLOWS_ON_ID]);
        for (const row of old.rows)
          await database.query(
            "delete from vg_external_metadata_cache where cache_key=$1 and not exists(select 1 from vg_albums where cache_key=$1)",
            [row.cache_key],
          );
      }),
    };
  }

  it("replaces the album in place, deletes its row and links, and preserves the other 19 records", async () => {
    await originalCatalog();
    const before = await rpc<Document>("public_shop", { id: "tokyo~dragongroove" });
    const oldRows = await rpc<DatabaseAlbum[]>("public_albums", {
      ids: [RETIRED_WIND_BLOWS_ON_ID],
    });
    await rpc("confirm_spotify", {
      id: RETIRED_WIND_BLOWS_ON_ID,
      spotifyId: "a".repeat(22),
      trackKey: oldRows[0]!.track_key,
    });
    const deps = maintenance();
    expect(await replaceWithGreatestHeat(deps)).toMatchObject({
      changed: true,
      albumId: GREATEST_HEAT_ID,
    });
    const live = await rpc<Document>("public_shop", { id: before.id });
    expect(live.draft.entries).toEqual(
      before.draft.entries.map((entry) =>
        entry.albumId === RETIRED_WIND_BLOWS_ON_ID
          ? { albumId: GREATEST_HEAT_ID, genre: "Rock", note: "" }
          : entry,
      ),
    );
    expect(live.draft.name).toBe(before.draft.name);
    expect(live.draft.description).toBe(before.draft.description);
    expect(live.draft.entries).toHaveLength(20);
    expect(await rpc("public_albums", { ids: [RETIRED_WIND_BLOWS_ON_ID] })).toEqual([]);
    expect(
      (await database.query("select id from vg_albums where id=$1", [RETIRED_WIND_BLOWS_ON_ID]))
        .rows,
    ).toEqual([]);
    expect(
      (
        await database.query("select album_id from vg_spotify_links where album_id=$1", [
          RETIRED_WIND_BLOWS_ON_ID,
        ])
      ).rows,
    ).toEqual([]);
    expect(
      (
        await database.query(
          "select cache_key from vg_external_metadata_cache where cache_key=$1",
          ["seed:" + RETIRED_WIND_BLOWS_ON_ID],
        )
      ).rows,
    ).toEqual([]);
    const added = await rpc<DatabaseAlbum[]>("public_albums", { ids: [GREATEST_HEAT_ID] });
    expect(added[0]!.cached_metadata).toMatchObject({ title: "大熱", year: 2000 });
    expect(added[0]!.cached_metadata.tracks).toHaveLength(12);
    expect((await database.query("select id from vg_albums")).rows).toHaveLength(20);
    const retry = await replaceWithGreatestHeat(deps);
    expect(retry.changed).toBe(false);
    expect((await rpc<Document>("public_shop", { id: before.id })).revisionId).toBe(
      live.revisionId,
    );
  });

  it("requires administrator verification before any private read, import or deletion", async () => {
    const deps = maintenance();
    deps.verifyAdmin.mockRejectedValue(new Error("Sign in"));
    const call = vi.fn();
    await expect(replaceWithGreatestHeat({ ...deps, rpc: call })).rejects.toThrow("Sign in");
    for (const action of [
      call,
      deps.upsertSeedAlbum,
      deps.assertRemovalAllowed,
      deps.removeOldAlbum,
    ])
      expect(action).not.toHaveBeenCalled();
  });

  it("preserves unrelated unpublished drafts without importing or deleting content", async () => {
    await originalCatalog();
    const old = await rpc<Document>("public_shop", { id: "tokyo~dragongroove" });
    const draft = await rpc<Document>("save_shop", {
      ...old.draft,
      description: "Pending curator changes",
    });
    const deps = maintenance();
    await expect(replaceWithGreatestHeat(deps)).rejects.toThrow("unpublished draft");
    expect(deps.upsertSeedAlbum).not.toHaveBeenCalled();
    expect(deps.removeOldAlbum).not.toHaveBeenCalled();
    expect((await rpc<Document>("admin_shop", { id: old.id })).revisionId).toBe(draft.revisionId);
    expect((await rpc<Document>("public_shop", { id: old.id })).revisionId).toBe(old.revisionId);
  });

  it("does not restore an archived shop", async () => {
    await rpc("archive_shop", { id: "tokyo~dragongroove" });
    const deps = maintenance();
    await expect(replaceWithGreatestHeat(deps)).rejects.toThrow("available");
    expect(deps.removeOldAlbum).not.toHaveBeenCalled();
  });

  it("does not delete an album referenced by a different shop", async () => {
    await originalCatalog();
    const other = await rpc<Document>("save_shop", {
      name: "Another shop",
      cityId: "japan:osaka",
      description: "Another curator",
      genres: ["Rock"],
      entries: [{ albumId: RETIRED_WIND_BLOWS_ON_ID, genre: "Rock", note: "" }],
    });
    await rpc("publish_shop", { id: other.id });
    const deps = maintenance();
    await expect(replaceWithGreatestHeat(deps)).rejects.toThrow("Another shop");
    expect(deps.upsertSeedAlbum).not.toHaveBeenCalled();
    expect(deps.removeOldAlbum).not.toHaveBeenCalled();
  });

  it("keeps the original album if publishing fails", async () => {
    await originalCatalog();
    const deps = maintenance();
    await expect(
      replaceWithGreatestHeat({
        ...deps,
        rpc: async <T>(action: string, payload: unknown) => {
          if (action === "publish_shop") throw new Error("Publish unavailable");
          return rpc<T>(action, payload);
        },
      }),
    ).rejects.toThrow("Publish unavailable");
    expect(deps.removeOldAlbum).not.toHaveBeenCalled();
    expect(
      await rpc<DatabaseAlbum[]>("public_albums", { ids: [RETIRED_WIND_BLOWS_ON_ID] }),
    ).toHaveLength(1);
    expect(await rpc("public_albums", { ids: [GREATEST_HEAT_ID] })).toEqual([]);
  });

  it("does not reuse an album ID containing different metadata", async () => {
    await originalCatalog();
    const seed = catalogSeed().albums.find((album) => album.id === GREATEST_HEAT_ID)!;
    const metadata = { ...seed.metadata, title: "Different album" };
    await database.query("select public.vg_upsert_album($1::jsonb,true)", [
      JSON.stringify({ ...seed, metadata, identity: albumIdentity(metadata) }),
    ]);
    const deps = maintenance();
    await expect(replaceWithGreatestHeat(deps)).rejects.toThrow("does not match");
    expect(deps.removeOldAlbum).not.toHaveBeenCalled();
    expect(
      await rpc<DatabaseAlbum[]>("public_albums", { ids: [RETIRED_WIND_BLOWS_ON_ID] }),
    ).toHaveLength(1);
  });

  it("can retry a failed cleanup without duplicating or republishing the replacement", async () => {
    await originalCatalog();
    const deps = maintenance();
    const remove = deps.removeOldAlbum;
    await expect(
      replaceWithGreatestHeat({
        ...deps,
        removeOldAlbum: async () => {
          throw new Error("Cleanup unavailable");
        },
      }),
    ).rejects.toThrow("Cleanup unavailable");
    const live = await rpc<Document>("public_shop", { id: "tokyo~dragongroove" });
    expect(await replaceWithGreatestHeat({ ...deps, removeOldAlbum: remove })).toMatchObject({
      changed: false,
    });
    expect((await rpc<Document>("public_shop", { id: live.id })).revisionId).toBe(live.revisionId);
    expect(await rpc("public_albums", { ids: [RETIRED_WIND_BLOWS_ON_ID] })).toEqual([]);
  });

  it("initializes 20 curated albums and 48 cities without changing existing IDs", async () => {
    const albums = await rpc<{ id: string }[]>("public_albums", {
      ids: catalogSeed().albums.map((a) => a.id),
    });
    expect(albums).toHaveLength(20);
    expect(albums.map((a) => a.id)).toContain("dragongroove.blonde");
    expect(await rpc("cities")).toHaveLength(48);
    await rpc("seed", catalogSeed());
    expect((await database.query("select id from vg_albums")).rows).toHaveLength(20);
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
    expect(live.draft.entries).toHaveLength(20);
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
    expect((await database.query("select id from vg_albums")).rows).toHaveLength(20);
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

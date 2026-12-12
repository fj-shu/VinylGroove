import { existsSync, statSync } from "node:fs";
import { URL as NodeURL, fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { DRAGON_GROOVE_ALBUMS, DRAGON_GROOVE_STORE_ID } from "@/lib/dragon-groove";
import { findStore, getRecord, hash, storeCrate, storesFor } from "@/lib/records";

describe("DragonGroove catalog", () => {
  it("adds one curated Tokyo shop without replacing the generated shops", () => {
    const stores = storesFor("Japan", "Tokyo");
    expect(stores.filter((store) => store.id === DRAGON_GROOVE_STORE_ID)).toHaveLength(1);
    expect(findStore(DRAGON_GROOVE_STORE_ID)).toMatchObject({
      name: "DragonGroove",
      city: "Tokyo",
      country: "Japan",
      recordCount: 20,
    });
    expect(
      hash(JSON.stringify(stores.filter((store) => store.id !== DRAGON_GROOVE_STORE_ID))),
    ).toBe(1825413964);
    expect(storesFor("Japan", "Osaka").some((store) => store.id === DRAGON_GROOVE_STORE_ID)).toBe(
      false,
    );
  });

  it("contains the 20 curated albums exactly once across its genre crates", () => {
    const store = findStore(DRAGON_GROOVE_STORE_ID)!;
    const records = store.genres.flatMap((genre) => storeCrate(store.id, genre));
    expect(records).toHaveLength(20);
    expect(new Set(records.map((record) => record.id)).size).toBe(20);
    expect(records.map((record) => record.title).sort()).toEqual(
      DRAGON_GROOVE_ALBUMS.map((album) => album.title).sort(),
    );
    expect(storeCrate(store.id, "Ambient")).toEqual([]);
  });

  it("appends Leslie Cheung's Greatest Heat album to Rock without moving the existing record", () => {
    const records = storeCrate(DRAGON_GROOVE_STORE_ID, "Rock");
    expect(records.map((record) => record.id)).toEqual([
      "dragongroove.norman-fucking-rockwell",
      "dragongroove.greatest-heat",
    ]);
    const record = records[1]!;
    expect(record).toMatchObject({
      title: "大熱",
      artist: "張國榮",
      year: 2000,
      genre: "Rock",
    });
    expect([...record.sides.A, ...record.sides.B].map((track) => track.title)).toEqual([
      "我",
      "大熱",
      "侯斯頓之戀",
      "身邊有人",
      "奇蹟",
      "Don't Lie To Me",
      "午後紅茶",
      "沒有愛",
      "願你決定",
      "沒有煙總有花",
      "發燒 (國語)",
      "我 (國語)",
    ]);
    expect(DRAGON_GROOVE_ALBUMS.some((album) => album.key === "feng-ji-xu-chui")).toBe(false);
  });

  it.each(DRAGON_GROOVE_ALBUMS)(
    "rebuilds $title from its stable collection ID with artwork, sources and playable tracks",
    (album) => {
      const id = `dragongroove.${album.key}`;
      const record = getRecord(id);
      expect(record).toMatchObject({
        title: album.title,
        artist: album.artist,
        year: album.year,
        genre: album.genre,
        artworkUrl: album.artworkUrl,
      });
      expect(getRecord(id)).toEqual(record);
      const tracks = [...record.sides.A, ...record.sides.B];
      expect(tracks.map((track) => track.title)).toEqual(album.tracks.map((track) => track.title));
      expect(record.sides.A.length).toBeGreaterThan(0);
      expect(record.sides.B.length).toBeGreaterThan(0);
      tracks.forEach((track, index) => {
        expect(track.seconds).toBeGreaterThan(0);
        expect(Number.isInteger(track.seed)).toBe(true);
        expect(!!track.durationEstimated).toBe(album.tracks[index]!.seconds === null);
      });
      expect(record.catalog?.sources.some((source) => source.url.startsWith("https://"))).toBe(
        true,
      );
      const artwork = fileURLToPath(
        new NodeURL(`../../public${album.artworkUrl}`, import.meta.url),
      );
      expect(existsSync(artwork)).toBe(true);
      expect(statSync(artwork).size).toBeGreaterThan(1000);
    },
  );

  it("retains the requested bonus tracks and the pre-release status", () => {
    const names = (key: string) =>
      DRAGON_GROOVE_ALBUMS.find((album) => album.key === key)!.tracks.map((track) => track.title);
    expect(names("circles-deluxe").slice(-2)).toEqual(["Right", "Floating"]);
    expect(names("kind-of-blue-legacy")).toHaveLength(21);
    expect(names("tony-bennett-bill-evans-expanded")).toHaveLength(14);
    expect(names("love-for-sale-deluxe").slice(-2)).toEqual([
      "Just One Of Those Things",
      "You're The Top",
    ]);
    expect(names("city-pop-rendez-vous")).toHaveLength(12);
    expect(names("sweet-action-ii")).toHaveLength(7);
    expect(names("monica")).toHaveLength(9);
    expect(getRecord("dragongroove.sweet-action-ii").catalog?.releaseNote).toContain(
      "November 6, 2026",
    );
  });

  it.each([
    ["starter.jazz.1", 213795140],
    ["starter.soul-funk.2", 702161544],
    ["tokyo~0.jazz.0", 2458424224],
  ] as const)("preserves existing deterministic demo record %s", (id, fingerprint) => {
    expect(hash(JSON.stringify(getRecord(id)))).toBe(fingerprint);
  });
});

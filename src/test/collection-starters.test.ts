import { describe, expect, it } from "vitest";
import { migrateStarterCollection } from "@/lib/collection";
import { getRecord } from "@/lib/records";

describe("Collection starter selections", () => {
  it("removes only the deleted album from every box without replacing personal selections", () => {
    const saved = [
      {
        id: "first",
        name: "First Crate",
        recordIds: ["dragongroove.feng-ji-xu-chui", "dragongroove.blonde"],
      },
      {
        id: "personal",
        name: "Personal",
        recordIds: ["dragongroove.greatest-heat", "dragongroove.feng-ji-xu-chui"],
      },
    ];
    const migrated = migrateStarterCollection(saved);
    expect(migrated.map((box) => box.recordIds)).toEqual([
      ["dragongroove.blonde"],
      ["dragongroove.greatest-heat"],
    ]);
    expect(saved[0]!.recordIds).toHaveLength(2);
    expect(migrateStarterCollection(migrated)).toEqual(migrated);
  });

  it("replaces old starter slots while preserving personal selections, names and other boxes", () => {
    const saved = [
      {
        id: "first",
        name: "My records",
        recordIds: [
          "starter.jazz.1",
          "dragongroove.blonde",
          "starter.soul-funk.2",
          "starter.city-pop.3",
          "dragongroove.monica",
        ],
      },
      { id: "personal", name: "Personal", recordIds: ["starter.jazz.1"] },
    ];
    const migrated = migrateStarterCollection(saved);
    expect(migrated[0]).toEqual({
      id: "first",
      name: "My records",
      recordIds: [
        "starter.jasmine.1",
        "dragongroove.blonde",
        "dragongroove.monica",
        "starter.love-all-serve-all.1",
      ],
    });
    expect(migrated[1]).toEqual(saved[1]);
    expect(saved[0]!.recordIds[0]).toBe("starter.jazz.1");
    expect(migrateStarterCollection(migrated)).toEqual(migrated);
  });

  it("does not restore starter records the user already removed", () => {
    const saved = [{ id: "first", name: "First Crate", recordIds: [] }];
    expect(migrateStarterCollection(saved)).toEqual(saved);
    expect(migrateStarterCollection([])).toEqual([]);
  });

  it.each([
    ["starter.jasmine.1", "Jasmine", "Keith Jarrett & Charlie Haden", 8],
    ["dragongroove.monica", "Monica", "Jack Harlow", 9],
    ["starter.love-all-serve-all.1", "LOVE ALL SERVE ALL", "Fujii Kaze", 11],
  ] as const)(
    "resolves %s to the real album and playable track metadata",
    (id, title, artist, count) => {
      const record = getRecord(id);
      expect(record.title).toBe(title);
      expect(record.artist).toBe(artist);
      expect(record.artworkUrl).toMatch(/\.jpg$/);
      expect([...record.sides.A, ...record.sides.B]).toHaveLength(count);
      expect(record.catalog?.sources.length).toBeGreaterThan(0);
    },
  );
});

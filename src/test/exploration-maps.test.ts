import { describe, expect, it } from "vitest";
import { getExplorationMap, type ExplorationMap } from "@/lib/exploration-map";
import { WORLD } from "@/lib/records";

function checkMap(map: ExplorationMap, names: string[]) {
  expect(map.locations.map((location) => location.id)).toEqual(names);
  expect(map.context).toMatch(/^M/);
  expect(map.graticule).not.toContain("NaN");
  for (const location of map.locations) {
    expect(location.point.every(Number.isFinite)).toBe(true);
    expect(location.point[0]).toBeGreaterThan(15);
    expect(location.point[0]).toBeLessThan(985);
    expect(location.point[1]).toBeGreaterThan(15);
    expect(location.point[1]).toBeLessThan(585);
    expect(location.label[1]).toBeGreaterThanOrEqual(36);
    expect(location.label[1]).toBeLessThanOrEqual(560);
    const width = location.id.length * 9.4 + 18;
    const left = location.anchor === "end" ? location.label[0] - width + 8 : location.label[0] - 8;
    for (const other of map.locations) {
      if (other.id === location.id) continue;
      const covered =
        other.point[0] > left - 8 &&
        other.point[0] < left + width + 8 &&
        other.point[1] > location.label[1] - 30 &&
        other.point[1] < location.label[1] + 17;
      expect(covered, `${location.id} label obscures ${other.id}`).toBe(false);
    }
  }
}

describe("Exploration maps cover the available catalog", () => {
  for (const continent of WORLD) {
    it(`maps every available country in ${continent.name}`, async () => {
      const map = await getExplorationMap(continent.id);
      checkMap(
        map,
        continent.countries.map((country) => country.name),
      );
      expect(map.locations.every((location) => location.d?.startsWith("M"))).toBe(true);
    });
    for (const country of continent.countries) {
      it(`maps all cities in ${country.name}`, async () => {
        const map = await getExplorationMap(continent.id, country.name);
        checkMap(map, country.cities);
        expect(map.outline).toMatch(/^M/);
      });
    }
  }
  it("reports a missing region instead of displaying an unrelated map", async () => {
    await expect(getExplorationMap("unknown-continent")).rejects.toThrow("map is unavailable");
  });
});

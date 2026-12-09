import { beforeEach, describe, expect, it, vi } from "vitest";
import { Route } from "@/routes/explore";
import { fetchCatalogShops } from "@/lib/catalog-client";
import { getExplorationMap } from "@/lib/exploration-map";
import { storesFor } from "@/lib/records";

vi.mock("@/lib/catalog-client", () => ({ fetchCatalogShops: vi.fn() }));
vi.mock("@/lib/exploration-map", () => ({ getExplorationMap: vi.fn() }));

const map = { context: "", graticule: "", outline: "", locations: [] };
async function load(deps: { continent?: string; country?: string }) {
  const loader = Route.options.loader;
  if (typeof loader !== "function") throw new Error("Explore loader is missing");
  return loader({ deps } as Parameters<typeof loader>[0]);
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(getExplorationMap).mockResolvedValue(map);
});

describe("Explore country loading", () => {
  it("keeps the Japan map available when the catalog service fails", async () => {
    vi.mocked(fetchCatalogShops).mockRejectedValue(
      new Error("The catalog database is unavailable."),
    );

    expect(await load({ continent: "asia", country: "Japan" })).toEqual({
      map,
      shops: [],
      shopsUnavailable: true,
    });
    expect(getExplorationMap).toHaveBeenCalledWith("asia", "Japan");
    expect(fetchCatalogShops).toHaveBeenCalledWith("Japan");
  });

  it("loads the published shops after retrying a failed request", async () => {
    const shops = storesFor("Japan", "Tokyo");
    vi.mocked(fetchCatalogShops)
      .mockRejectedValueOnce(new Error("Catalog unavailable"))
      .mockResolvedValueOnce(shops);

    await load({ continent: "asia", country: "Japan" });
    expect(await load({ continent: "asia", country: "Japan" })).toEqual({
      map,
      shops,
      shopsUnavailable: false,
    });
    expect(fetchCatalogShops).toHaveBeenCalledTimes(2);
  });

  it("treats a successful empty shop list as available", async () => {
    vi.mocked(fetchCatalogShops).mockResolvedValue([]);

    expect(await load({ continent: "asia", country: "Japan" })).toEqual({
      map,
      shops: [],
      shopsUnavailable: false,
    });
  });

  it("opens the world and continent without contacting the catalog service", async () => {
    expect(await load({})).toEqual({ map: null, shops: [], shopsUnavailable: false });
    expect(await load({ continent: "asia" })).toEqual({
      map,
      shops: [],
      shopsUnavailable: false,
    });
    expect(fetchCatalogShops).not.toHaveBeenCalled();
  });

  it("preserves map-loading failures for the route error handler", async () => {
    vi.mocked(getExplorationMap).mockRejectedValue(new Error("Map unavailable"));

    await expect(load({ continent: "asia", country: "Japan" })).rejects.toThrow("Map unavailable");
    expect(fetchCatalogShops).not.toHaveBeenCalled();
  });
});

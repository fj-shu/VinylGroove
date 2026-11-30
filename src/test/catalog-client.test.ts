import { QueryClient } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fetchCatalogAlbum } from "@/lib/catalog-client";
import { catalogQuery } from "@/lib/catalog.functions";
import { getRecord } from "@/lib/records";

vi.mock("@/lib/catalog.functions", () => ({ catalogQuery: vi.fn() }));
beforeEach(() => vi.mocked(catalogQuery).mockReset());

describe("Collection to Play catalog loading", () => {
  it("opens a cached collected album without repeating its database lookup", async () => {
    const client = new QueryClient();
    const record = getRecord("dragongroove.blonde");
    client.setQueryData(["catalog", "albums", [record.id, "another-album"]], [record]);
    expect(await fetchCatalogAlbum(client, record.id)).toEqual(record);
    expect(catalogQuery).not.toHaveBeenCalled();
    client.clear();
  });

  it.each(["stale query", "expired metadata"])(
    "refreshes %s instead of serving an invalid cache",
    async (reason) => {
      const client = new QueryClient();
      const record = getRecord("dragongroove.blonde");
      const cached =
        reason === "expired metadata"
          ? {
              ...record,
              catalog: { ...record.catalog!, metadataExpiresAt: "2020-01-01T00:00:00Z" },
            }
          : record;
      client.setQueryData(["catalog", "albums", [record.id]], [cached], {
        updatedAt: reason === "stale query" ? Date.now() - 61000 : Date.now(),
      });
      vi.mocked(catalogQuery).mockResolvedValue({ ok: true, value: [record] });
      expect(await fetchCatalogAlbum(client, record.id)).toEqual(record);
      expect(catalogQuery).toHaveBeenCalledOnce();
      client.clear();
    },
  );

  it("keeps unknown managed albums unavailable rather than manufacturing demo data", async () => {
    const client = new QueryClient();
    vi.mocked(catalogQuery).mockResolvedValue({ ok: true, value: [] });
    expect(await fetchCatalogAlbum(client, "album.unknown")).toBeNull();
    client.clear();
  });
});

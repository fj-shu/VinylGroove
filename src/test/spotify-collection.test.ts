import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import {
  rememberSpotifyCollectionAlbum,
  savedSpotifyCollectionRecord,
} from "@/lib/spotify-collection";
import { fetchCatalogAlbum, fetchCatalogAlbums } from "@/lib/catalog-client";
import { catalogQuery } from "@/lib/catalog.functions";
import { QueryClient } from "@tanstack/react-query";
import { getRecord } from "@/lib/records";
import { collectedAlbum } from "./spotify-collection-fixture";
import { stubBrowserStorage } from "./browser-storage";

vi.mock("@/lib/catalog.functions", () => ({ catalogQuery: vi.fn() }));
beforeEach(() => {
  stubBrowserStorage();
  vi.mocked(catalogQuery).mockReset();
});
afterEach(() => vi.unstubAllGlobals());

describe("Collected Spotify album metadata", () => {
  it("restores cover, edition and complete track metadata from browser storage without tokens", () => {
    const album = {
      ...collectedAlbum,
      access_token: "never-store-this",
      allTracks: [
        ...collectedAlbum.tracks,
        {
          id: "unavailable",
          uri: "spotify:track:unavailable",
          name: "Region unavailable",
          duration_ms: 90000,
          is_playable: false,
        },
      ],
    };
    const id = rememberSpotifyCollectionAlbum(album);
    const record = savedSpotifyCollectionRecord(id)!;
    expect(record.title).toBe(album.name);
    expect(record.artworkUrl).toBe(album.images[0]!.url);
    expect(record.label).toBe(album.label);
    expect(record.catalog?.spotifyAlbumId).toBe(album.id);
    expect([...record.sides.A, ...record.sides.B].map((track) => track.title)).toEqual([
      "First song",
      "Region unavailable",
    ]);
    expect([...record.sides.A, ...record.sides.B].map((track) => track.seconds)).toEqual([123, 90]);
    expect(localStorage.getItem("vinylgroove.spotify.collection.v1")).not.toContain(
      "never-store-this",
    );
  });

  it("updates one stable album identity instead of making duplicate entries", () => {
    const first = rememberSpotifyCollectionAlbum(collectedAlbum);
    const next = rememberSpotifyCollectionAlbum({ ...collectedAlbum, name: "Updated title" });
    expect(next).toBe(first);
    expect(savedSpotifyCollectionRecord(first)?.title).toBe("Updated title");
    expect(
      Object.keys(JSON.parse(localStorage.getItem("vinylgroove.spotify.collection.v1")!)),
    ).toHaveLength(1);
  });

  it("leaves missing, corrupt and mismatched saved albums unavailable", () => {
    const id = `spotify.${collectedAlbum.id}`;
    expect(savedSpotifyCollectionRecord(id)).toBeNull();
    localStorage.setItem("vinylgroove.spotify.collection.v1", "broken JSON");
    expect(savedSpotifyCollectionRecord(id)).toBeNull();
    rememberSpotifyCollectionAlbum(collectedAlbum);
    const data = JSON.parse(localStorage.getItem("vinylgroove.spotify.collection.v1")!);
    data[id].id = "b".repeat(22);
    localStorage.setItem("vinylgroove.spotify.collection.v1", JSON.stringify(data));
    expect(savedSpotifyCollectionRecord(id)).toBeNull();
    expect(savedSpotifyCollectionRecord("album.unknown")).toBeNull();
  });

  it("resolves a saved Spotify album for Collection and Play without sending its ID to the managed catalog", async () => {
    const id = rememberSpotifyCollectionAlbum(collectedAlbum);
    const client = new QueryClient();
    expect((await fetchCatalogAlbum(client, id))?.title).toBe(collectedAlbum.name);
    expect(catalogQuery).not.toHaveBeenCalled();
    const existing = getRecord("dragongroove.monica");
    vi.mocked(catalogQuery).mockResolvedValue({ ok: true, value: [existing] });
    expect((await fetchCatalogAlbums([id, existing.id])).map((record) => record.id)).toEqual([
      id,
      existing.id,
    ]);
    expect(catalogQuery).toHaveBeenCalledWith({ data: { kind: "albums", ids: [existing.id] } });
    client.clear();
  });
});

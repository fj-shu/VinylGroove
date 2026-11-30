import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  linkedSpotifyAlbum,
  linkSpotifyAlbum,
  parseSpotifyAlbumId,
  searchSpotifyAlbums,
} from "@/lib/spotify-catalog";
import { api } from "@/lib/spotify";
import { stubBrowserStorage } from "./browser-storage";

vi.mock("@/lib/spotify", () => ({ api: vi.fn() }));
const id = "a".repeat(22);
beforeEach(() => {
  stubBrowserStorage();
  vi.mocked(api).mockReset();
});
afterEach(() => vi.unstubAllGlobals());

describe("Spotify catalog links", () => {
  it.each([
    id,
    `spotify:album:${id}`,
    `https://open.spotify.com/album/${id}?si=test`,
    `https://open.spotify.com/intl-ja/album/${id}`,
  ])("recognizes album reference %s", (input) => {
    expect(parseSpotifyAlbumId(input)).toBe(id);
  });
  it.each([
    `https://other.example/album/${id}`,
    `https://open.spotify.com/track/${id}`,
    "spotify:album:invalid",
    `https://open.spotify.com.evil.example/album/${id}`,
  ])("rejects non-album reference %s", (input) => {
    expect(parseSpotifyAlbumId(input)).toBeNull();
  });
  it("remembers an explicitly chosen edition without changing collection IDs", () => {
    localStorage.setItem("wax-universe-collection", "existing collection");
    linkSpotifyAlbum("dragongroove.blonde", id);
    expect(linkedSpotifyAlbum("dragongroove.blonde")).toBe(id);
    expect(linkedSpotifyAlbum("dragongroove.circles-deluxe")).toBeNull();
    expect(localStorage.getItem("wax-universe-collection")).toBe("existing collection");
    linkSpotifyAlbum("dragongroove.blonde", null);
    expect(linkedSpotifyAlbum("dragongroove.blonde")).toBeNull();
  });
  it("recovers from corrupt mappings and rejects invalid IDs", () => {
    localStorage.setItem("vinylgroove.spotify.albums.v1", "broken");
    expect(linkedSpotifyAlbum("dragongroove.blonde")).toBeNull();
    expect(() => linkSpotifyAlbum("dragongroove.blonde", "not-an-id")).toThrow("Invalid");
  });
  it("supports managed album IDs without accepting prototype properties as links", () => {
    const albumId = "album.00000000-0000-0000-0000-000000000001";
    linkSpotifyAlbum(albumId, id);
    expect(linkedSpotifyAlbum(albumId)).toBe(id);
    expect(linkedSpotifyAlbum("constructor")).toBeNull();
    expect(linkedSpotifyAlbum("__proto__")).toBeNull();
  });
  it("uses development-mode search limits and supports paginated editions", async () => {
    vi.mocked(api).mockResolvedValue({ albums: { items: [null, { id }], next: "next" } });
    const result = await searchSpotifyAlbums("Miles Davis", undefined, 10);
    const path = vi.mocked(api).mock.calls[0]![0];
    const params = new URLSearchParams(path.split("?")[1]);
    expect(params.get("limit")).toBe("10");
    expect(params.get("offset")).toBe("10");
    expect(result).toEqual({ items: [{ id }], nextOffset: 20 });
  });
});

// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  fetchDiscogsAlbum,
  fetchSpotifyMatch,
  parseDiscogsReference,
  searchDiscogs,
} from "@/lib/catalog-providers.server";

beforeEach(() => {
  vi.stubEnv("DISCOGS_TOKEN", "private-discogs-token");
  vi.stubGlobal("fetch", vi.fn());
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("Catalog provider boundaries", () => {
  it("accepts album source links without requiring a physical pressing", () => {
    expect(parseDiscogsReference("https://www.discogs.com/ja/master/123-Test-Album")).toEqual({
      type: "master",
      id: 123,
    });
    expect(parseDiscogsReference("https://discogs.com/release/456")).toEqual({
      type: "release",
      id: 456,
    });
    expect(parseDiscogsReference("master:123")).toEqual({ type: "master", id: 123 });
  });
  it.each([
    "https://www.discogs.com.evil.example/master/123",
    "http://www.discogs.com/master/123",
    "https://other.example/master/123",
    "https://www.discogs.com/artist/123",
    "master:0",
    "release:999999999999999999999",
  ])("rejects an invalid or unrelated source: %s", (input) => {
    expect(parseDiscogsReference(input)).toBeNull();
  });
  it("rejects unrelated URLs without sending server credentials", async () => {
    await expect(searchDiscogs("https://other.example/master/123")).rejects.toMatchObject({
      status: 400,
    });
    expect(fetch).not.toHaveBeenCalled();
  });
  it("imports playable song entries, preserves unknown durations and adds attribution", async () => {
    vi.mocked(fetch).mockResolvedValue(
      Response.json({
        title: "Test Album",
        artists: [{ name: "Test Artist (2)" }],
        year: 2020,
        genres: ["Jazz"],
        tracklist: [
          { type_: "heading", title: "Side A" },
          { title: "First Song", duration: "3:21", position: "A1" },
          { title: "Suite", sub_tracks: [{ title: "Part I", duration: "" }] },
        ],
      }),
    );
    const album = await fetchDiscogsAlbum({ type: "master", id: 123 });
    expect(album.tracks).toEqual([
      { title: "First Song", seconds: 201, position: "A1" },
      { title: "Part I", seconds: null, position: "" },
    ]);
    expect(album.artist).toBe("Test Artist");
    expect(album.sources).toEqual([
      {
        label: "Data provided by Discogs",
        url: "https://www.discogs.com/master/123",
      },
    ]);
    expect(fetch).toHaveBeenCalledWith(
      "https://api.discogs.com/masters/123",
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: "Discogs token=private-discogs-token" }),
      }),
    );
    expect(JSON.stringify(album)).not.toContain("private-discogs-token");
  });
  it("returns an actionable rate limit failure without exposing upstream content", async () => {
    vi.mocked(fetch).mockResolvedValue(new Response("sensitive upstream message", { status: 429 }));
    await expect(searchDiscogs("Test Album")).rejects.toMatchObject({ status: 429 });
  });
  it("verifies every Spotify track, including unplayable songs and subsequent pages", async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(
        Response.json({
          name: "Test Album",
          artists: [{ name: "Artist" }],
          tracks: {
            items: [{ name: "First", is_playable: false }],
            next: "https://untrusted.example/page",
          },
        }),
      )
      .mockResolvedValueOnce(Response.json({ items: [{ name: "Second" }], next: null }));
    const result = await fetchSpotifyMatch("a".repeat(22), "private-spotify-token");
    expect(result.tracks).toEqual([{ title: "First" }, { title: "Second" }]);
    expect(vi.mocked(fetch).mock.calls.map(([url]) => String(url))).toEqual([
      `https://api.spotify.com/v1/albums/${"a".repeat(22)}`,
      `https://api.spotify.com/v1/albums/${"a".repeat(22)}/tracks?limit=50&offset=1`,
    ]);
    expect(JSON.stringify(result)).not.toContain("private-spotify-token");
  });
  it("refuses an incomplete paginated Spotify track list", async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(
        Response.json({
          name: "Album",
          artists: [],
          tracks: { items: [{ name: "First" }], next: "next" },
        }),
      )
      .mockResolvedValueOnce(Response.json({ items: [], next: "next" }));
    await expect(fetchSpotifyMatch("a".repeat(22), "token")).rejects.toMatchObject({ status: 502 });
  });
});

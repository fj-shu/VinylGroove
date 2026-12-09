import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readSpotifySearchState, saveSpotifySearchState } from "@/lib/spotify-search-state";
import { collectedAlbum } from "./spotify-collection-fixture";
import { stubBrowserStorage } from "./browser-storage";

beforeEach(stubBrowserStorage);
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("Spotify browser navigation state", () => {
  it("preserves the search and pagination while stripping fields outside the search summary", () => {
    const state = {
      query: "Album artist",
      lastQuery: "Album artist",
      nextOffset: 10,
      searched: true,
      albums: [{ ...collectedAlbum, access_token: "never-store-this" }],
    };
    saveSpotifySearchState(state);
    const restored = readSpotifySearchState()!;
    expect(restored.query).toBe(state.query);
    expect(restored.nextOffset).toBe(10);
    expect(restored.albums[0]?.id).toBe(collectedAlbum.id);
    const raw = sessionStorage.getItem("vinylgroove.spotify.search.v1")!;
    expect(raw).not.toContain("never-store-this");
    expect(raw).not.toContain("tracks");
  });

  it("ignores missing and corrupt navigation state", () => {
    expect(readSpotifySearchState()).toBeNull();
    sessionStorage.setItem("vinylgroove.spotify.search.v1", "broken");
    expect(readSpotifySearchState()).toBeNull();
    sessionStorage.setItem(
      "vinylgroove.spotify.search.v1",
      JSON.stringify({ query: "Partial state" }),
    );
    expect(readSpotifySearchState()).toBeNull();
  });

  it("does not block searching when the tab cannot save state", () => {
    vi.spyOn(sessionStorage, "setItem").mockImplementation(() => {
      throw new Error("Storage unavailable");
    });
    expect(() =>
      saveSpotifySearchState({
        query: "Music",
        lastQuery: "",
        albums: [],
        nextOffset: null,
        searched: false,
      }),
    ).not.toThrow();
  });
});

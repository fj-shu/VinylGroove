import { describe, expect, it, vi } from "vitest";
import {
  getSpotifyAlbum,
  sideDuration,
  splitAlbumSides,
  trackAtPosition,
  type SpotifyTrack,
} from "@/lib/spotify-record";
import { api } from "@/lib/spotify";

vi.mock("@/lib/spotify", () => ({ api: vi.fn() }));

const track = (id: string, duration_ms: number): SpotifyTrack => ({
  id,
  uri: `spotify:track:${id}`,
  name: id,
  duration_ms,
});

describe("Spotify virtual record", () => {
  it("balances sides by duration while preserving album order", () => {
    const tracks = [track("1", 400), track("2", 100), track("3", 100), track("4", 100)];
    const sides = splitAlbumSides(tracks);
    expect(sides.A.map((t) => t.id)).toEqual(["1"]);
    expect(sides.B.map((t) => t.id)).toEqual(["2", "3", "4"]);
    expect([...sides.A, ...sides.B]).toEqual(tracks);
    expect(sideDuration(sides.A)).toBe(400);
  });

  it("keeps singles on side A and handles empty albums", () => {
    const single = [track("1", 100)];
    expect(splitAlbumSides(single)).toEqual({ A: single, B: [] });
    expect(splitAlbumSides([])).toEqual({ A: [], B: [] });
    expect(trackAtPosition([], 0)).toBeNull();
  });

  it("maps the needle to the correct track and exact position at boundaries", () => {
    const tracks = [track("1", 120000), track("2", 180000)];
    expect(trackAtPosition(tracks, 150000)).toMatchObject({ index: 1, position: 30000 });
    expect(trackAtPosition(tracks, 120000)).toMatchObject({ index: 1, position: 0 });
    expect(trackAtPosition(tracks, -1)).toMatchObject({ index: 0, position: 0 });
    expect(trackAtPosition(tracks, 300000)).toMatchObject({ index: 1, position: 179999 });
  });

  it("loads all album pages and omits unavailable tracks", async () => {
    vi.mocked(api).mockReset();
    vi.mocked(api).mockResolvedValueOnce({
      id: "album",
      tracks: { items: [track("1", 100)], next: "next", total: 3 },
    });
    vi.mocked(api).mockResolvedValueOnce({
      items: [{ ...track("2", 100), is_playable: false }, track("3", 200)],
      next: null,
      total: 3,
    });
    const album = await getSpotifyAlbum("album");
    expect(album.tracks.map((t) => t.id)).toEqual(["1", "3"]);
    expect(album.allTracks?.map((t) => t.id)).toEqual(["1", "2", "3"]);
    expect(album.unavailableTracks).toBe(1);
    expect(api).toHaveBeenLastCalledWith(
      "/albums/album/tracks?limit=50&offset=1",
      expect.anything(),
    );
  });
});

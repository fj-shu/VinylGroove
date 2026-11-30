import { describe, expect, it } from "vitest";
import {
  albumIdentity,
  catalogAlbumRecord,
  compareTracklists,
  normalizeMusicText,
  withoutExpiredMetadata,
  type CatalogAlbum,
} from "@/lib/catalog-model";
import { catalogSeed } from "@/lib/catalog-seed";
const songs = (...titles: string[]) => titles.map((title) => ({ title }));
describe("Album song identity", () => {
  it("ignores order, punctuation and remaster labels", () => {
    expect(
      compareTracklists(
        songs("Opening Song", "Another Song"),
        songs("Another song - 2019 Remaster", "Opening Song (Remastered)"),
      ),
    ).toMatchObject({ matches: true });
  });
  it("preserves duplicate counts and rejects missing/extra songs", () => {
    expect(compareTracklists(songs("Song", "Song"), songs("Song"))).toMatchObject({
      matches: false,
      missing: ["Song"],
    });
    expect(compareTracklists(songs("Song"), songs("Song", "Bonus"))).toMatchObject({
      matches: false,
      extra: ["Bonus"],
    });
  });
  it.each(["Live", "Remix", "Acoustic"])("does not erase %s recording differences", (version) => {
    expect(compareTracklists(songs("Song"), songs(`Song (${version})`)).matches).toBe(false);
  });
  it("groups marketing edition labels only when the actual songs match", () => {
    const meta = catalogSeed().albums[0]!.metadata;
    expect(
      albumIdentity({
        ...meta,
        title: `${meta.title} (Deluxe Edition)`,
        tracks: [...meta.tracks].reverse(),
      }),
    ).toBe(albumIdentity(meta));
    expect(
      albumIdentity({ ...meta, tracks: [...meta.tracks, { title: "Bonus", seconds: null }] }),
    ).not.toBe(albumIdentity(meta));
  });
  it("keeps Unicode titles and does not require physical release IDs", () => {
    expect(normalizeMusicText("愛 愛 愛")).toBe("愛愛愛");
    expect(catalogSeed().albums.every((a) => a.identity && a.id.startsWith("dragongroove."))).toBe(
      true,
    );
  });
  it("hides expired metadata while retaining IDs, curation and confirmed Spotify links", () => {
    const source = catalogSeed().albums[0]!;
    const album: CatalogAlbum = {
      ...source,
      fingerprint: "hash",
      trackKey: "tracks",
      source_kind: "discogs",
      source_type: "master",
      source_id: 123,
      ever_published: true,
      metadataStatus: "fresh",
      metadataExpiresAt: "2026-01-01T00:00:00Z",
      spotify: {
        album_id: "a".repeat(22),
        status: "confirmed",
        verified_at: "2025-01-01T00:00:00Z",
      },
    };
    const record = catalogAlbumRecord(album, "Jazz", "My independent curator note");
    const expired = withoutExpiredMetadata(record, Date.parse("2026-01-01T00:00:01Z"));
    expect(expired).toMatchObject({
      id: source.id,
      curatorNote: "My independent curator note",
      sides: { A: [], B: [] },
      catalog: { metadataStatus: "unavailable", spotifyAlbumId: "a".repeat(22), sources: [] },
    });
    expect(expired.artworkUrl).toBeUndefined();
    expect(JSON.stringify(expired)).not.toContain(source.metadata.title);
  });
});

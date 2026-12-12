import { DRAGON_GROOVE_ALBUMS, DRAGON_GROOVE_STORE_ID } from "./dragon-groove";
import { CATALOG_CITIES, albumIdentity, trackMultiset, type AlbumMetadata } from "./catalog-model";

export function catalogSeed() {
  const albums = DRAGON_GROOVE_ALBUMS.map((album) => {
    const metadata: AlbumMetadata = {
      title: album.title,
      artist: album.artist,
      year: album.year,
      genre: album.genre,
      label: album.label,
      artworkUrl: album.artworkUrl,
      tracks: album.tracks,
      sources: album.sources,
      note: `${album.editionNote} Static catalog snapshot: ${album.catalogCheckedOn ?? "2026-11-04"}.`,
    };
    return {
      id: `dragongroove.${album.key}`,
      identity: albumIdentity(metadata),
      trackKey: JSON.stringify(trackMultiset(metadata.tracks)),
      metadata,
    };
  });
  return {
    cities: CATALOG_CITIES,
    albums,
    shop: {
      id: DRAGON_GROOVE_STORE_ID,
      name: "DragonGroove",
      cityId: "japan:tokyo",
      description:
        "Handpicked jazz, soul, hip-hop and city pop. Come in and find your next favorite record.",
      genres: [...new Set(DRAGON_GROOVE_ALBUMS.map((a) => a.genre))],
      entries: DRAGON_GROOVE_ALBUMS.map((a) => ({
        albumId: `dragongroove.${a.key}`,
        genre: a.genre,
        note: "",
      })),
    },
  };
}

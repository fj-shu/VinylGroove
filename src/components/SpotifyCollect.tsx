import { rememberSpotifyCollectionAlbum } from "@/lib/spotify-collection";
import type { SpotifyAlbum } from "@/lib/spotify-record";
import { RecordCollect } from "./RecordCollect";

export function SpotifyCollect({
  album,
  recordId,
}: {
  album: SpotifyAlbum;
  recordId?: string | undefined;
}) {
  return (
    <RecordCollect
      recordId={recordId ?? `spotify.${album.id}`}
      title={album.name}
      beforeSave={recordId ? undefined : () => rememberSpotifyCollectionAlbum(album)}
    />
  );
}

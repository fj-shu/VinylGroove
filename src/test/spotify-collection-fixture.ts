import type { SpotifyAlbum } from "@/lib/spotify-record";

export const collectedAlbum: SpotifyAlbum = {
  id: "a".repeat(22),
  uri: `spotify:album:${"a".repeat(22)}`,
  name: "Collected album",
  artists: [{ name: "Album artist" }],
  images: [{ url: "https://i.scdn.co/image/test-cover" }],
  release_date: "2026-01-01",
  label: "Album label",
  tracks: [{ id: "song", uri: "spotify:track:song", name: "First song", duration_ms: 123000 }],
};

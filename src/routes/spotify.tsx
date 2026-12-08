import { createFileRoute } from "@tanstack/react-router";
import { SpotifyTurntable } from "@/components/SpotifyTurntable";

export const Route = createFileRoute("/spotify")({
  head: () => ({
    meta: [
      { title: "Spotify Turntable — VinylGroove" },
      {
        name: "description",
        content:
          "Play Spotify albums with a draggable tonearm, virtual vinyl sides and a flippable sleeve.",
      },
      { property: "og:title", content: "Spotify Turntable — VinylGroove" },
      { property: "og:description", content: "Test real album playback through Spotify." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SpotifyPage,
});

function SpotifyPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <SpotifyTurntable />
    </div>
  );
}

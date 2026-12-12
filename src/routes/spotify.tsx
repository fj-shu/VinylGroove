import { localizeMeta } from "@/lib/localization";
import { createFileRoute } from "@tanstack/react-router";
import { SpotifyBrowse } from "@/components/SpotifyTurntable";

export const Route = createFileRoute("/spotify")({
  head: ({ match }) => ({
    meta: localizeMeta(match.context.language, [
      { title: "Spotify — VinylGroove" },
      {
        name: "description",
        content:
          "Search Spotify albums, explore your collection recommendations, and listen on the Play page.",
      },
      { property: "og:title", content: "Spotify — VinylGroove" },
      {
        property: "og:description",
        content: "Find an album on Spotify and listen on the turntable.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ]),
  }),
  component: SpotifyPage,
});

function SpotifyPage() {
  return (
    <div className="record-page home-container spotify-page">
      <SpotifyBrowse />
    </div>
  );
}

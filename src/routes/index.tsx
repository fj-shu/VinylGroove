import { createFileRoute, Link } from "@tanstack/react-router";
import hero from "@/assets/home-turntable.jpg";
import { HomepageShelf } from "@/components/HomepageShelf";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "VinylGroove — Vinyl for the digital age" },
      {
        name: "description",
        content:
          "Collect records you love, discover new sounds in record shops around the world, and build your own music universe.",
      },
      { property: "og:title", content: "VinylGroove — Vinyl for the digital age" },
      {
        property: "og:description",
        content:
          "Collect records, dig crates in shops worldwide, and play them on a real-feeling turntable.",
      },
    ],
  }),
  component: Index,
});

function Index() {
  return (
    <div className="home-page">
      <section className="home-hero" aria-labelledby="home-title">
        <div className="home-hero-art" aria-hidden="true">
          <img
            src={hero}
            alt=""
            width={1774}
            height={887}
            fetchPriority="high"
            className="home-hero-image"
          />
        </div>
        <div className="home-container home-hero-content">
          <div className="home-hero-copy">
            <h1 id="home-title">
              <span>Your next</span> <span>record is</span> <span>waiting.</span>
            </h1>
            <p>Explore shops. Collect albums. Drop the needle.</p>
            <Link to="/explore" className="home-start-digging">
              Start digging
            </Link>
          </div>
        </div>
      </section>
      <HomepageShelf />
    </div>
  );
}

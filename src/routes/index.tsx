import { localizeMeta } from "@/lib/localization";
import { useI18n } from "@/lib/language-context";
import { createFileRoute, Link } from "@tanstack/react-router";
import hero from "@/assets/home-turntable.jpg";
import { HomepageShelf } from "@/components/HomepageShelf";

export const Route = createFileRoute("/")({
  head: ({ match }) => ({
    meta: localizeMeta(match.context.language, [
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
    ]),
  }),
  component: Index,
});

function Index() {
  const { t, language } = useI18n();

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
              <span>{t("Your next")}</span>
              {language === "en" ? " " : ""}
              <span>{t("record is")}</span>
              {language === "en" ? " " : ""}
              <span>{t("waiting.")}</span>
            </h1>
            <p>{t("Explore shops. Collect albums. Drop the needle.")}</p>
            <Link to="/explore" className="home-start-digging">
              {t("Start digging")}
            </Link>
          </div>
        </div>
      </section>
      <HomepageShelf />
    </div>
  );
}

import { createFileRoute, Link } from "@tanstack/react-router";
import hero from "@/assets/hero-shop.jpg";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Wax Universe — Vinyl for the digital age" },
      { name: "description", content: "Collect records you love, discover new sounds in record shops around the world, and build your own music universe." },
      { property: "og:title", content: "Wax Universe — Vinyl for the digital age" },
      { property: "og:description", content: "Collect records, dig crates in shops worldwide, and play them on a real-feeling turntable." },
    ],
  }),
  component: Index,
});

const CARDS = [
  { to: "/explore", n: "01", title: "Explore", body: "Pick a city on the map and walk into its record shops. Nobody knows what's in the crates." },
  { to: "/collection", n: "02", title: "Collection", body: "Your boxes of vinyl. One box at a time, one record at a time." },
  { to: "/play", n: "03", title: "Play", body: "Drop the needle yourself. Admire the sleeve. Flip to side B." },
] as const;

function Index() {
  return (
    <div>
      <section className="relative isolate overflow-hidden">
        <img src={hero} alt="A warm record shop at dusk" width={1600} height={912} className="absolute inset-0 -z-10 h-full w-full object-cover opacity-60" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-t from-background via-background/60 to-transparent" />
        <div className="mx-auto max-w-6xl px-4 pb-24 pt-32">
          <p className="font-display text-xs uppercase tracking-[0.3em] text-accent">Side A · Track 1</p>
          <h1 className="mt-4 max-w-3xl text-4xl font-bold leading-tight sm:text-6xl">
            Bringing the unique experience of vinyl to digital music.
          </h1>
          <p className="mt-6 max-w-xl text-lg text-foreground/80">
            Collect records you love, discover new sounds, and build your own music universe — one record at a time.
          </p>
          <Link to="/explore" className="mt-8 inline-flex rounded-md bg-primary px-6 py-3 font-display text-sm font-bold text-primary-foreground shadow-record transition hover:-translate-y-0.5">
            Start digging →
          </Link>
        </div>
      </section>
      <section className="mx-auto grid max-w-6xl gap-4 px-4 py-16 md:grid-cols-3">
        {CARDS.map((c) => (
          <Link key={c.to} to={c.to} className="group rounded-lg border bg-card p-6 transition hover:-translate-y-1 hover:border-primary">
            <span className="font-display text-xs text-primary">{c.n}</span>
            <h2 className="mt-2 text-2xl font-bold group-hover:text-accent">{c.title}</h2>
            <p className="mt-2 text-sm text-muted-foreground">{c.body}</p>
          </Link>
        ))}
      </section>
    </div>
  );
}

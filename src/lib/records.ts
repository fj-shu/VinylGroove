import {
  DRAGON_GROOVE_ALBUMS,
  DRAGON_GROOVE_STORE_ID,
  type CatalogSource,
  type CuratedAlbum,
} from "./dragon-groove";
import { COLLECTION_ALBUMS } from "./collection-albums";

// Keep the demo genre pool stable: existing generated records and stores depend on it.
export const GENRES = [
  "Jazz",
  "Soul & Funk",
  "Rock",
  "Electronic",
  "Hip-Hop",
  "Folk",
  "Ambient",
  "World",
  "City Pop",
  "Classical",
] as const;
export type Genre = (typeof GENRES)[number] | "Pop" | "R&B";

export type Track = { title: string; seconds: number; seed: number; durationEstimated?: boolean };
export type Record = {
  id: string;
  title: string;
  artist: string;
  year: number;
  genre: Genre;
  colors: [string, string, string];
  pattern: number;
  sides: { A: Track[]; B: Track[] };
  label: string;
  artworkUrl?: string;
  curatorNote?: string;
  catalog?: {
    sources: CatalogSource[];
    editionNote: string;
    releaseNote?: string;
    managed?: boolean;
    metadataStatus?: "fresh" | "seed" | "unavailable";
    metadataExpiresAt?: string | null;
    spotifyAlbumId?: string | null;
  };
  source?: "discogs";
  coverUrl?: string;
  country?: string;
  discogsUrl?: string;
  tracklist?: { position: string; title: string; duration: string }[];
};

export function hash(str: string) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
export function rng(seed: number) {
  let s = seed || 1;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = <T>(r: () => number, arr: readonly T[]): T => arr[Math.floor(r() * arr.length)]!;

const WORDS = [
  "Midnight",
  "Velvet",
  "Harbor",
  "Echo",
  "Amber",
  "Paper",
  "Moon",
  "Static",
  "Garden",
  "Neon",
  "Slow",
  "Golden",
  "Distant",
  "Salt",
  "Copper",
  "Wild",
  "Quiet",
  "Electric",
  "Summer",
  "Blue",
  "Tide",
  "Smoke",
  "Orbit",
  "River",
  "Glass",
  "Dust",
  "Highway",
  "Lantern",
  "Satellite",
  "Rain",
];
const NOUNS = [
  "Sessions",
  "Dreams",
  "Avenue",
  "Radio",
  "Hours",
  "Machines",
  "Letters",
  "Waves",
  "Fever",
  "Signals",
  "Motel",
  "Rooms",
  "Parade",
  "Weather",
  "Postcards",
  "Sunrise",
  "Archive",
  "Tapes",
  "Gardens",
  "Express",
];
const FIRST = [
  "Lou",
  "Mara",
  "Kenji",
  "Ines",
  "Otis",
  "Yara",
  "Teo",
  "Nadia",
  "Bruno",
  "Aiko",
  "Felix",
  "Rosa",
  "Idris",
  "Clem",
  "Sol",
  "June",
];
const LAST = [
  "Delgado",
  "Moreau",
  "Okafor",
  "Lindqvist",
  "Tanaka",
  "Reyes",
  "Novak",
  "Haddad",
  "Santos",
  "Kowal",
  "Ferreira",
  "Ito",
];
const BANDS = ["The", "Los", "Les", "Club", "Orchestra", "Collective", "Trio", "Quartet"];
const PALETTE = [
  "#6b3a2a",
  "#a0522d",
  "#cd7f32",
  "#e8c07a",
  "#2f4a3a",
  "#1e2d40",
  "#c4654a",
  "#f0e2c4",
  "#3b2a4a",
  "#8a8f4a",
  "#d9a441",
  "#14202e",
  "#b84a3a",
  "#e6d2a8",
  "#4f6b6b",
];
const LABELS = ["Grooveline", "Sienna Rec.", "Night Owl", "Polar Disc", "Lantern", "Moss Tone"];

export function getRecord(id: string, genreHint?: Genre): Record {
  const starter = COLLECTION_ALBUMS.find((entry) => id === `starter.${entry.key}.1`);
  if (starter) return curatedRecord(starter, id);
  const album = DRAGON_GROOVE_ALBUMS.find((entry) => id === `dragongroove.${entry.key}`);
  return album ? curatedRecord(album) : demoRecord(id, genreHint);
}

function curatedRecord(album: CuratedAlbum, id = `dragongroove.${album.key}`): Record {
  const tracks = album.tracks.map((track, index) => ({
    title: track.title,
    seconds: track.seconds ?? 180,
    seed: hash(`${id}:${index}:${track.title}`),
    ...(track.seconds === null ? { durationEstimated: true } : {}),
  }));
  const total = tracks.reduce((sum, track) => sum + track.seconds, 0);
  let elapsed = 0,
    split = 1,
    difference = Infinity;
  for (let i = 1; i < tracks.length; i++) {
    elapsed += tracks[i - 1]!.seconds;
    const distance = Math.abs(total / 2 - elapsed);
    if (distance < difference) {
      difference = distance;
      split = i;
    }
  }
  return {
    ...demoRecord(id, album.genre),
    title: album.title,
    artist: album.artist,
    year: album.year,
    genre: album.genre,
    label: album.label,
    artworkUrl: album.artworkUrl,
    sides: { A: tracks.slice(0, split), B: tracks.slice(split) },
    catalog: {
      sources: album.sources,
      editionNote: album.editionNote,
      ...(album.releaseNote ? { releaseNote: album.releaseNote } : {}),
    },
  };
}

function demoRecord(id: string, genreHint?: Genre): Record {
  const r = rng(hash(id));
  const genre = genreHint ?? (GENRES.find((g) => id.includes(slug(g))) as Genre) ?? pick(r, GENRES);
  const title = r() > 0.4 ? `${pick(r, WORDS)} ${pick(r, NOUNS)}` : pick(r, WORDS);
  const artist =
    r() > 0.5
      ? `${pick(r, FIRST)} ${pick(r, LAST)}`
      : r() > 0.5
        ? `${pick(r, BANDS)} ${pick(r, WORDS)} ${pick(r, NOUNS)}`
        : `${pick(r, WORDS)} ${pick(r, NOUNS)}`;
  const mkTracks = (n: number) =>
    Array.from({ length: n }, () => ({
      title: r() > 0.5 ? `${pick(r, WORDS)} ${pick(r, NOUNS)}` : pick(r, NOUNS),
      seconds: 150 + Math.floor(r() * 180),
      seed: Math.floor(r() * 1e9),
    }));
  return {
    id,
    title,
    artist,
    year: 1958 + Math.floor(r() * 66),
    genre,
    colors: [pick(r, PALETTE), pick(r, PALETTE), pick(r, PALETTE)],
    pattern: Math.floor(r() * 6),
    sides: { A: mkTracks(3 + Math.floor(r() * 3)), B: mkTracks(3 + Math.floor(r() * 3)) },
    label: pick(r, LABELS),
  };
}

export const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
export const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/* ---------------- World ---------------- */
export type City = { name: string };
export type Country = { name: string; cities: string[] };
export type Continent = { id: string; name: string; countries: Country[] };

export const WORLD: Continent[] = [
  {
    id: "north-america",
    name: "North America",
    countries: [
      {
        name: "United States",
        cities: ["New York", "Chicago", "New Orleans", "Detroit", "Los Angeles"],
      },
      { name: "Canada", cities: ["Montréal", "Toronto", "Vancouver"] },
      { name: "Mexico", cities: ["Mexico City", "Guadalajara"] },
    ],
  },
  {
    id: "south-america",
    name: "South America",
    countries: [
      { name: "Brazil", cities: ["São Paulo", "Rio de Janeiro", "Salvador"] },
      { name: "Argentina", cities: ["Buenos Aires", "Córdoba"] },
      { name: "Colombia", cities: ["Bogotá", "Medellín", "Cali"] },
    ],
  },
  {
    id: "europe",
    name: "Europe",
    countries: [
      { name: "United Kingdom", cities: ["London", "Manchester", "Bristol"] },
      { name: "France", cities: ["Paris", "Lyon", "Marseille"] },
      { name: "Germany", cities: ["Berlin", "Hamburg", "Cologne"] },
      { name: "Netherlands", cities: ["Amsterdam", "Rotterdam"] },
    ],
  },
  {
    id: "africa",
    name: "Africa",
    countries: [
      { name: "Nigeria", cities: ["Lagos", "Abuja"] },
      { name: "South Africa", cities: ["Johannesburg", "Cape Town"] },
      { name: "Ethiopia", cities: ["Addis Ababa"] },
      { name: "Mali", cities: ["Bamako"] },
    ],
  },
  {
    id: "asia",
    name: "Asia",
    countries: [
      { name: "Japan", cities: ["Tokyo", "Osaka", "Kyoto"] },
      { name: "South Korea", cities: ["Seoul", "Busan"] },
      { name: "Taiwan", cities: ["Taipei", "Tainan"] },
      { name: "India", cities: ["Mumbai", "Kolkata"] },
    ],
  },
  {
    id: "oceania",
    name: "Oceania",
    countries: [
      { name: "Australia", cities: ["Melbourne", "Sydney"] },
      { name: "New Zealand", cities: ["Auckland", "Wellington"] },
    ],
  },
];

export type Store = {
  id: string;
  name: string;
  street: string;
  city: string;
  country: string;
  vibe: string;
  genres: Genre[];
  since: number;
  recordCount?: number;
};

const SHOP_A = [
  "Spin",
  "Wax",
  "Groove",
  "Needle",
  "Crate",
  "Side B",
  "Dusty",
  "Static",
  "Echo",
  "Low Fi",
];
const SHOP_B = [
  "Records",
  "Vinyl House",
  "Music Exchange",
  "Disc Shop",
  "Sound Room",
  "Record Bar",
];
const STREETS = [
  "Market St.",
  "Old Canal Rd.",
  "Station Ln.",
  "Harbour Way",
  "Church St.",
  "Rue des Lilas",
  "Hill Ave.",
  "Back Alley 7",
];
const VIBES = [
  "Basement shop, smells like old cardboard.",
  "Tiny corner store run by a retired DJ.",
  "Two floors of crates and a listening booth.",
  "Café in front, crates in the back.",
  "Owner hums along to everything.",
  "Dollar bins out on the sidewalk.",
];

export function storesFor(country: string, city: string): Store[] {
  const r = rng(hash(country + city));
  const n = 3 + Math.floor(r() * 3);
  const stores: Store[] = Array.from({ length: n }, (_, i) => {
    const name = `${pick(r, SHOP_A)} ${pick(r, SHOP_B)}`;
    const genres = [...GENRES].sort(() => r() - 0.5).slice(0, 4 + Math.floor(r() * 4));
    return {
      id: `${slug(city)}~${i}`,
      name,
      street: `${1 + Math.floor(r() * 200)} ${pick(r, STREETS)}`,
      city,
      country,
      vibe: pick(r, VIBES),
      genres,
      since: 1965 + Math.floor(r() * 55),
    };
  });
  if (country === "Japan" && city === "Tokyo") {
    stores.unshift({
      id: DRAGON_GROOVE_STORE_ID,
      name: "DragonGroove",
      street: "Tokyo",
      city,
      country,
      vibe: "Handpicked jazz, soul, hip-hop and city pop. Come in and find your next favorite record.",
      genres: Array.from(new Set(DRAGON_GROOVE_ALBUMS.map((album) => album.genre))),
      since: 2026,
      recordCount: DRAGON_GROOVE_ALBUMS.length,
    });
  }
  return stores;
}

export function findStore(storeId: string): Store | undefined {
  for (const c of WORLD)
    for (const co of c.countries)
      for (const city of co.cities) {
        if (storeId.startsWith(slug(city) + "~"))
          return storesFor(co.name, city).find((s) => s.id === storeId);
      }
  return undefined;
}

export function storeCrate(storeId: string, genre: Genre): Record[] {
  if (storeId === DRAGON_GROOVE_STORE_ID)
    return DRAGON_GROOVE_ALBUMS.filter((album) => album.genre === genre).map((album) =>
      getRecord(`dragongroove.${album.key}`),
    );
  const r = rng(hash(storeId + genre));
  const n = 8 + Math.floor(r() * 10);
  return Array.from({ length: n }, (_, i) => getRecord(`${storeId}.${slug(genre)}.${i}`, genre));
}

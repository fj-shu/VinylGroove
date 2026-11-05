// Regenerate static maps without adding a mapping library to the application:
// npm install --prefix /tmp/vinylgroove-map-tools-js d3-geo
// node scripts/generate-exploration-maps.mjs /tmp/vinylgroove-map-tools-js/node_modules/d3-geo/dist/d3-geo.mjs
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";

if (!process.argv[2])
  throw new Error("Pass the path to d3-geo/dist/d3-geo.mjs. See the setup command above.");
const { geoAzimuthalEqualArea, geoPath, geoGraticule } = await import(
  pathToFileURL(resolve(process.argv[2])).href
);
const root = fileURLToPath(new URL("../", import.meta.url));
const output = resolve(root, "src/lib/exploration-maps");
await mkdir(output, { recursive: true });
const recordSource = await readFile(resolve(root, "src/lib/records.ts"), "utf8");
const javascript = ts.transpileModule(recordSource, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { WORLD, slug } = await import(
  `data:text/javascript;base64,${Buffer.from(javascript).toString("base64")}`
);

async function source(name, url) {
  const local = resolve(tmpdir(), name);
  let content;
  try {
    content = await readFile(local);
  } catch {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Map source download failed: HTTP ${response.status}`);
    content = Buffer.from(await response.arrayBuffer());
    await writeFile(local, content);
  }
  return {
    data: JSON.parse(content),
    url,
    sha256: createHash("sha256").update(content).digest("hex"),
  };
}

const countries = await source(
  "vinylgroove-countries.geojson",
  "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_admin_0_countries.geojson",
);
const detailedCountries = await source(
  "vinylgroove-countries-detailed.geojson",
  "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson",
);
const places = await source(
  "vinylgroove-cities.geojson",
  "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_populated_places_simple.geojson",
);
const continentBounds = {
  "north-america": [-172, 4, -45, 75],
  "south-america": [-83, -57, -33, 14],
  europe: [-24, 33, 58, 73],
  africa: [-20, -36, 55, 38],
  asia: [25, -12, 153, 70],
  oceania: [110, -49, 180, 3],
};
const countryBounds = {
  "United States": [-128, 23, -65, 51],
  Canada: [-142, 40, -50, 76],
  Mexico: [-119, 14, -85, 33],
  Brazil: [-75, -35, -33, 7],
  Argentina: [-75, -56, -52, -20],
  Colombia: [-81, -5, -65, 14],
  "United Kingdom": [-10, 49, 3, 61.5],
  France: [-6, 41, 10, 52],
  Germany: [4, 46, 16, 56],
  Netherlands: [2.6, 50.4, 7.6, 54.2],
  Nigeria: [1, 3, 15, 15],
  "South Africa": [15, -36, 34, -21],
  Ethiopia: [32, 2, 49, 16],
  Mali: [-13, 9, 6, 26],
  Japan: [128, 29, 147, 46.5],
  "South Korea": [124.5, 33, 131, 39.5],
  Taiwan: [119, 21, 123, 26],
  India: [67, 5, 98, 36],
  Australia: [111, -45, 155, -9],
  "New Zealand": [165, -48, 180, -33],
};
const aliases = { "United States": "United States of America" };
const normalize = (name) =>
  name
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
function countryFeature(name, data = countries.data) {
  const feature = data.features.find((f) => f.properties.ADMIN === (aliases[name] ?? name));
  if (!feature) throw new Error(`Missing country boundary: ${name}`);
  return feature;
}
function cityPoint(name, country) {
  const candidates = places.data.features.filter((f) =>
    [f.properties.name, f.properties.nameascii].some((n) => n && normalize(n) === normalize(name)),
  );
  const place = candidates.find(
    (f) =>
      f.properties.adm0name === country ||
      (country === "United States" && f.properties.adm0_a3 === "USA"),
  );
  if (!place) throw new Error(`Missing city coordinates: ${country}, ${name}`);
  return place.geometry.coordinates;
}

// Label offsets move the text, never the geographic marker (notably Osaka/Kyoto).
const offsets = {
  "United Kingdom": [-26, -24],
  Netherlands: [-28, -32],
  Germany: [24, 20],
  France: [-24, 22],
  "South Korea": [-26, -30],
  Japan: [26, -2],
  Taiwan: [24, 28],
  India: [-26, 0],
  Kyoto: [30, -42],
  Osaka: [-30, 30],
  Tokyo: [24, -16],
  Montréal: [28, -22],
  Toronto: [-28, 26],
  Bristol: [-28, 26],
  Manchester: [24, -22],
  Amsterdam: [24, -24],
  Rotterdam: [-24, 28],
};
const round = (n) => Math.round(n * 10) / 10;

function makeMap(bounds, entries, outline = null, contextData = countries.data) {
  const [west, south, east, north] = bounds;
  const points = [];
  for (let i = 0; i <= 24; i++) {
    const lon = west + ((east - west) * i) / 24,
      lat = south + ((north - south) * i) / 24;
    points.push([lon, south], [lon, north], [west, lat], [east, lat]);
  }
  const projection = geoAzimuthalEqualArea()
    .rotate([-(west + east) / 2, -(south + north) / 2])
    .clipAngle(90)
    .fitExtent(
      [
        [65, 45],
        [935, 550],
      ],
      { type: "MultiPoint", coordinates: points },
    )
    .clipExtent([
      [15, 15],
      [985, 585],
    ]);
  const path = geoPath(projection).digits(1);
  const occupied = [];
  const markers = entries.map((entry) => projection(entry.point).map(round));
  const locations = entries.map(({ name, feature }, index) => {
    const point = markers[index];
    const width = name.length * 9.4 + 18;
    const candidates = [offsets[name] ?? [22, -18]];
    for (const dy of [-18, 30, -52, 64, -86, 98, -120, 132]) {
      candidates.push([24, dy], [-24, dy]);
    }
    let placement;
    for (const [dx, dy] of candidates) {
      const anchor = dx < 0 ? "end" : "start";
      const x = round(
        anchor === "end"
          ? Math.max(width + 20, Math.min(960, point[0] + dx))
          : Math.max(40, Math.min(980 - width, point[0] + dx)),
      );
      const y = round(Math.max(36, Math.min(560, point[1] + dy)));
      const left = anchor === "end" ? x - width + 8 : x - 8;
      const rect = { left, right: left + width, top: y - 22, bottom: y + 9 };
      const blocksLabel = occupied.some(
        (r) =>
          r.left < rect.right + 8 &&
          r.right > rect.left - 8 &&
          r.top < rect.bottom + 8 &&
          r.bottom > rect.top - 8,
      );
      const blocksMarker = markers.some(
        ([mx, my], markerIndex) =>
          markerIndex !== index &&
          mx > rect.left - 14 &&
          mx < rect.right + 14 &&
          my > rect.top - 14 &&
          my < rect.bottom + 14,
      );
      if (!blocksLabel && !blocksMarker) {
        placement = { x, y, anchor, rect };
        break;
      }
    }
    if (!placement) throw new Error(`Could not place a readable label: ${name}`);
    const { x, y, anchor, rect } = placement;
    occupied.push(rect);
    return {
      id: name,
      point,
      label: [round(x), round(y)],
      anchor,
      ...(feature ? { d: path(feature) } : {}),
    };
  });
  const span = Math.max(east - west, north - south);
  const step = span > 80 ? 15 : span > 25 ? 10 : span > 10 ? 5 : 1;
  return {
    context: path(contextData) ?? "",
    graticule: path(geoGraticule().step([step, step])()) ?? "",
    outline: outline ? path(outline) : "",
    locations,
  };
}

let count = 0;
for (const continent of WORLD) {
  const entries = continent.countries.map((country) => {
    const feature = countryFeature(country.name);
    return {
      name: country.name,
      point: [feature.properties.LABEL_X, feature.properties.LABEL_Y],
      feature,
    };
  });
  await writeFile(
    resolve(output, `continent-${continent.id}.json`),
    JSON.stringify(makeMap(continentBounds[continent.id], entries)) + "\n",
  );
  count++;
  for (const country of continent.countries) {
    const locations = country.cities.map((city) => ({
      name: city,
      point: cityPoint(city, country.name),
    }));
    const map = makeMap(
      countryBounds[country.name],
      locations,
      countryFeature(country.name, detailedCountries.data),
      detailedCountries.data,
    );
    await writeFile(
      resolve(output, `country-${slug(country.name)}.json`),
      JSON.stringify(map) + "\n",
    );
    count++;
  }
}
await writeFile(
  resolve(output, "README.md"),
  `# Exploration map data\n\nGenerated with scripts/generate-exploration-maps.mjs. Country boundaries and city coordinates come from Natural Earth (public domain). Views use a regional azimuthal equal-area projection; labels are offset from their geographic markers to avoid overlap. Country views focus on the region containing the available cities.\n\n- Boundaries: ${countries.url}\n- Boundary SHA-256: ${countries.sha256}\n- Detailed country boundaries: ${detailedCountries.url}\n- Detailed boundary SHA-256: ${detailedCountries.sha256}\n- City coordinates: ${places.url}\n- City SHA-256: ${places.sha256}\n\nThe maps follow the countries/cities in src/lib/records.ts. Run the generator when that catalog changes. Map assets load on demand; no external map service or runtime projection library is required.\n`,
);
console.log(`Generated ${count} regional maps.`);

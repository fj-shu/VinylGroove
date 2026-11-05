import { slug } from "./records";

export type MapLocation = {
  id: string;
  point: [number, number];
  label: [number, number];
  anchor: "start" | "end";
  d?: string;
};

export type ExplorationMap = {
  context: string;
  graticule: string;
  outline: string;
  locations: MapLocation[];
};

// Preprojected local assets are loaded only when their region is visited.
const maps = import.meta.glob<ExplorationMap>("./exploration-maps/*.json", { import: "default" });

export async function getExplorationMap(
  continent: string,
  country?: string,
): Promise<ExplorationMap> {
  const key = country ? `country-${slug(country)}` : `continent-${continent}`;
  const load = maps[`./exploration-maps/${key}.json`];
  if (!load) throw new Error("This map is unavailable. Choose another destination.");
  return load();
}

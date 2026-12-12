import { useEffect, useState } from "react";

export type Box = { id: string; name: string; recordIds: string[] };
// Keep the legacy storage key so the VinylGroove rename preserves existing collections.
const KEY = "wax-universe-collection";
const LEGACY_KEY = "wax.collection";
const DEFAULT: Box[] = [
  {
    id: "first",
    name: "First Crate",
    recordIds: ["starter.jasmine.1", "dragongroove.monica", "starter.love-all-serve-all.1"],
  },
];

const STARTER_REPLACEMENTS: Record<string, string> = {
  "starter.jazz.1": "starter.jasmine.1",
  "starter.soul-funk.2": "dragongroove.monica",
  "starter.city-pop.3": "starter.love-all-serve-all.1",
};

export function migrateStarterCollection(saved: Box[]): Box[] {
  return saved.map((box) =>
    box.id === "first"
      ? {
          ...box,
          recordIds: [
            ...new Set(
              box.recordIds
                .filter((id) => id !== "dragongroove.feng-ji-xu-chui")
                .map((id) => STARTER_REPLACEMENTS[id] ?? id),
            ),
          ],
        }
      : { ...box, recordIds: box.recordIds.filter((id) => id !== "dragongroove.feng-ji-xu-chui") },
  );
}

let boxes: Box[] = DEFAULT;
let loaded = false;
const listeners = new Set<() => void>();

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    let raw = localStorage.getItem(KEY);
    if (!raw) {
      const legacy = localStorage.getItem(LEGACY_KEY);
      if (legacy) {
        localStorage.setItem(KEY, legacy);
        raw = legacy;
      }
    }
    if (raw) {
      boxes = migrateStarterCollection(JSON.parse(raw));
      if (JSON.stringify(boxes) !== raw) localStorage.setItem(KEY, JSON.stringify(boxes));
    }
  } catch {
    // Keep the in-memory collection if storage is unavailable or invalid.
  }
}
function save(next: Box[]) {
  boxes = next;
  localStorage.setItem(KEY, JSON.stringify(next));
  listeners.forEach((l) => l());
}

export function useCollection() {
  const [state, setState] = useState<Box[] | null>(null);
  useEffect(() => {
    load();
    setState(boxes);
    const l = () => setState(boxes);
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);
  return { boxes: state ?? [], ready: state !== null };
}

export const collection = {
  addBox(name: string) {
    load();
    const box = {
      id: Math.random().toString(36).slice(2, 9),
      name: name || "New Box",
      recordIds: [],
    };
    save([...boxes, box]);
    return box.id;
  },
  removeBox(id: string) {
    load();
    save(boxes.filter((b) => b.id !== id));
  },
  renameBox(id: string, name: string) {
    load();
    save(boxes.map((b) => (b.id === id ? { ...b, name } : b)));
  },
  addRecord(boxId: string, recordId: string) {
    load();
    save(
      boxes.map((b) =>
        b.id === boxId && !b.recordIds.includes(recordId)
          ? { ...b, recordIds: [...b.recordIds, recordId] }
          : b,
      ),
    );
  },
  removeRecord(boxId: string, recordId: string) {
    load();
    save(
      boxes.map((b) =>
        b.id === boxId ? { ...b, recordIds: b.recordIds.filter((r) => r !== recordId) } : b,
      ),
    );
  },
};

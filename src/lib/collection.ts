import { useEffect, useState } from "react";

export type Box = { id: string; name: string; recordIds: string[] };
// Keep the legacy storage key so the VinylGroove rename preserves existing collections.
const KEY = "wax-universe-collection";
const LEGACY_KEY = "wax.collection";
const DEFAULT: Box[] = [
  { id: "first", name: "First Crate", recordIds: ["starter.jazz.1", "starter.soul-funk.2", "starter.city-pop.3"] },
];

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
    if (raw) boxes = JSON.parse(raw);
  } catch {}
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
    const box = { id: Math.random().toString(36).slice(2, 9), name: name || "New Box", recordIds: [] };
    save([...boxes, box]);
    return box.id;
  },
  removeBox(id: string) { load(); save(boxes.filter((b) => b.id !== id)); },
  renameBox(id: string, name: string) { load(); save(boxes.map((b) => (b.id === id ? { ...b, name } : b))); },
  addRecord(boxId: string, recordId: string) {
    load();
    save(boxes.map((b) => (b.id === boxId && !b.recordIds.includes(recordId) ? { ...b, recordIds: [...b.recordIds, recordId] } : b)));
  },
  removeRecord(boxId: string, recordId: string) {
    load();
    save(boxes.map((b) => (b.id === boxId ? { ...b, recordIds: b.recordIds.filter((r) => r !== recordId) } : b)));
  },
};

import { vi } from "vitest";

// Node's experimental localStorage must not leak into browser-environment tests.
export function stubBrowserStorage() {
  const memory = (): Storage => {
    const entries = new Map<string, string>();
    return {
      get length() {
        return entries.size;
      },
      getItem: (key) => entries.get(key) ?? null,
      setItem: (key, value) => {
        entries.set(key, String(value));
      },
      removeItem: (key) => {
        entries.delete(key);
      },
      clear: () => entries.clear(),
      key: (index) => [...entries.keys()][index] ?? null,
    };
  };
  vi.stubGlobal("localStorage", memory());
  vi.stubGlobal("sessionStorage", memory());
}

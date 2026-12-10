import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HomepageShelf } from "@/components/HomepageShelf";
import { RecordShelf } from "@/components/RecordShelf";
import { fetchCatalogShop } from "@/lib/catalog-client";
import type { PublicShop } from "@/lib/catalog-model";
import { DRAGON_GROOVE_ALBUMS, DRAGON_GROOVE_STORE_ID } from "@/lib/dragon-groove";
import { sampleShelfRecords } from "@/lib/homepage-shelf";
import { findStore, getRecord, rng, type Record as VinylRecord } from "@/lib/records";

vi.mock("@/lib/catalog-client", () => ({ fetchCatalogShop: vi.fn() }));
vi.mock("@/components/RecordDialog", () => ({
  RecordDialog: ({ record, onClose }: { record: VinylRecord; onClose: () => void }) => (
    <div role="dialog" aria-label={record.title}>
      <button onClick={onClose}>Close details</button>
    </div>
  ),
}));

const records = DRAGON_GROOVE_ALBUMS.map((album) => getRecord(`dragongroove.${album.key}`));
const shop: PublicShop = {
  store: findStore(DRAGON_GROOVE_STORE_ID)!,
  records,
  entries: records.map((record) => ({ albumId: record.id, genre: record.genre, note: "" })),
  archived: false,
};
const clients: QueryClient[] = [];
let measure = () => {};
let nextFrame = 0;
const frames = new Map<number, FrameRequestCallback>();

beforeEach(() => {
  vi.mocked(fetchCatalogShop).mockReset().mockResolvedValue(shop);
  vi.spyOn(document, "hidden", "get").mockReturnValue(false);
  frames.clear();
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    frames.set(++nextFrame, callback);
    return nextFrame;
  });
  vi.stubGlobal("cancelAnimationFrame", (frame: number) => frames.delete(frame));
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(callback: () => void) {
        measure = callback;
      }
      observe() {}
      disconnect() {}
    },
  );
});
afterEach(() => {
  cleanup();
  clients.splice(0).forEach((client) => client.clear());
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function renderShelf() {
  const client = new QueryClient({ defaultOptions: { queries: { retryDelay: 0, gcTime: 0 } } });
  clients.push(client);
  const view = render(
    <QueryClientProvider client={client}>
      <HomepageShelf />
    </QueryClientProvider>,
  );
  return { ...view, client };
}
const covers = () => screen.getAllByRole("button", { name: /^View / });
function advanceFrame(time: number) {
  act(() => {
    const callbacks = [...frames.values()];
    frames.clear();
    callbacks.forEach((callback) => callback(time));
  });
}
function enableScrolling(container: HTMLElement) {
  const viewport = container.querySelector<HTMLDivElement>(".home-shelf-viewport")!;
  const group = container.querySelector<HTMLDivElement>(".home-shelf-group")!;
  Object.defineProperty(viewport, "clientWidth", { configurable: true, value: 500 });
  vi.spyOn(group, "getBoundingClientRect").mockReturnValue({ width: 1428 } as DOMRect);
  act(() => measure());
  return viewport;
}

describe("Dragon Groove homepage selection", () => {
  it("draws ten unique real catalog records without mutating the source", () => {
    const original = [...records];
    const selected = sampleShelfRecords([...records, records[0]!], 10, rng(42));
    expect(selected).toHaveLength(10);
    expect(new Set(selected.map((record) => record.id)).size).toBe(10);
    expect(selected.every((record) => records.includes(record))).toBe(true);
    expect(records).toEqual(original);
    expect(sampleShelfRecords([], 10)).toEqual([]);
    expect(sampleShelfRecords(records, 10, rng(43))).not.toEqual(selected);
  });

  it("loads only the public Dragon Groove shop and shows ten cover-only shortcuts", async () => {
    renderShelf();
    const selected = await screen.findAllByRole("button", { name: /^View / });
    expect(fetchCatalogShop).toHaveBeenCalledExactlyOnceWith(DRAGON_GROOVE_STORE_ID);
    expect(selected).toHaveLength(10);
    expect(new Set(selected.map((button) => button.getAttribute("aria-label"))).size).toBe(10);
    selected.forEach((button) => {
      expect(button.textContent).toBe("");
      expect(
        records.some(
          (record) =>
            button.getAttribute("aria-label") === `View ${record.title} by ${record.artist}`,
        ),
      ).toBe(true);
    });
  });

  it("deduplicates a small catalog and does not invent extra albums", async () => {
    vi.mocked(fetchCatalogShop).mockResolvedValue({
      ...shop,
      records: [records[0]!, records[1]!, records[0]!],
    });
    renderShelf();
    expect(await screen.findAllByRole("button", { name: /^View / })).toHaveLength(2);
  });

  it.each([null, { ...shop, archived: true }, { ...shop, records: [] }])(
    "shows an empty shelf for an unavailable, archived or empty shop",
    async (value) => {
      vi.mocked(fetchCatalogShop).mockResolvedValue(value);
      renderShelf();
      expect(await screen.findByText("No records on the shelf yet.")).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /^View / })).not.toBeInTheDocument();
    },
  );

  it("keeps the sample through metadata updates and opening/closing details", async () => {
    const random = vi.spyOn(Math, "random").mockReturnValue(0);
    const { client } = renderShelf();
    await screen.findAllByRole("button", { name: /^View / });
    const labels = covers().map((button) => button.getAttribute("aria-label"));
    const draws = random.mock.calls.length;
    act(() =>
      client.setQueryData(["catalog", "shop", DRAGON_GROOVE_STORE_ID], {
        ...shop,
        records: records.map((record) => ({ ...record, year: 2026 })),
      }),
    );
    fireEvent.click(covers()[0]!);
    expect(screen.getByRole("dialog")).toHaveAttribute(
      "aria-label",
      labels[0]!.replace(/^View (.*) by .*$/, "$1"),
    );
    fireEvent.click(screen.getByRole("button", { name: "Close details" }));
    expect(covers().map((button) => button.getAttribute("aria-label"))).toEqual(labels);
    expect(random).toHaveBeenCalledTimes(draws);
  });

  it("draws a new batch on a new visit", async () => {
    const random = vi.spyOn(Math, "random").mockReturnValue(0);
    const first = renderShelf();
    await screen.findAllByRole("button", { name: /^View / });
    const before = covers().map((button) => button.getAttribute("aria-label"));
    first.unmount();
    random.mockReturnValue(0.999);
    renderShelf();
    await screen.findAllByRole("button", { name: /^View / });
    expect(covers().map((button) => button.getAttribute("aria-label"))).not.toEqual(before);
  });

  it("keeps failures local to the shelf and can retry the public request", async () => {
    vi.mocked(fetchCatalogShop)
      .mockRejectedValueOnce(new Error("Unavailable"))
      .mockRejectedValueOnce(new Error("Unavailable"))
      .mockResolvedValue(shop);
    renderShelf();
    expect(screen.getByRole("status")).toHaveTextContent("Loading records");
    await screen.findByText("The shelf couldn’t load.");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(covers()).toHaveLength(10));
    expect(fetchCatalogShop).toHaveBeenCalledTimes(3);
  });
});

describe("Continuous album scrolling", () => {
  it("accumulates fractional movement on browsers with integer scroll offsets", () => {
    const { container } = render(
      <RecordShelf records={records.slice(0, 10)} onSelect={() => {}} />,
    );
    const viewport = enableScrolling(container);
    let position = viewport.scrollLeft;
    Object.defineProperty(viewport, "scrollLeft", {
      configurable: true,
      get: () => position,
      set: (value: number) => {
        position = Math.round(value);
      },
    });
    const initial = viewport.scrollLeft;
    for (let index = 0; index <= 10; index++) advanceFrame(index * 16);
    expect(viewport.scrollLeft).toBeGreaterThan(initial + 2);
    expect(covers()).toHaveLength(10); // Visual repeats do not duplicate keyboard/screen-reader entries.
  });

  it("pauses for a user control, pointer hover, keyboard focus and open details", () => {
    const batch = records.slice(0, 10);
    const view = render(<RecordShelf records={batch} onSelect={() => {}} />);
    const viewport = enableScrolling(view.container);
    expect(frames.size).toBe(1);
    fireEvent.click(screen.getByRole("button", { name: "Pause album scrolling" }));
    expect(frames.size).toBe(0);
    fireEvent.click(screen.getByRole("button", { name: "Resume album scrolling" }));
    expect(frames.size).toBe(1);
    const pointer = (type: string) => {
      const event = new Event(type, { bubbles: true });
      Object.defineProperty(event, "pointerType", { value: "mouse" });
      fireEvent(viewport, event);
    };
    pointer("pointerover");
    expect(frames.size).toBe(0);
    pointer("pointerout");
    expect(frames.size).toBe(1);
    act(() => covers()[0]!.focus());
    expect(frames.size).toBe(0);
    act(() => covers()[0]!.blur());
    expect(frames.size).toBe(1);
    view.rerender(<RecordShelf records={batch} onSelect={() => {}} dialogOpen />);
    expect(frames.size).toBe(0);
    view.unmount();
    expect(frames.size).toBe(0);
  });

  it("wraps from the end to the matching position without restarting the batch", () => {
    const { container } = render(
      <RecordShelf records={records.slice(0, 10)} onSelect={() => {}} />,
    );
    const viewport = enableScrolling(container);
    fireEvent.click(screen.getByRole("button", { name: "Pause album scrolling" }));
    viewport.scrollLeft = 2855;
    fireEvent.click(screen.getByRole("button", { name: "Resume album scrolling" }));
    advanceFrame(0);
    advanceFrame(100);
    expect(viewport.scrollLeft).toBeGreaterThanOrEqual(1428);
    expect(viewport.scrollLeft).toBeLessThan(1432);
  });

  it("uses a single manually scrollable list when reduced motion is requested", () => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    vi.spyOn(window, "matchMedia").mockReturnValue({ ...media, matches: true });
    const { container } = render(
      <RecordShelf records={records.slice(0, 10)} onSelect={() => {}} />,
    );
    enableScrolling(container);
    expect(frames.size).toBe(0);
    expect(screen.queryByRole("button", { name: /album scrolling/ })).not.toBeInTheDocument();
    expect(container.querySelectorAll(".home-shelf-cover")).toHaveLength(10);
  });
});

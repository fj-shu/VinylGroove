import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SpotifyRecommendations } from "@/components/SpotifyRecommendations";
import { useCollection } from "@/lib/collection";
import { useCatalogRecords } from "@/lib/catalog-client";
import { getRecord } from "@/lib/records";
import { stubBrowserStorage } from "./browser-storage";

vi.mock("@/lib/collection", () => ({ useCollection: vi.fn() }));
vi.mock("@/lib/catalog-client", () => ({ useCatalogRecords: vi.fn() }));
const albums = Array.from({ length: 8 }, (_, index) => ({
  ...getRecord("dragongroove.blonde"),
  id: `record.${index}`,
  title: `Album ${index}`,
  artist: `Artist ${index}`,
}));
const collection = (ids: string[]) => {
  vi.mocked(useCollection).mockReturnValue({
    boxes: [{ id: "box", name: "My collection", recordIds: ids }],
    ready: true,
  });
};
const catalog = (records = albums) => {
  vi.mocked(useCatalogRecords).mockReturnValue({
    records: new Map(records.map((record) => [record.id, record])),
  } as ReturnType<typeof useCatalogRecords>);
};
beforeEach(() => {
  stubBrowserStorage();
  vi.clearAllMocks();
  collection(albums.map((record) => record.id));
  catalog();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("Collection-based Spotify recommendations", () => {
  it("shows at most five cover-only search shortcuts from the collection", () => {
    const search = vi.fn();
    render(<SpotifyRecommendations onSearch={search} />);
    const region = screen.getByRole("region", { name: "Recommended" });
    const covers = within(region).getAllByRole("button");
    expect(covers).toHaveLength(5);
    expect(region.textContent).toBe("Recommended");
    const cover = covers[0]!;
    expect(within(cover).getByRole("img")).toHaveAttribute("src", albums[0]!.artworkUrl);
    const label = cover.getAttribute("aria-label")!;
    const chosen = albums.find((record) => label === `Search ${record.title} by ${record.artist}`)!;
    fireEvent.click(cover);
    expect(search).toHaveBeenCalledWith(`${chosen.artist} ${chosen.title}`);
  });

  it("deduplicates across boxes and displays all albums when there are fewer than five", () => {
    vi.mocked(useCollection).mockReturnValue({
      boxes: [
        { id: "first", name: "First", recordIds: [albums[0]!.id, albums[1]!.id] },
        { id: "second", name: "Second", recordIds: [albums[0]!.id] },
      ],
      ready: true,
    });
    render(<SpotifyRecommendations onSearch={() => {}} />);
    expect(screen.getAllByRole("button")).toHaveLength(2);
  });

  it("also deduplicates records with the same confirmed Spotify album identity", () => {
    collection([albums[0]!.id, albums[1]!.id]);
    const editions = albums.slice(0, 2).map((record) => ({
      ...record,
      catalog: { ...record.catalog!, spotifyAlbumId: "a".repeat(22) },
    }));
    catalog(editions);
    render(<SpotifyRecommendations onSearch={() => {}} />);
    expect(screen.getAllByRole("button")).toHaveLength(1);
  });

  it("keeps the sampled covers stable through parent and metadata rerenders", () => {
    const random = vi.spyOn(Math, "random").mockReturnValue(0);
    const view = render(<SpotifyRecommendations onSearch={() => {}} />);
    const before = screen.getAllByRole("button").map((button) => button.getAttribute("aria-label"));
    const calls = random.mock.calls.length;
    catalog(albums.map((record) => ({ ...record })));
    view.rerender(<SpotifyRecommendations onSearch={() => {}} />);
    expect(
      screen.getAllByRole("button").map((button) => button.getAttribute("aria-label")),
    ).toEqual(before);
    expect(random).toHaveBeenCalledTimes(calls);
  });

  it("draws a fresh sample on a new visit", () => {
    const random = vi.spyOn(Math, "random").mockReturnValue(0);
    const view = render(<SpotifyRecommendations onSearch={() => {}} />);
    const before = screen.getAllByRole("button").map((button) => button.getAttribute("aria-label"));
    view.unmount();
    random.mockReturnValue(0.999);
    render(<SpotifyRecommendations onSearch={() => {}} />);
    expect(
      screen.getAllByRole("button").map((button) => button.getAttribute("aria-label")),
    ).not.toEqual(before);
  });

  it("hides empty collections and unavailable records without inventing replacements", () => {
    collection([]);
    const view = render(<SpotifyRecommendations onSearch={() => {}} />);
    expect(screen.queryByRole("region", { name: "Recommended" })).not.toBeInTheDocument();
    collection([albums[0]!.id, "album.unknown"]);
    catalog([
      { ...albums[0]!, catalog: { ...albums[0]!.catalog!, metadataStatus: "unavailable" } },
    ]);
    view.rerender(<SpotifyRecommendations onSearch={() => {}} />);
    expect(screen.queryByRole("region", { name: "Recommended" })).not.toBeInTheDocument();
  });
});

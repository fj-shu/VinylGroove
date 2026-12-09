import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { SpotifyCollect } from "@/components/SpotifyCollect";
import { collection, useCollection } from "@/lib/collection";
import { savedSpotifyCollectionRecord } from "@/lib/spotify-collection";
import { collectedAlbum } from "./spotify-collection-fixture";
import { stubBrowserStorage } from "./browser-storage";

vi.mock("@/lib/collection", () => ({
  useCollection: vi.fn(),
  collection: { addRecord: vi.fn(), addBox: vi.fn(() => "new-box") },
}));
beforeEach(() => {
  vi.clearAllMocks();
  stubBrowserStorage();
  vi.mocked(useCollection).mockReturnValue({
    boxes: [{ id: "box", name: "Favourites", recordIds: [] }],
    ready: true,
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("Collect from the Spotify player", () => {
  it("saves the current album to the chosen box and prevents adding it twice", () => {
    const view = render(<SpotifyCollect album={collectedAlbum} />);
    fireEvent.click(screen.getByRole("button", { name: "Add to collection" }));
    fireEvent.click(screen.getByRole("button", { name: "Favourites" }));
    const id = `spotify.${collectedAlbum.id}`;
    expect(collection.addRecord).toHaveBeenCalledWith("box", id);
    expect(savedSpotifyCollectionRecord(id)?.title).toBe(collectedAlbum.name);
    expect(screen.getByRole("status")).toHaveTextContent("Added to collection");
    vi.mocked(useCollection).mockReturnValue({
      boxes: [{ id: "box", name: "Favourites", recordIds: [id] }],
      ready: true,
    });
    view.rerender(<SpotifyCollect album={collectedAlbum} />);
    expect(screen.getByRole("button", { name: /Favourites/ })).toBeDisabled();
  });

  it("creates a box and saves the playing album into it", () => {
    render(<SpotifyCollect album={collectedAlbum} />);
    fireEvent.click(screen.getByRole("button", { name: "Add to collection" }));
    expect(screen.getByRole("button", { name: "Create" })).toBeDisabled();
    fireEvent.change(screen.getByRole("textbox", { name: "New collection box name" }), {
      target: { value: "  Evening  " },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create" }));
    expect(collection.addBox).toHaveBeenCalledWith("Evening");
    expect(collection.addRecord).toHaveBeenCalledWith("new-box", `spotify.${collectedAlbum.id}`);
  });

  it("retains the existing catalog record ID when collecting from its Play page", () => {
    render(<SpotifyCollect album={collectedAlbum} recordId="dragongroove.blonde" />);
    fireEvent.click(screen.getByRole("button", { name: "Add to collection" }));
    fireEvent.click(screen.getByRole("button", { name: "Favourites" }));
    expect(collection.addRecord).toHaveBeenCalledWith("box", "dragongroove.blonde");
    expect(localStorage.getItem("vinylgroove.spotify.collection.v1")).toBeNull();
  });

  it("reports storage failure before modifying a box or claiming success", () => {
    vi.spyOn(localStorage, "setItem").mockImplementation(() => {
      throw new Error("Quota exceeded");
    });
    render(<SpotifyCollect album={collectedAlbum} />);
    fireEvent.click(screen.getByRole("button", { name: "Add to collection" }));
    fireEvent.click(screen.getByRole("button", { name: "Favourites" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Could not save this album");
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(collection.addRecord).not.toHaveBeenCalled();
  });
});

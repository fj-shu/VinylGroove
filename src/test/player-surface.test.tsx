import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PlayerSurface } from "@/components/PlayerSurface";
import { albumColorFromPalette, playerTheme } from "@/lib/album-color";

const images: { onload: (() => void) | null; onerror: (() => void) | null }[] = [];

beforeEach(() => {
  images.length = 0;
  vi.stubGlobal(
    "Image",
    class {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor() {
        images.push(this);
      }
    },
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Player cover color loading", () => {
  it("ignores an older cover finishing after the selected album changes", async () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      drawImage: vi.fn(),
      getImageData: () => ({ data: new Uint8ClampedArray([0, 180, 0, 255]) }),
    } as unknown as CanvasRenderingContext2D);
    const view = render(
      <PlayerSurface artworkUrl="/slow-color-test.jpg" colors={["#c03030"]}>
        Player
      </PlayerSurface>,
    );
    view.rerender(
      <PlayerSurface artworkUrl="/new-color-test.jpg" colors={["#3040c0"]}>
        Player
      </PlayerSurface>,
    );
    const style = () => screen.getByText("Player").style.getPropertyValue("--player-base");
    const fallback = playerTheme(albumColorFromPalette(["#3040c0"]))["--player-base"];
    await act(async () => {
      images[0]!.onload!();
    });
    expect(style()).toBe(fallback);
    await act(async () => {
      images[1]!.onload!();
    });
    expect(style()).toContain("120 45%");
  });

  it("retains the album palette and player when canvas access is denied", async () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      drawImage: vi.fn(),
      getImageData: () => {
        throw new DOMException("Cross-origin canvas", "SecurityError");
      },
    } as unknown as CanvasRenderingContext2D);
    render(
      <PlayerSurface artworkUrl="/cors-color-test.jpg" colors={["#3040c0"]}>
        Player
      </PlayerSurface>,
    );
    await act(async () => {
      images[0]!.onload!();
    });
    expect(screen.getByText("Player").style.getPropertyValue("--player-base")).toBe(
      playerTheme(albumColorFromPalette(["#3040c0"]))["--player-base"],
    );
  });
});

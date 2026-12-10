import { describe, expect, it } from "vitest";
import { albumColorFromPalette, albumColorFromPixels, playerTheme } from "@/lib/album-color";

const pixels = (...colors: number[][]) => colors.flat();

describe("Album-driven turntable colors", () => {
  it("finds the cover color despite a large white border and black details", () => {
    const result = albumColorFromPixels(
      pixels(
        ...Array(70).fill([255, 255, 255, 255]),
        ...Array(20).fill([30, 120, 180, 255]),
        ...Array(10).fill([0, 0, 0, 255]),
      ),
    );
    expect(result!.hue).toBeCloseTo(204);
    expect(result!.saturation).toBeGreaterThan(0.5);
  });

  it("uses substantial color areas instead of a single vivid pixel", () => {
    const result = albumColorFromPixels(
      pixels(...Array(99).fill([60, 90, 130, 255]), [255, 0, 0, 255]),
    );
    expect(result!.hue).toBeGreaterThan(200);
    expect(result!.hue).toBeLessThan(230);
  });

  it("keeps monochrome covers neutral, including isolated colored marks", () => {
    const result = albumColorFromPixels(
      pixels(...Array(99).fill([100, 100, 100, 255]), [255, 0, 0, 255]),
    );
    expect(result!.saturation).toBe(0);
  });

  it("ignores transparent pixels and distinguishes unreadable from monochrome art", () => {
    expect(albumColorFromPixels(pixels([255, 0, 0, 0], [0, 0, 0, 0]))).toBeNull();
    expect(albumColorFromPixels([])).toBeNull();
    expect(albumColorFromPixels(pixels([240, 240, 240, 255]))!.saturation).toBe(0);
  });

  it("falls back to valid saved album colors rather than invalid swatches", () => {
    expect(albumColorFromPalette(["bad", "#000000", "#2c78a4"]).hue).toBeGreaterThan(200);
    expect(albumColorFromPalette(["#777777"]).saturation).toBe(0);
    expect(Number.isFinite(albumColorFromPalette().hue)).toBe(true);
  });

  it("softens vivid artwork while keeping playback labels readable for every hue", () => {
    // The light cream text must retain at least WCAG AA contrast against the action fill.
    const luminance = (rgb: number[]) =>
      rgb
        .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
        .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i]!, 0);
    const ink = luminance([255, 240, 206].map((v) => v / 255));
    for (let hue = 0; hue < 360; hue += 5) {
      const theme = playerTheme({ hue, saturation: 1 });
      expect(theme["--player-action"]).toContain("45% 28%");
      const c = (1 - Math.abs(2 * 0.28 - 1)) * 0.45;
      const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
      const channels =
        hue < 60
          ? [c, x, 0]
          : hue < 120
            ? [x, c, 0]
            : hue < 180
              ? [0, c, x]
              : hue < 240
                ? [0, x, c]
                : hue < 300
                  ? [x, 0, c]
                  : [c, 0, x];
      const fill = luminance(channels.map((v) => v + 0.28 - c / 2));
      expect((ink + 0.05) / (fill + 0.05)).toBeGreaterThanOrEqual(4.5);
    }
  });
});

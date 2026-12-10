export type AlbumColor = { hue: number; saturation: number };

const NEUTRAL: AlbumColor = { hue: 30, saturation: 0 };

function fromRGB(red: number, green: number, blue: number) {
  const r = red / 255,
    g = green / 255,
    b = blue / 255;
  const high = Math.max(r, g, b),
    low = Math.min(r, g, b),
    delta = high - low;
  const lightness = (high + low) / 2;
  if (!delta) return { ...NEUTRAL, lightness };
  const hue =
    high === r ? ((g - b) / delta) % 6 : high === g ? (b - r) / delta + 2 : (r - g) / delta + 4;
  return {
    hue: (hue * 60 + 360) % 360,
    saturation: delta / (1 - Math.abs(2 * lightness - 1)),
    lightness,
  };
}

// Favor substantial colored areas over white borders, black grooves and isolated vivid pixels.
export function albumColorFromPixels(pixels: ArrayLike<number>): AlbumColor | null {
  const buckets = new Map<
    number,
    { weight: number; count: number; x: number; y: number; saturation: number }
  >();
  let opaque = 0;
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    if (pixels[i + 3]! < 180) continue;
    opaque++;
    const { hue, saturation, lightness } = fromRGB(pixels[i]!, pixels[i + 1]!, pixels[i + 2]!);
    if (lightness < 0.12 || lightness > 0.88 || saturation < 0.16) continue;
    const key = Math.floor(hue / 20);
    const bucket = buckets.get(key) ?? { weight: 0, count: 0, x: 0, y: 0, saturation: 0 };
    const weight = 0.4 + Math.min(saturation, 0.7);
    bucket.weight += weight;
    bucket.count++;
    bucket.x += Math.cos((hue * Math.PI) / 180) * weight;
    bucket.y += Math.sin((hue * Math.PI) / 180) * weight;
    bucket.saturation += saturation * weight;
    buckets.set(key, bucket);
  }
  if (!opaque) return null;
  const best = [...buckets.values()].sort((a, b) => b.weight - a.weight)[0];
  if (!best || best.count < opaque * 0.025) return NEUTRAL;
  return {
    hue: ((Math.atan2(best.y, best.x) * 180) / Math.PI + 360) % 360,
    saturation: best.saturation / best.weight,
  };
}

export function albumColorFromPalette(colors?: readonly string[]): AlbumColor {
  for (const color of colors ?? []) {
    if (!/^#[\da-f]{6}$/i.test(color)) continue;
    const value = fromRGB(
      parseInt(color.slice(1, 3), 16),
      parseInt(color.slice(3, 5), 16),
      parseInt(color.slice(5, 7), 16),
    );
    if (value.lightness > 0.1 && value.lightness < 0.9) return value;
  }
  return { hue: 30, saturation: 0.35 };
}

export function playerTheme(color: AlbumColor): Record<`--player-${string}`, string> {
  const hue = Math.round(color.hue);
  const saturation = Math.round(Math.min(0.45, color.saturation * 0.65) * 100);
  const tone = (lightness: number, alpha = 1) =>
    `hsl(${hue} ${saturation}% ${lightness}% / ${alpha})`;
  return {
    "--player-base": tone(23),
    "--player-edge": tone(13),
    "--player-metal": tone(48),
    "--player-metal-light": tone(73),
    "--player-metal-dark": tone(29),
    "--player-action": tone(28),
    "--player-action-deep": tone(21),
    "--player-bright": tone(78),
    "--player-line": tone(64, 0.55),
    "--player-selection": tone(47, 0.16),
  };
}

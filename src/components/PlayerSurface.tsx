import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import {
  albumColorFromPalette,
  albumColorFromPixels,
  playerTheme,
  type AlbumColor,
} from "@/lib/album-color";

const cache = new Map<string, Promise<AlbumColor | null>>();

function coverColor(url: string) {
  const cached = cache.get(url);
  if (cached) return cached;
  const request = new Promise<AlbumColor | null>((resolve) => {
    const image = new Image();
    let settled = false;
    const finish = (color: AlbumColor | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      image.onload = image.onerror = null;
      resolve(color);
    };
    const timer = setTimeout(() => finish(null), 4000);
    image.crossOrigin = "anonymous";
    image.decoding = "async";
    image.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 48;
        const context = canvas.getContext("2d", { willReadFrequently: true });
        if (!context) return finish(null);
        context.drawImage(image, 0, 0, 48, 48);
        finish(albumColorFromPixels(context.getImageData(0, 0, 48, 48).data));
      } catch {
        // Cross-origin or unreadable artwork still uses the album's saved palette.
        finish(null);
      }
    };
    image.onerror = () => finish(null);
    image.src = url;
  });
  if (cache.size >= 64) cache.delete(cache.keys().next().value!);
  cache.set(url, request);
  return request;
}

export function PlayerSurface({
  artworkUrl,
  colors,
  children,
}: {
  artworkUrl?: string | undefined;
  colors?: readonly string[] | undefined;
  children: ReactNode;
}) {
  const [sample, setSample] = useState<{ url: string; color: AlbumColor | null } | null>(null);
  useEffect(() => {
    if (!artworkUrl) return;
    let current = true;
    void coverColor(artworkUrl).then((color) => {
      if (current) setSample({ url: artworkUrl, color });
    });
    return () => {
      current = false;
    };
  }, [artworkUrl]);
  const color =
    (sample?.url === artworkUrl ? sample?.color : null) ?? albumColorFromPalette(colors);
  return (
    <div className="record-player" style={playerTheme(color) as CSSProperties}>
      {children}
    </div>
  );
}

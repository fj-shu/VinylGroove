import { japanese } from "./translations/ja";

export type Language = "en" | "ja";
export const LANGUAGE_COOKIE = "vinylgroove-language";
export const normalizeLanguage = (value: unknown): Language => (value === "ja" ? "ja" : "en");
export function languageFromCookie(cookie: string): Language {
  return normalizeLanguage(
    cookie
      .split(";")
      .map((part) => part.trim())
      .find((part) => part.startsWith(`${LANGUAGE_COOKIE}=`))
      ?.slice(LANGUAGE_COOKIE.length + 1),
  );
}

export function translate(
  language: Language,
  source: string,
  values: readonly unknown[] = [],
): string {
  const key = source.trim();
  const translated = language === "ja" ? (japanese[key] ?? translateGenerated(key)) : undefined;
  const result =
    translated === undefined
      ? key === "genre.World"
        ? "World"
        : source
      : `${source.match(/^\s*/)?.[0] ?? ""}${translated}${source.match(/\s*$/)?.[0] ?? ""}`;
  return result.replace(/\{(\d+)\}/g, (placeholder, index: string) =>
    Number(index) < values.length ? String(values[Number(index)] ?? "") : placeholder,
  );
}

// Only known system-generated templates are translated. User and external prose stays verbatim.
function translateGenerated(text: string): string | undefined {
  let match = text.match(/^(\d+|—|Spotify) album · (\d+) tracks\.$/);
  if (match) return `${match[1]}年のアルバム · 全${match[2]}曲`;
  match = text.match(/^(\d+) records$/);
  if (match) return `${match[1]}枚`;
  match = text.match(/^(\d+) record shops$/);
  if (match) return `レコード店 ${match[1]}軒`;
  match = text.match(/^(\d+) cities to explore$/);
  if (match) return `${match[1]}都市`;
  match = text.match(/^Spotify (GET|PUT|POST|DELETE) (\S+) failed \(HTTP (\d+)\)\.?(.*)$/);
  if (match)
    return `Spotify のリクエストに失敗しました（HTTP ${match[3]}、${match[1]} ${match[2]}）。${match[3] === "403" ? "Premium アカウントと、このアプリへの招待が必要です。" : match[3] === "401" ? "Spotify に再接続してください。" : "時間をおいて再度お試しください。"}`;
  match = text.match(/^Spotify (.+) timed out\.(.*)$/);
  if (match)
    return `Spotify の応答がタイムアウトしました。プレーヤーに再接続し、もう一度針を落としてください。`;
  return undefined;
}

export function translateError(language: Language, message: string): string {
  if (language === "en" || !message) return message;
  const translated = translate(language, message);
  return translated === message
    ? `処理を完了できませんでした。もう一度お試しください。\n${message}`
    : translated;
}

const originals = new Map(
  Object.entries(japanese).map(([english, localized]) => [localized, english]),
);
export const englishSource = (text: string) => originals.get(text) ?? text;
export function localizeMeta<T extends { [key: string]: unknown }>(
  language: Language,
  entries: T[],
): T[] {
  return entries.map((entry) => ({
    ...entry,
    ...(typeof entry["title"] === "string" ? { title: translate(language, entry["title"]) } : {}),
    ...(typeof entry["content"] === "string" &&
    (entry["name"] === "description" ||
      entry["property"] === "og:description" ||
      entry["property"] === "og:title")
      ? { content: translate(language, entry["content"]) }
      : {}),
  }));
}

export function pageTitle(path: string): string {
  if (path === "/") return "VinylGroove — Vinyl for the digital age";
  if (path.startsWith("/admin/login")) return "Administrator — VinylGroove";
  if (path.endsWith("/preview")) return "Private preview — VinylGroove";
  if (path.startsWith("/admin/albums")) return "Manage albums — VinylGroove";
  if (path === "/admin/shops") return "Manage shops — VinylGroove";
  if (path.startsWith("/admin/shops/")) return "Edit shop — VinylGroove";
  if (path.startsWith("/admin")) return "Content manager — VinylGroove";
  if (path.startsWith("/explore/store/")) return "Record shop — VinylGroove";
  if (path === "/explore") return "Explore Record Shops — VinylGroove";
  if (path === "/collection") return "Your Collection — VinylGroove";
  if (path === "/play") return "Turntable — VinylGroove";
  if (path === "/spotify") return "Spotify — VinylGroove";
  return "VinylGroove";
}

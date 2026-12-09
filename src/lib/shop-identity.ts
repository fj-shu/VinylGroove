export type ShopMotif =
  | "dragon"
  | "spin"
  | "wax"
  | "groove"
  | "needle"
  | "crate"
  | "side-b"
  | "dusty"
  | "static"
  | "echo"
  | "low-fi"
  | "monogram";

export type ShopSetting = "records" | "house" | "exchange" | "shop" | "sound-room" | "bar" | "none";

// The name's subject becomes the illustration; its shop type supplies a second
// visual detail, so e.g. Spin Music Exchange and Spin Sound Room have distinct marks.
export function shopIdentity(name: string): {
  motif: ShopMotif;
  setting: ShopSetting;
  initials: string;
} {
  const words =
    name
      .normalize("NFKC")
      .replace(/([\p{Ll}\p{N}])(\p{Lu})/gu, "$1 $2")
      .match(/[\p{L}\p{N}]+/gu) ?? [];
  const normalized = words.join(" ").toLowerCase();
  const has = (word: string) => words.some((part) => part.toLowerCase() === word);
  const motif: ShopMotif = has("dragon")
    ? "dragon"
    : /\bside b\b/.test(normalized)
      ? "side-b"
      : /\b(low fi|lo fi|lofi)\b/.test(normalized)
        ? "low-fi"
        : has("needle")
          ? "needle"
          : has("crate")
            ? "crate"
            : has("wax")
              ? "wax"
              : has("dusty")
                ? "dusty"
                : has("static")
                  ? "static"
                  : has("echo")
                    ? "echo"
                    : has("spin")
                      ? "spin"
                      : has("groove")
                        ? "groove"
                        : "monogram";
  const setting: ShopSetting = /\bvinyl house\b/.test(normalized)
    ? "house"
    : /\bmusic exchange\b/.test(normalized)
      ? "exchange"
      : /\bdisc shop\b/.test(normalized)
        ? "shop"
        : /\bsound room\b/.test(normalized)
          ? "sound-room"
          : /\brecord bar\b/.test(normalized)
            ? "bar"
            : has("records")
              ? "records"
              : "none";
  const initials = (
    words.length > 1
      ? words
          .slice(0, 2)
          .map((word) => Array.from(word)[0])
          .join("")
      : Array.from(words[0] ?? "")
          .slice(0, 2)
          .join("")
  ).toUpperCase();
  return { motif, setting, initials };
}

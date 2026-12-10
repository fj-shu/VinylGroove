import { shopIdentity, type ShopMotif, type ShopSetting } from "@/lib/shop-identity";

const PAPER: Record<ShopMotif, string> = {
  dragon: "#c17d62",
  spin: "#95b0a1",
  wax: "#d1ad65",
  groove: "#c78b50",
  needle: "#c0a27c",
  crate: "#bc8e68",
  "side-b": "#d7c69e",
  dusty: "#c2b7a0",
  static: "#aaa67a",
  echo: "#9eafb6",
  "low-fi": "#acb79b",
  monogram: "#c78b50",
};

export function RecordShopIcon({ name, className = "" }: { name: string; className?: string }) {
  const { motif, setting, initials } = shopIdentity(name);

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 64 64"
      className={`size-14 shrink-0 text-[#2b211b] ${className}`}
    >
      <circle cx="32" cy="32" r="31" fill={PAPER[motif]} />
      <circle cx="32" cy="32" r="28" fill="none" stroke="currentColor" strokeWidth="1.3" />
      <circle cx="32" cy="32" r="25.5" fill="none" stroke="#f0d9b3" strokeWidth="0.8" />
      <g
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <g transform="translate(14 9) scale(0.9)">
          <ShopIllustration motif={motif} initials={initials} />
        </g>
        <ShopOrnament setting={setting} />
      </g>
    </svg>
  );
}

function ShopIllustration({ motif, initials }: { motif: ShopMotif; initials: string }) {
  switch (motif) {
    case "dragon":
      return (
        <>
          <circle cx="19" cy="21" r="8" />
          <circle cx="19" cy="21" r="2" fill="currentColor" stroke="none" />
          <path d="M13 30C2 28 2 14 12 10C20 7 26 11 25 18C24 24 16 26 13 21" strokeWidth="2.6" />
          <path d="m25 15-2-8 6-4 5 3 5 2-4 6-6 1-4 5Z" fill="currentColor" />
          <path d="m26 5-2-4m8 4 2-4M9 28l-5 3 1-7m26-12 6 3" />
          <circle cx="30" cy="8" r="1" fill="#f0d9b3" stroke="none" />
        </>
      );
    case "spin":
      return (
        <>
          <circle cx="20" cy="18" r="10.5" />
          <circle cx="20" cy="18" r="3" />
          <path d="M7 12C10 2 27 1 33 11m0-6v6h-6M33 24C28 35 11 34 6 25m0 6v-6h6" />
        </>
      );
    case "wax":
      return (
        <>
          <path d="M13 12v16c0 4 14 4 14 0V12" />
          <ellipse cx="20" cy="12" rx="7" ry="3" />
          <path d="M13 13v6c0 3 4 3 4 0v-3c0-2 3-2 3 0v3c0 2 3 2 3-1v-4" />
          <path d="M20 8c-7-2-3-6 0-8 0 4 6 5 0 8Z" fill="currentColor" stroke="none" />
          <path d="M17 26h6" />
        </>
      );
    case "groove":
      return (
        <>
          <path
            d="M6 26C8 3 32 3 34 26M11 26C12 10 28 10 29 26M16 26C16 17 24 17 24 26"
            strokeWidth="2.2"
          />
          <path d="M5 30h30" />
          <circle cx="20" cy="27" r="1.5" fill="currentColor" stroke="none" />
        </>
      );
    case "needle":
      return (
        <>
          <circle cx="14" cy="23" r="9" />
          <circle cx="14" cy="23" r="2" />
          <circle cx="29" cy="6" r="3" fill="currentColor" />
          <path d="M29 9v9l-9 7M27 5h7M17 24l4 4-4 4-4-4Z" fill="none" strokeWidth="2.2" />
        </>
      );
    case "crate":
      return (
        <>
          <path d="m8 15-1-10 10-2 3 12M17 14V1h11v13m-1 0 2-9 8 2-2 8" />
          <path d="M6 15h29v16H6Z" fill="currentColor" fillOpacity="0.09" />
          <path d="M6 20h29M6 26h29M11 16v14m19-14v14" />
        </>
      );
    case "side-b":
      return (
        <>
          <circle cx="20" cy="17" r="13" />
          <path d="M20 4a13 13 0 0 0 0 26Z" fill="currentColor" stroke="none" />
          <path d="M14 10a9 9 0 0 0 0 14" stroke="#f0d9b3" strokeWidth="1.2" />
          <text
            x="26"
            y="22"
            textAnchor="middle"
            fill="currentColor"
            stroke="none"
            fontFamily="var(--font-display)"
            fontSize="13"
            fontWeight="700"
          >
            B
          </text>
        </>
      );
    case "dusty":
      return (
        <>
          <circle cx="17" cy="21" r="10" />
          <circle cx="17" cy="21" r="3" />
          <path d="m23 3 6-2 7 10-6 4Zm7 12-7 6m10-8-7 7m9-5-6 7" />
          <path d="M6 7v4M4 9h4m26 18v4m-2-2h4" />
          <circle cx="12" cy="5" r="1" fill="currentColor" stroke="none" />
        </>
      );
    case "static":
      return (
        <>
          <rect x="5" y="10" width="30" height="21" rx="3" />
          <path d="m10 10 5-7h10M9 31v2m22-2v2" />
          <circle cx="14" cy="21" r="5" />
          <path d="m22 16 3 3 3-4 3 3m-9 7h9" />
        </>
      );
    case "echo":
      return (
        <>
          <rect x="14" y="5" width="12" height="27" rx="2" />
          <circle cx="20" cy="23" r="4" />
          <circle cx="20" cy="12" r="1.8" />
          <path d="M9 12a15 15 0 0 0 0 14m-4-18a22 22 0 0 0 0 22m26-18a15 15 0 0 1 0 14m4-18a22 22 0 0 1 0 22" />
        </>
      );
    case "low-fi":
      return (
        <>
          <rect x="4" y="8" width="32" height="23" rx="3" />
          <rect x="9" y="13" width="22" height="10" rx="4" />
          <circle cx="14" cy="18" r="2.2" />
          <circle cx="26" cy="18" r="2.2" />
          <path d="m12 31 3-6h10l3 6M15 8v3h10V8" />
        </>
      );
    case "monogram":
      return (
        <text
          x="20"
          y="26"
          textAnchor="middle"
          fill="currentColor"
          stroke="none"
          fontFamily="var(--font-display)"
          fontSize="18"
          fontWeight="700"
        >
          {initials || "♫"}
        </text>
      );
  }
}

function ShopOrnament({ setting }: { setting: ShopSetting }) {
  switch (setting) {
    case "house":
      return <path d="m24 48 8-5 8 5m-13-2v6h10v-6m-6 6v-4h2v4" strokeWidth="1.3" />;
    case "exchange":
      return <path d="M23 46h18l-3-3m3 7H23l3 3" strokeWidth="1.3" />;
    case "shop":
      return (
        <path
          d="m24 45 2-3h12l2 3v2c-1 2-3 2-4 0-1 2-3 2-4 0-1 2-3 2-4 0-1 2-3 2-4 0Zm3 4v3h10v-3"
          strokeWidth="1.2"
        />
      );
    case "sound-room":
      return <path d="M22 49v-3m4 5v-8m4 8v-5m4 5V41m4 10v-7m4 5v-3" strokeWidth="1.5" />;
    case "bar":
      return <path d="M22 49h20m-16 0v3m12-3v3m-5-8h6l-1 6h-4Z" strokeWidth="1.3" />;
    case "records":
      return (
        <>
          <path d="m23 46 2 2-2 2-2-2Zm18 0 2 2-2 2-2-2ZM28 48h8" strokeWidth="1.2" />
        </>
      );
    case "none":
      return <path d="M24 48c3-4 5 4 8 0s5 4 8 0" strokeWidth="1.4" />;
  }
}

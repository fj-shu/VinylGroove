import { useI18n } from "@/lib/language-context";

export function LanguageSwitch() {
  const { language, setLanguage } = useI18n();
  return (
    <div
      className="language-switch"
      role="group"
      aria-label={language === "ja" ? "表示言語" : "Language"}
    >
      <button
        type="button"
        lang="en"
        aria-label="English"
        aria-pressed={language === "en"}
        onClick={() => setLanguage("en")}
      >
        EN
      </button>
      <button
        type="button"
        lang="ja"
        aria-label="日本語"
        aria-pressed={language === "ja"}
        onClick={() => setLanguage("ja")}
      >
        日本語
      </button>
    </div>
  );
}

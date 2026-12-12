import { useEffect, useState } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LanguageProvider } from "@/lib/i18n";
import { useI18n } from "@/lib/language-context";
import { languageFromCookie, localizeMeta, translate, translateError } from "@/lib/localization";
import { spotifyAccessEmail } from "@/lib/access-email";
import { renderErrorPage } from "@/lib/error-page";
import { japanese } from "@/lib/translations/ja";
import { LanguageSwitch } from "@/components/LanguageSwitch";
import { WORLD, GENRES } from "@/lib/records";

afterEach(() => {
  cleanup();
  document.cookie = "vinylgroove-language=; Path=/; Max-Age=0";
});

describe("English and Japanese localization", () => {
  it("uses only an explicit valid language cookie and defaults to English", () => {
    expect(languageFromCookie("")).toBe("en");
    expect(languageFromCookie("other=ja; vinylgroove-language=ja; session=private")).toBe("ja");
    expect(languageFromCookie("fake-vinylgroove-language=ja")).toBe("en");
    expect(languageFromCookie("vinylgroove-language=unknown")).toBe("en");
  });

  it("preserves default English, unknown external prose and official catalog names", () => {
    expect(translate("en", "Collect")).toBe("Collect");
    for (const text of [
      "Keith Jarrett",
      "LOVE ALL SERVE ALL",
      "ECM Records",
      "My own box",
      "An introduction supplied by an external editor.",
    ])
      expect(translate("ja", text)).toBe(text);
  });

  it("reorders dynamic album labels without translating or re-interpolating their values", () => {
    expect(translate("ja", "Play {0} by {1}", ["Album {0}", "Artist"])).toBe(
      "Artist の「Album {0}」を再生",
    );
    expect(translate("en", "Play {0} by {1}", ["Album", "Artist"])).toBe("Play Album by Artist");
    expect(translate("ja", "3 records")).toBe("3枚");
    expect(translate("ja", "2016 album · 17 tracks.")).toBe("2016年のアルバム · 全17曲");
  });

  it("covers all built-in navigation locations and genres while keeping stored IDs intact", () => {
    for (const continent of WORLD) {
      expect(japanese[continent.name]).toBeTruthy();
      for (const country of continent.countries) {
        expect(japanese[country.name]).toBeTruthy();
        for (const city of country.cities) expect(japanese[city]).toBeTruthy();
      }
    }
    for (const genre of GENRES)
      expect(japanese[genre === "World" ? "genre.World" : genre]).toBeTruthy();
    expect(translate("en", "genre.World")).toBe("World");
    expect(translate("ja", "World")).toBe("世界");
    expect(translate("ja", "genre.World")).toBe("ワールド");
  });

  it("keeps the same template parameters in every Japanese translation", () => {
    const fields = (text: string) => [...text.matchAll(/\{\d+\}/g)].map((m) => m[0]).sort();
    for (const [english, ja] of Object.entries(japanese))
      expect(fields(ja), english).toEqual(fields(english));
  });

  it("localizes known failures and keeps technical status codes available", () => {
    expect(
      translateError("ja", "Spotify GET /albums/example failed (HTTP 403). Use Spotify Premium."),
    ).toContain("HTTP 403");
    expect(translateError("ja", "Email or password was not accepted.")).toBe(
      "メールアドレスまたはパスワードが正しくありません。",
    );
    expect(translateError("ja", "Unexpected upstream error (HTTP 502)")).toContain("HTTP 502");
  });

  it("renders the requested language on the server before hydration", () => {
    function Text() {
      const { t } = useI18n();
      return <span>{t("Explore")}</span>;
    }
    expect(
      renderToString(
        <LanguageProvider initialLanguage="ja">
          <Text />
        </LanguageProvider>,
      ),
    ).toBe("<span>探す</span>");
    expect(
      renderToString(
        <LanguageProvider initialLanguage="en">
          <Text />
        </LanguageProvider>,
      ),
    ).toBe("<span>Explore</span>");
    expect(renderErrorPage("ja")).toContain('<html lang="ja">');
    expect(renderErrorPage("ja")).toContain("ページを読み込めませんでした");
  });

  it("changes language without remounting children or replacing their state", () => {
    const mounted = vi.fn(),
      unmounted = vi.fn();
    function Stateful() {
      const { t } = useI18n();
      const [value, setValue] = useState("My draft");
      useEffect(() => {
        mounted();
        return () => {
          unmounted();
        };
      }, []);
      return (
        <input
          aria-label={t("New box name")}
          value={value}
          onChange={(event) => setValue(event.target.value)}
        />
      );
    }
    const view = render(
      <LanguageProvider initialLanguage="en">
        <LanguageSwitch />
        <Stateful />
      </LanguageProvider>,
    );
    const input = screen.getByRole("textbox");
    fireEvent.change(input, { target: { value: "Unsubmitted box" } });
    fireEvent.click(screen.getByRole("button", { name: "日本語" }));
    expect(screen.getByRole("textbox", { name: "新しいボックス名" })).toBe(input);
    expect(input).toHaveValue("Unsubmitted box");
    expect(document.cookie).toContain("vinylgroove-language=ja");
    expect(mounted).toHaveBeenCalledTimes(1);
    expect(unmounted).not.toHaveBeenCalled();
    view.unmount();
  });

  it("localizes metadata text without changing indexing directives", () => {
    const meta = localizeMeta("ja", [
      { title: "Your Collection — VinylGroove" },
      { name: "robots", content: "noindex" },
    ]);
    expect(meta[0]!.title).toBe("コレクション — VinylGroove");
    expect(meta[1]!.content).toBe("noindex");
  });

  it("prepares Japanese webmail drafts with the same recipient and no name field", () => {
    const ja = spotifyAccessEmail("ja"),
      en = spotifyAccessEmail("en");
    for (const email of [ja, en]) {
      expect(new URL(email.gmailUrl).searchParams.get("to")).toBe("fj.shu@outlook.com");
      expect(new URL(email.outlookUrl).searchParams.get("body")).toBe(email.body);
    }
    expect(ja.body).toContain("登録メールアドレス");
    expect(ja.body).not.toContain("氏名");
    expect(en.body).toContain("Spotify account email:");
  });
});

import { LanguageContext } from "./language-context";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { LANGUAGE_COOKIE, translate, translateError, type Language } from "./localization";

export function LanguageProvider({
  initialLanguage,
  children,
}: {
  initialLanguage: Language;
  children: ReactNode;
}) {
  const [language, updateLanguage] = useState(initialLanguage);
  const setLanguage = useCallback((next: Language) => {
    updateLanguage(next);
    document.cookie = `${LANGUAGE_COOKIE}=${next}; Path=/; Max-Age=31536000; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`;
  }, []);
  const value = useMemo(
    () => ({
      language,
      setLanguage,
      t: (text: string | undefined, values?: readonly unknown[]) =>
        translate(language, text ?? "", values),
      te: (text: string) => translateError(language, text),
    }),
    [language, setLanguage],
  );
  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

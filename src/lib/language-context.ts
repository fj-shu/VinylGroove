import { createContext, useContext } from "react";
import { translate, type Language } from "./localization";

const fallback = {
  language: "en" as Language,
  setLanguage: (_language: Language) => {},
  t: (text: string | undefined, values?: readonly unknown[]) => translate("en", text ?? "", values),
  te: (text: string) => text,
};
export const LanguageContext = createContext(fallback);

export const useI18n = () => useContext(LanguageContext);

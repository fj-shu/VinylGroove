import { createServerFn } from "@tanstack/react-start";
import { normalizeLanguage, LANGUAGE_COOKIE } from "./localization";

export const getInitialLanguage = createServerFn({ method: "GET" }).handler(async () => {
  const { getCookie } = await import("@tanstack/react-start/server");
  return normalizeLanguage(getCookie(LANGUAGE_COOKIE));
});

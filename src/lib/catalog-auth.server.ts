import {
  deleteCookie,
  getCookie,
  getRequest,
  setCookie,
  setResponseHeader,
} from "@tanstack/react-start/server";
import type { AdminSession, CatalogResult } from "./catalog-model";

export class CatalogError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "CatalogError";
  }
}
const ACCESS = "vg_admin_access",
  REFRESH = "vg_admin_refresh";
function privateResponse() {
  setResponseHeader("Cache-Control", "private, no-store");
}
export function catalogSettings() {
  const url = process.env["SUPABASE_URL"]?.replace(/\/$/, "") ?? "";
  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "";
  const adminId = process.env["ADMIN_USER_ID"] ?? "";
  const missing = [
    ["SUPABASE_URL", url],
    ["SUPABASE_SERVICE_ROLE_KEY", key],
    ["ADMIN_USER_ID", adminId],
  ]
    .filter(([, value]) => !value)
    .map(([name]) => name!);
  return {
    url,
    key,
    adminId,
    missing,
    configured: !missing.length,
    discogsToken: process.env["DISCOGS_TOKEN"] ?? "",
  };
}
export async function outcome<T>(action: () => Promise<T>): Promise<CatalogResult<T>> {
  try {
    return { ok: true, value: await action() };
  } catch (error) {
    return {
      ok: false,
      status: error instanceof CatalogError ? error.status : 500,
      error:
        error instanceof CatalogError
          ? error.message
          : "The catalog operation failed. Please retry; your saved content is unchanged.",
    };
  }
}
function clearSession() {
  deleteCookie(ACCESS, { path: "/" });
  deleteCookie(REFRESH, { path: "/" });
}
function storeSession(token: { access_token: string; refresh_token: string; expires_in?: number }) {
  const secure = new URL(getRequest().url).protocol === "https:";
  const options = { httpOnly: true, secure, sameSite: "lax" as const, path: "/" };
  setCookie(ACCESS, token.access_token, { ...options, maxAge: token.expires_in ?? 3600 });
  setCookie(REFRESH, token.refresh_token, { ...options, maxAge: 60 * 60 * 24 * 30 });
}
async function authFetch(path: string, init: RequestInit = {}) {
  const config = catalogSettings();
  if (!config.configured)
    throw new CatalogError(
      503,
      "Configure Supabase and ADMIN_USER_ID before using the content manager.",
    );
  try {
    return await fetch(`${config.url}/auth/v1${path}`, {
      ...init,
      signal: AbortSignal.timeout(15000),
      headers: { apikey: config.key, "Content-Type": "application/json", ...init.headers },
    });
  } catch {
    throw new CatalogError(503, "The administrator identity service is unavailable. Please retry.");
  }
}
async function validateUser(access: string) {
  const response = await authFetch("/user", { headers: { Authorization: `Bearer ${access}` } });
  if (response.status === 401 || response.status === 403) return null;
  if (!response.ok)
    throw new CatalogError(503, "The administrator identity service is unavailable.");
  const user = (await response.json()) as { id?: string; email?: string };
  if (!user.id) throw new CatalogError(503, "The identity service returned an invalid session.");
  return user;
}
export async function requireAdmin() {
  privateResponse();
  const config = catalogSettings();
  if (!config.configured)
    throw new CatalogError(
      503,
      "Supabase is not configured. See the setup instructions on /admin/login.",
    );
  const access = getCookie(ACCESS);
  let user = access ? await validateUser(access) : null;
  if (!user && getCookie(REFRESH)) {
    const response = await authFetch("/token?grant_type=refresh_token", {
      method: "POST",
      body: JSON.stringify({ refresh_token: getCookie(REFRESH) }),
    });
    if (response.ok) {
      const token = (await response.json()) as {
        access_token: string;
        refresh_token: string;
        expires_in: number;
      };
      if (token.access_token && token.refresh_token) {
        user = await validateUser(token.access_token);
        if (user?.id === config.adminId) storeSession(token);
      }
    } else if (response.status !== 400 && response.status !== 401)
      throw new CatalogError(503, "Your session could not be refreshed. Please retry.");
  }
  if (!user) {
    clearSession();
    throw new CatalogError(401, "Sign in to the administrator account.");
  }
  if (user.id !== config.adminId) {
    clearSession();
    throw new CatalogError(403, "This account is not the configured administrator.");
  }
  return user;
}
export async function sessionStatus(): Promise<AdminSession> {
  privateResponse();
  const config = catalogSettings();
  const status: AdminSession = {
    configured: config.configured,
    authenticated: false,
    discogsConfigured: !!config.discogsToken,
    email: null,
    missing: config.missing,
  };
  if (!config.configured) return status;
  try {
    const user = await requireAdmin();
    return { ...status, authenticated: true, email: user.email ?? null };
  } catch (error) {
    if (error instanceof CatalogError && [401, 403].includes(error.status)) return status;
    throw error;
  }
}
export async function loginAdmin(email: string, password: string) {
  privateResponse();
  const address = new URL(getRequest().url);
  if (
    address.protocol !== "https:" &&
    !["127.0.0.1", "[::1]", "localhost"].includes(address.hostname)
  )
    throw new CatalogError(
      400,
      "Open the content manager using HTTPS or a local 127.0.0.1 address before signing in.",
    );
  const response = await authFetch("/token?grant_type=password", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
  if (response.status === 400 || response.status === 401)
    throw new CatalogError(401, "Email or password was not accepted.");
  if (!response.ok)
    throw new CatalogError(503, "Administrator sign-in is temporarily unavailable.");
  const token = (await response.json()) as {
    access_token: string;
    refresh_token: string;
    expires_in: number;
  };
  if (!token.access_token || !token.refresh_token)
    throw new CatalogError(503, "The identity service returned an invalid session.");
  const user = await validateUser(token.access_token);
  if (user?.id !== catalogSettings().adminId)
    throw new CatalogError(403, "This account is not the configured administrator.");
  storeSession(token);
  return { email: user.email ?? email };
}
export async function logoutAdmin() {
  privateResponse();
  const access = getCookie(ACCESS);
  clearSession();
  if (access) {
    try {
      await authFetch("/logout", {
        method: "POST",
        headers: { Authorization: `Bearer ${access}` },
      });
    } catch {
      /* cookies are already removed */
    }
  }
  return { signedOut: true };
}

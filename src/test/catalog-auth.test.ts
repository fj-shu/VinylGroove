// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const http = vi.hoisted(() => ({
  cookies: new Map<string, string>(),
  writes: [] as { name: string; value: string; options: Record<string, unknown> }[],
  headers: new Map<string, string>(),
  url: "https://vinylgroove.test/admin",
}));
vi.mock("@tanstack/react-start/server", () => ({
  getCookie: (name: string) => http.cookies.get(name),
  setResponseHeader: (name: string, value: string) => http.headers.set(name, value),
  setCookie: (name: string, value: string, options: Record<string, unknown>) => {
    http.cookies.set(name, value);
    http.writes.push({ name, value, options });
  },
  deleteCookie: (name: string) => http.cookies.delete(name),
  getRequest: () => new Request(http.url),
}));
import {
  loginAdmin,
  logoutAdmin,
  outcome,
  requireAdmin,
  sessionStatus,
} from "@/lib/catalog-auth.server";
import {
  adminAlbums,
  adminShops,
  adminShop,
  archiveShop,
  confirmSpotify,
  discogsSearch,
  hydrateAlbum,
  importAlbum,
  initializeCatalog,
  publishShop,
  saveShop,
  type AlbumRow,
} from "@/lib/catalog.server";
import { catalogSeed } from "@/lib/catalog-seed";

const OWNER = "00000000-0000-0000-0000-000000000001";
beforeEach(() => {
  http.url = "https://vinylgroove.test/admin";
  http.cookies.clear();
  http.headers.clear();
  http.writes.length = 0;
  vi.stubEnv("SUPABASE_URL", "https://database.example");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "private-service-canary");
  vi.stubEnv("ADMIN_USER_ID", OWNER);
  vi.stubEnv("DISCOGS_TOKEN", "");
  vi.stubGlobal("fetch", vi.fn());
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
function owner() {
  http.cookies.set("vg_admin_access", "owner-access");
  vi.mocked(fetch).mockImplementation(async (input) => {
    if (String(input).endsWith("/auth/v1/user"))
      return Response.json({ id: OWNER, email: "owner@example.test" });
    throw new Error("Unexpected upstream call");
  });
}
describe("Single-administrator server authorization", () => {
  it("rejects administrator sign-in over a plain HTTP network address", async () => {
    http.url = "http://10.2.12.155:8080/admin/login";
    await expect(loginAdmin("owner@example.test", "password")).rejects.toMatchObject({
      status: 400,
    });
    expect(fetch).not.toHaveBeenCalled();
  });
  it.each([
    () => adminAlbums(),
    () => adminShops(),
    () => initializeCatalog(),
    () => adminShop("private-shop"),
    () => archiveShop("private-shop"),
    () => publishShop("private-shop"),
    () =>
      saveShop({
        name: "Private",
        cityId: "japan:tokyo",
        description: "Draft",
        genres: ["Jazz"],
        entries: [],
      }),
    () => discogsSearch("Album"),
    () => importAlbum("master", 1),
    () => confirmSpotify("private-album", "a".repeat(22), "token"),
  ])(
    "rejects a protected operation without a session before any database or provider write",
    async (operation) => {
      await expect(operation()).rejects.toMatchObject({ status: 401 });
      expect(fetch).not.toHaveBeenCalled();
      expect(http.headers.get("Cache-Control")).toBe("private, no-store");
    },
  );
  it("rejects an authenticated non-owner instead of trusting the browser's role", async () => {
    http.cookies.set("vg_admin_access", "other-user-token");
    vi.mocked(fetch).mockResolvedValue(
      Response.json({ id: "another-user", email: "other@example.test" }),
    );
    await expect(archiveShop("private-shop")).rejects.toMatchObject({ status: 403 });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(http.cookies.has("vg_admin_access")).toBe(false);
  });
  it("sets HttpOnly owner cookies and never returns tokens or the database key", async () => {
    vi.mocked(fetch).mockImplementation(async (input) =>
      String(input).includes("/token?")
        ? Response.json({
            access_token: "owner-access",
            refresh_token: "owner-refresh",
            expires_in: 3600,
          })
        : Response.json({ id: OWNER, email: "owner@example.test" }),
    );
    const result = await loginAdmin("owner@example.test", "test-password");
    expect(result).toEqual({ email: "owner@example.test" });
    expect(http.writes).toHaveLength(2);
    expect(
      http.writes.every(
        (write) =>
          write.options["httpOnly"] === true &&
          write.options["secure"] === true &&
          write.options["sameSite"] === "lax",
      ),
    ).toBe(true);
    expect(JSON.stringify(result)).not.toMatch(/owner-access|owner-refresh|private-service-canary/);
  });
  it("does not establish an admin session for another valid password login", async () => {
    vi.mocked(fetch).mockImplementation(async (input) =>
      String(input).includes("/token?")
        ? Response.json({ access_token: "other", refresh_token: "refresh" })
        : Response.json({ id: "other" }),
    );
    await expect(loginAdmin("other@example.test", "password")).rejects.toMatchObject({
      status: 403,
    });
    expect(http.writes).toHaveLength(0);
  });
  it("validates a refreshed token with the identity service", async () => {
    http.cookies.set("vg_admin_refresh", "refresh-token");
    vi.mocked(fetch).mockImplementation(async (input) =>
      String(input).includes("/token?")
        ? Response.json({
            access_token: "fresh-access",
            refresh_token: "fresh-refresh",
            expires_in: 3600,
          })
        : Response.json({ id: OWNER }),
    );
    await expect(requireAdmin()).resolves.toMatchObject({ id: OWNER });
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(http.cookies.get("vg_admin_access")).toBe("fresh-access");
  });
  it("reports setup requirements without exposing private configuration", async () => {
    vi.stubEnv("ADMIN_USER_ID", "");
    const status = await sessionStatus();
    expect(status.configured).toBe(false);
    expect(status.missing).toContain("ADMIN_USER_ID");
    expect(JSON.stringify(status)).not.toContain("private-service-canary");
    expect(fetch).not.toHaveBeenCalled();
  });
  it("clears only the admin session on sign-out", async () => {
    owner();
    http.cookies.set("vg_admin_refresh", "refresh");
    http.cookies.set("unrelated", "preserved");
    await logoutAdmin();
    expect(http.cookies.has("vg_admin_access")).toBe(false);
    expect(http.cookies.has("vg_admin_refresh")).toBe(false);
    expect(http.cookies.get("unrelated")).toBe("preserved");
  });
  it("does not expose stale Discogs metadata when refresh fails", async () => {
    const metadata = catalogSeed().albums[0]!.metadata;
    const row: AlbumRow = {
      id: "album.expired-cache",
      fingerprint: "hash",
      track_key: "tracks",
      source_kind: "discogs",
      source_type: "release",
      source_id: 123,
      ever_published: true,
      cached_metadata: metadata,
      expires_at: "2020-01-01T00:00:00Z",
      spotify: null,
    };
    const hydrated = await hydrateAlbum(row);
    expect(hydrated.metadata).toBeNull();
    expect(hydrated.metadataStatus).toBe("unavailable");
    expect(JSON.stringify(hydrated)).not.toContain(metadata.title);
  });
  it("sanitizes unexpected server errors", async () => {
    expect(
      await outcome(async () => {
        throw new Error("token=private-service-canary");
      }),
    ).toMatchObject({ ok: false, status: 500 });
    expect(
      JSON.stringify(
        await outcome(async () => {
          throw new Error("secret");
        }),
      ),
    ).not.toContain("secret");
  });
});

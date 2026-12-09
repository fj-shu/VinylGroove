import { webcrypto } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  authorizationUrl,
  DEFAULT_SPOTIFY_CLIENT_ID,
  getClientId,
  completeLogin,
  getToken,
  logout,
  safeReturnTo,
  setClientId,
  spotifyEnvironmentIssue,
  localSpotifyUrl,
} from "@/lib/spotify";
import { stubBrowserStorage } from "./browser-storage";

const TOKEN = "wax.spotify.token";
const OAUTH = "vinylgroove.spotify.oauth";
beforeEach(() => {
  stubBrowserStorage();
  logout();
  setClientId("a".repeat(32));
  vi.stubGlobal("crypto", webcrypto);
  vi.stubGlobal("window", {
    location: new URL("http://127.0.0.1:5173/spotify"),
    isSecureContext: true,
  });
  vi.stubGlobal("fetch", vi.fn());
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("Spotify authorization and session", () => {
  it("starts authorization with the shared default app without manual setup", async () => {
    localStorage.removeItem("wax.spotify.clientId");
    vi.stubEnv("VITE_SPOTIFY_CLIENT_ID", "");
    expect(getClientId()).toBe("abe73c7d1c8340c8a666f9e8ed3740f9");
    const url = new URL(await authorizationUrl());
    expect(url.searchParams.get("client_id")).toBe(DEFAULT_SPOTIFY_CLIENT_ID);
    expect(JSON.parse(sessionStorage.getItem(OAUTH)!).clientId).toBe(DEFAULT_SPOTIFY_CLIENT_ID);
  });

  it("falls back from an invalid browser ID and retains explicit valid overrides", () => {
    localStorage.setItem("wax.spotify.clientId", "invalid");
    vi.stubEnv("VITE_SPOTIFY_CLIENT_ID", "");
    expect(getClientId()).toBe(DEFAULT_SPOTIFY_CLIENT_ID);
    vi.stubEnv("VITE_SPOTIFY_CLIENT_ID", "b".repeat(32));
    expect(getClientId()).toBe("b".repeat(32));
    setClientId("c".repeat(32));
    expect(getClientId()).toBe("c".repeat(32));
  });
  it.each([
    "http://10.2.12.155:8080/spotify",
    "http://music.example:8080/spotify",
    "http://localhost:8080/spotify",
  ])("rejects unsupported address %s before starting a login transaction", async (address) => {
    vi.stubGlobal("window", { location: new URL(address), isSecureContext: false });
    await expect(authorizationUrl()).rejects.toThrow(/HTTPS|127\.0\.0\.1/);
    expect(sessionStorage.getItem(OAUTH)).toBeNull();
    expect(localStorage.getItem("wax.spotify.verifier")).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("handles missing subtle crypto without throwing a digest TypeError", async () => {
    const random = vi.fn(webcrypto.getRandomValues.bind(webcrypto));
    vi.stubGlobal("crypto", { getRandomValues: random });
    await expect(authorizationUrl()).rejects.toThrow("Secure browser cryptography is unavailable");
    expect(random).not.toHaveBeenCalled();
    expect(sessionStorage.getItem(OAUTH)).toBeNull();
  });

  it("rejects a nonsecure embedding even when its URL is a loopback address", () => {
    vi.stubGlobal("window", {
      location: new URL("http://127.0.0.1:8080/spotify"),
      isSecureContext: false,
    });
    expect(spotifyEnvironmentIssue()).toContain("Secure browser cryptography is unavailable");
  });

  it.each([
    "http://127.0.0.1:8080/spotify",
    "http://[::1]:8080/spotify",
    "https://music.example/spotify",
  ])("keeps PKCE authorization working at %s", async (address) => {
    vi.stubGlobal("window", { location: new URL(address), isSecureContext: true });
    const url = new URL(await authorizationUrl());
    expect(url.searchParams.get("redirect_uri")).toBe(`${new URL(address).origin}/spotify`);
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
    expect(url.searchParams.get("code_challenge")).toHaveLength(43);
  });

  it("offers a local callback with the current port without carrying OAuth query data", () => {
    vi.stubGlobal("window", {
      location: new URL("http://10.2.12.155:8080/spotify?code=test-code&state=test-state"),
    });
    expect(localSpotifyUrl()).toBe("http://127.0.0.1:8080/spotify");
  });

  it("uses PKCE and a per-login state, then returns to the original record", async () => {
    const returnTo = "/play?record=dragongroove.blonde&source=spotify";
    const url = new URL(await authorizationUrl(returnTo));
    const transaction = JSON.parse(sessionStorage.getItem(OAUTH)!);
    expect(url.searchParams.get("state")).toBe(transaction.state);
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
    expect(url.searchParams.get("code_challenge")).toHaveLength(43);
    vi.mocked(fetch).mockResolvedValue(
      new Response(
        JSON.stringify({ access_token: "access", refresh_token: "refresh", expires_in: 3600 }),
      ),
    );
    await expect(completeLogin(`?code=test-code&state=${transaction.state}`)).resolves.toBe(
      returnTo,
    );
    const body = vi.mocked(fetch).mock.calls[0]![1]!.body as URLSearchParams;
    expect(body.get("code_verifier")).toBe(transaction.verifier);
    expect(JSON.parse(localStorage.getItem(TOKEN)!).access_token).toBe("access");
    expect(sessionStorage.getItem(OAUTH)).toBeNull();
    expect(localStorage.getItem("wax.spotify.verifier")).toBeNull();
  });

  it("rejects mismatched and replayed callbacks before exchanging tokens", async () => {
    await authorizationUrl();
    await expect(completeLogin("?code=code&state=wrong")).rejects.toThrow("could not be verified");
    await expect(completeLogin("?code=code&state=wrong")).rejects.toThrow("could not be verified");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("expires old callbacks and handles declined permission without a token request", async () => {
    await authorizationUrl();
    const transaction = JSON.parse(sessionStorage.getItem(OAUTH)!);
    sessionStorage.setItem(
      OAUTH,
      JSON.stringify({ ...transaction, createdAt: Date.now() - 600001 }),
    );
    await expect(completeLogin(`?code=code&state=${transaction.state}`)).rejects.toThrow("expired");
    await authorizationUrl();
    const next = JSON.parse(sessionStorage.getItem(OAUTH)!);
    await expect(completeLogin(`?error=access_denied&state=${next.state}`)).rejects.toThrow(
      "declined",
    );
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each([
    "https://other.example/play",
    "//other.example/play",
    "/\\other.example/play",
    "/collection",
    "javascript:alert(1)",
  ])("rejects unsafe return destination %s", (path) => {
    expect(safeReturnTo(path)).toBe("/spotify");
  });

  it("returns Spotify administration only to the exact album library route", () => {
    expect(safeReturnTo("/admin/albums")).toBe("/admin/albums");
    expect(safeReturnTo("/admin/shops")).toBe("/spotify");
    expect(safeReturnTo("/admin/albums/../../evil")).toBe("/spotify");
  });

  it("shares one refresh request among simultaneous API/SDK requests", async () => {
    localStorage.setItem(
      TOKEN,
      JSON.stringify({ access_token: "expired", refresh_token: "refresh", expires_at: 0 }),
    );
    vi.mocked(fetch).mockResolvedValue(
      new Response(JSON.stringify({ access_token: "new-access", expires_in: 3600 })),
    );
    await expect(Promise.all([getToken(), getToken(), getToken()])).resolves.toEqual([
      "new-access",
      "new-access",
      "new-access",
    ]);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(JSON.parse(localStorage.getItem(TOKEN)!).refresh_token).toBe("refresh");
  });

  it("does not restore a disconnected session when an older refresh finishes", async () => {
    localStorage.setItem(
      TOKEN,
      JSON.stringify({ access_token: "expired", refresh_token: "refresh", expires_at: 0 }),
    );
    let respond!: (response: Response) => void;
    vi.mocked(fetch).mockImplementation(
      () =>
        new Promise((resolve) => {
          respond = resolve;
        }),
    );
    const pending = getToken();
    logout();
    respond(new Response(JSON.stringify({ access_token: "late-access", expires_in: 3600 })));
    await expect(pending).rejects.toThrow("disconnected");
    expect(localStorage.getItem(TOKEN)).toBeNull();
  });
});

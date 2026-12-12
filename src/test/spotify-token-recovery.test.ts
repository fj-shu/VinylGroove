import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, getToken, logout, SpotifyApiError } from "@/lib/spotify";
import { stubBrowserStorage } from "./browser-storage";

const TOKEN = "wax.spotify.token";
const TOKEN_URL = "https://accounts.spotify.com/api/token";

function saveToken(access = "rejected-access", expires = Date.now() + 3600000) {
  localStorage.setItem(
    TOKEN,
    JSON.stringify({ access_token: access, refresh_token: "saved-refresh", expires_at: expires }),
  );
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function unauthorized() {
  return json({ error: { status: 401, message: "Missing/invalid/expired access token" } }, 401);
}

function renewed() {
  return json({ access_token: "renewed-access", expires_in: 3600 });
}

beforeEach(() => {
  stubBrowserStorage();
  logout();
  saveToken();
  vi.stubGlobal("fetch", vi.fn());
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Spotify rejected-token recovery", () => {
  it("refreshes a locally unexpired token after /me returns 401 and retries the profile request", async () => {
    const fetchMock = vi
      .mocked(fetch)
      .mockResolvedValueOnce(unauthorized())
      .mockResolvedValueOnce(renewed())
      .mockResolvedValueOnce(json({ display_name: "Test listener" }));

    await expect(api("/me")).resolves.toEqual({ display_name: "Test listener" });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls[1]![0]).toBe(TOKEN_URL);
    const refreshBody = fetchMock.mock.calls[1]![1]!.body as URLSearchParams;
    expect(refreshBody.get("grant_type")).toBe("refresh_token");
    expect(refreshBody.get("refresh_token")).toBe("saved-refresh");
    expect(new Headers(fetchMock.mock.calls[0]![1]!.headers).get("Authorization")).toBe(
      "Bearer rejected-access",
    );
    expect(new Headers(fetchMock.mock.calls[2]![1]!.headers).get("Authorization")).toBe(
      "Bearer renewed-access",
    );
    expect(JSON.parse(localStorage.getItem(TOKEN)!)).toMatchObject({
      access_token: "renewed-access",
      refresh_token: "saved-refresh",
    });
  });

  it("retries playback with the same method, queue, position and response contract", async () => {
    const body = JSON.stringify({ uris: ["spotify:track:test"], position_ms: 12000 });
    const fetchMock = vi
      .mocked(fetch)
      .mockResolvedValueOnce(unauthorized())
      .mockResolvedValueOnce(renewed())
      .mockResolvedValueOnce(new Response("playback accepted", { status: 202 }));

    await expect(
      api("/me/player/play?device_id=test-device", {
        method: "PUT",
        body,
        responseType: "empty",
        headers: { "X-Test": "preserved" },
      }),
    ).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls[2]![0]).toBe(fetchMock.mock.calls[0]![0]);
    expect(fetchMock.mock.calls[2]![1]).toMatchObject({ method: "PUT", body });
    expect(new Headers(fetchMock.mock.calls[2]![1]!.headers).get("X-Test")).toBe("preserved");
    expect(fetchMock.mock.calls[2]![1]).not.toHaveProperty("responseType");
  });

  it("shares one refresh between simultaneous profile, device and SDK token requests", async () => {
    let finishRefresh!: (response: Response) => void;
    const fetchMock = vi.mocked(fetch).mockImplementation(async (url, init) => {
      if (url === TOKEN_URL)
        return new Promise((resolve) => {
          finishRefresh = resolve;
        });
      if (new Headers(init!.headers).get("Authorization") === "Bearer rejected-access")
        return unauthorized();
      return json({ ok: true });
    });
    const results = Promise.all([api("/me"), api("/me/player/devices")]);
    await vi.waitFor(() => expect(finishRefresh).toBeTypeOf("function"));
    const sdkToken = getToken();
    finishRefresh(renewed());

    await expect(results).resolves.toEqual([{ ok: true }, { ok: true }]);
    await expect(sdkToken).resolves.toBe("renewed-access");
    expect(fetchMock.mock.calls.filter(([url]) => url === TOKEN_URL)).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(5);
  });

  it("reuses the newer token when a delayed 401 arrives after another request refreshed it", async () => {
    let finishDevices!: (response: Response) => void;
    const fetchMock = vi.mocked(fetch).mockImplementation(async (url, init) => {
      if (url === TOKEN_URL) return renewed();
      if (new Headers(init!.headers).get("Authorization") === "Bearer renewed-access")
        return json({ ok: true });
      if (String(url).endsWith("/devices"))
        return new Promise((resolve) => {
          finishDevices = resolve;
        });
      return unauthorized();
    });
    const devices = api("/me/player/devices");
    await vi.waitFor(() => expect(finishDevices).toBeTypeOf("function"));
    await expect(api("/me")).resolves.toEqual({ ok: true });
    finishDevices(unauthorized());
    await expect(devices).resolves.toEqual({ ok: true });
    expect(fetchMock.mock.calls.filter(([url]) => url === TOKEN_URL)).toHaveLength(1);
  });

  it("stops after a second 401 and tells the user to reconnect", async () => {
    const fetchMock = vi
      .mocked(fetch)
      .mockResolvedValueOnce(unauthorized())
      .mockResolvedValueOnce(renewed())
      .mockResolvedValueOnce(unauthorized());
    await expect(api("/me")).rejects.toMatchObject({
      status: 401,
      message: expect.stringContaining("Reconnect Spotify"),
    });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("asks for reconnection when no refresh token is stored", async () => {
    localStorage.setItem(
      TOKEN,
      JSON.stringify({ access_token: "rejected-access", expires_at: Date.now() + 3600000 }),
    );
    const fetchMock = vi.mocked(fetch).mockResolvedValue(unauthorized());
    await expect(api("/me")).rejects.toMatchObject({
      status: 401,
      message: expect.stringContaining("Reconnect Spotify"),
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("asks for reconnection when Spotify rejects the refresh grant", async () => {
    const fetchMock = vi
      .mocked(fetch)
      .mockResolvedValueOnce(unauthorized())
      .mockResolvedValueOnce(json({ error: "invalid_grant" }, 400));
    await expect(api("/me")).rejects.toMatchObject({
      status: 401,
      message: expect.stringContaining("Reconnect Spotify"),
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it.each([429, 503])(
    "keeps the saved session after a temporary refresh HTTP %i",
    async (status) => {
      const saved = localStorage.getItem(TOKEN);
      const fetchMock = vi
        .mocked(fetch)
        .mockResolvedValueOnce(unauthorized())
        .mockResolvedValueOnce(json({ error: { message: "Try later" } }, status));
      await expect(api("/me")).rejects.toMatchObject({ status });
      expect(localStorage.getItem(TOKEN)).toBe(saved);
      expect(fetchMock).toHaveBeenCalledTimes(2);
    },
  );

  it.each([403, 429, 500])("does not refresh tokens for a Web API HTTP %i", async (status) => {
    const fetchMock = vi
      .mocked(fetch)
      .mockResolvedValue(json({ error: { message: "Rejected" } }, status));
    await expect(api("/me")).rejects.toBeInstanceOf(SpotifyApiError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("does not retry a cancelled request while allowing a shared refresh to finish", async () => {
    const controller = new AbortController();
    let finishRefresh!: (response: Response) => void;
    const fetchMock = vi
      .mocked(fetch)
      .mockResolvedValueOnce(unauthorized())
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finishRefresh = resolve;
          }),
      );
    const assertion = expect(api("/me", { signal: controller.signal })).rejects.toMatchObject({
      name: "AbortError",
    });
    await vi.waitFor(() => expect(finishRefresh).toBeTypeOf("function"));
    controller.abort();
    finishRefresh(renewed());
    await assertion;
    expect(fetchMock).toHaveBeenCalledTimes(2);
    await expect(getToken()).resolves.toBe("renewed-access");
  });

  it("does not refresh or retry an old account's request after disconnecting", async () => {
    let finishProfile!: (response: Response) => void;
    const fetchMock = vi.mocked(fetch).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishProfile = resolve;
        }),
    );
    const assertion = expect(api("/me")).rejects.toThrow("disconnected");
    await vi.waitFor(() => expect(finishProfile).toBeTypeOf("function"));
    logout();
    saveToken("another-account");
    finishProfile(unauthorized());
    await assertion;
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await expect(getToken()).resolves.toBe("another-account");
  });

  it("keeps a new session's refresh separate from an older session's pending refresh", async () => {
    saveToken("old-account", 0);
    let finishOld!: (response: Response) => void;
    let finishNew!: (response: Response) => void;
    const fetchMock = vi
      .mocked(fetch)
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finishOld = resolve;
          }),
      )
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finishNew = resolve;
          }),
      );
    const oldAssertion = expect(getToken()).rejects.toThrow("disconnected");
    logout();
    saveToken("new-account", 0);
    const newToken = getToken();
    finishOld(renewed());
    await oldAssertion;
    const sharedNewToken = getToken();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    finishNew(json({ access_token: "new-account-access", expires_in: 3600 }));
    await expect(Promise.all([newToken, sharedNewToken])).resolves.toEqual([
      "new-account-access",
      "new-account-access",
    ]);
  });
});

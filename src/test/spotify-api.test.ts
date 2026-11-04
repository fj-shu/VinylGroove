import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, exchangeCode } from "@/lib/spotify";

beforeEach(() => {
  const entries = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => {
      entries.set(key, value);
    },
    removeItem: (key: string) => {
      entries.delete(key);
    },
  });
  localStorage.setItem(
    "wax.spotify.token",
    JSON.stringify({ access_token: "mock-access-token", expires_at: Date.now() + 3600000 }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function respond(body: string | null, status = 200, contentType = "application/json") {
  const fetchMock = vi
    .fn()
    .mockResolvedValue(new Response(body, { status, headers: { "Content-Type": contentType } }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("Spotify HTTP responses", () => {
  it.each([
    ["shuffle", 200],
    ["shuffle", 202],
    ["shuffle", 204],
    ["repeat", 200],
    ["repeat", 202],
    ["repeat", 204],
    ["play", 200],
    ["play", 202],
    ["play", 204],
  ] as const)(
    "accepts the %s command's HTTP %i acknowledgement without parsing its opaque body",
    async (command, status) => {
      const fetchMock = respond(
        status === 204 ? null : "vH16nOKksd-mock-acknowledgement",
        status,
        "text/plain",
      );
      await expect(
        api(`/me/player/${command}?device_id=mock-device`, {
          method: "PUT",
          responseType: "empty",
        }),
      ).resolves.toBeUndefined();
      // The response contract is an application option, not a Fetch API option.
      expect(fetchMock.mock.calls[0]![1]).not.toHaveProperty("responseType");
    },
  );

  it("continues parsing album and search metadata as JSON", async () => {
    respond(JSON.stringify({ albums: { items: [{ id: "album" }] } }));
    await expect(api("/search?q=test&type=album")).resolves.toEqual({
      albums: { items: [{ id: "album" }] },
    });
  });

  it("identifies malformed data responses without exposing the raw body", async () => {
    respond("vH16nOKksd-mock-acknowledgement", 200, "text/plain");
    await expect(api("/albums/album")).rejects.toThrow(
      "Spotify GET /albums/album returned an invalid JSON response (HTTP 200)",
    );
  });

  it("does not hide an HTTP failure behind a JSON parsing error", async () => {
    respond("upstream request failed", 403, "text/plain");
    await expect(
      api("/me/player/play?device_id=mock-device", { method: "PUT", responseType: "empty" }),
    ).rejects.toThrow("Spotify PUT /me/player/play failed (HTTP 403)");
  });

  it("preserves Spotify's structured playback error message", async () => {
    respond(JSON.stringify({ error: { message: "Premium required" } }), 403);
    await expect(api("/me/player/play", { method: "PUT", responseType: "empty" })).rejects.toThrow(
      "Premium required",
    );
  });

  it("handles non-JSON server errors and empty rate-limit responses", async () => {
    respond("<html>Bad gateway</html>", 502, "text/html");
    await expect(api("/albums/album")).rejects.toThrow("HTTP 502");
    respond("", 429);
    await expect(
      api("/me/player/shuffle", { method: "PUT", responseType: "empty" }),
    ).rejects.toThrow("Too many requests");
  });

  it("still requires valid JSON for authorization responses", async () => {
    respond("opaque-mock-token", 200, "text/plain");
    await expect(exchangeCode("mock-code")).rejects.toThrow(
      "Spotify authorization returned an invalid JSON response",
    );
    expect(JSON.parse(localStorage.getItem("wax.spotify.token")!).access_token).toBe(
      "mock-access-token",
    );
  });

  it("reports OAuth failures and rejects incomplete token data", async () => {
    respond(
      JSON.stringify({ error: "invalid_grant", error_description: "Invalid authorization code" }),
      400,
    );
    await expect(exchangeCode("mock-code")).rejects.toThrow("Invalid authorization code");
    respond(JSON.stringify({ expires_in: 3600 }));
    await expect(exchangeCode("mock-code")).rejects.toThrow("incomplete token data");
  });
});

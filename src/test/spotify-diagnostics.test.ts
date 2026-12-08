import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { checkSpotifyConnection, type SpotifyConnectionSnapshot } from "@/lib/spotify-diagnostics";
import { api } from "@/lib/spotify";

vi.mock("@/lib/spotify", () => ({ api: vi.fn() }));
const snapshot: SpotifyConnectionSnapshot = {
  stage: "ready",
  lastEvent: "ready",
  connectResolved: true,
  readyReceived: true,
  deviceId: "private-device-id",
  elapsedMs: 2000,
};
let requestMedia: ReturnType<typeof vi.fn>;
beforeEach(() => {
  requestMedia = vi.fn().mockResolvedValue({});
  vi.stubGlobal("navigator", {
    userAgent: "Chrome/130.0",
    requestMediaKeySystemAccess: requestMedia,
  });
  vi.mocked(api).mockReset();
  vi.mocked(api).mockImplementation(
    async (path) =>
      (path === "/me"
        ? { product: "premium", email: "private@example.test", id: "private-account-id" }
        : { devices: [{ id: "private-device-id", name: "Private phone name" }] }) as never,
  );
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  delete (document as Document & { permissionsPolicy?: unknown }).permissionsPolicy;
});

describe("Spotify connection diagnostics", () => {
  it("checks playback access while excluding account and device identifiers from the report", async () => {
    const report = await checkSpotifyConnection(snapshot);
    expect(report.media.drm).toBe("available");
    expect(report.account).toEqual({ check: "ok", subscription: "premium" });
    expect(report.devices.currentDeviceListed).toBe(true);
    const text = JSON.stringify(report);
    for (const secret of [
      "private@example.test",
      "private-device-id",
      "private-account-id",
      "Private phone name",
    ])
      expect(text).not.toContain(secret);
    expect(
      vi
        .mocked(api)
        .mock.calls.map(([path]) => path)
        .sort(),
    ).toEqual(["/me", "/me/player/devices"]);
  });
  it("does not interpret a missing deprecated subscription field as a free account", async () => {
    vi.mocked(api).mockResolvedValue({ devices: [] } as never);
    const report = await checkSpotifyConnection({ ...snapshot, readyReceived: false });
    expect(report.account.subscription).toBe("unreported");
    expect(report.recommendation).not.toContain("non-Premium");
  });
  it("reports a confirmed free subscription separately from device registration", async () => {
    vi.mocked(api).mockImplementation(
      async (path) => (path === "/me" ? { product: "free" } : { devices: [] }) as never,
    );
    expect((await checkSpotifyConnection(snapshot)).recommendation).toContain("non-Premium");
  });
  it("sanitizes unauthorized API errors instead of copying upstream messages", async () => {
    vi.mocked(api).mockRejectedValue({ status: 401, message: "token=private-token" });
    const report = await checkSpotifyConnection(snapshot);
    expect(report.account.check).toBe("unauthorized");
    expect(report.recommendation).toContain("authorize again");
    expect(JSON.stringify(report)).not.toContain("private-token");
  });
  it("detects encrypted media blocked by the page's permissions policy", async () => {
    Object.defineProperty(document, "permissionsPolicy", {
      configurable: true,
      value: { allowsFeature: () => false },
    });
    const report = await checkSpotifyConnection(snapshot);
    expect(report.media.drm).toBe("blocked");
    expect(report.recommendation).toContain("Allow protected content");
    expect(requestMedia).not.toHaveBeenCalled();
  });
  it("detects unavailable Chrome DRM without confusing it with a Spotify API failure", async () => {
    requestMedia.mockRejectedValue(new DOMException("Unsupported key system", "NotSupportedError"));
    const report = await checkSpotifyConnection(snapshot);
    expect(report.media.drm).toBe("unavailable");
    expect(report.account.check).toBe("ok");
    expect(report.recommendation).toContain("protected audio");
  });
  it("reports forbidden playback permissions and missing SDK readiness separately", async () => {
    vi.mocked(api).mockImplementation(async (path) => {
      if (path === "/me/player/devices") throw { status: 403 };
      return { product: "premium" } as never;
    });
    const report = await checkSpotifyConnection({
      ...snapshot,
      stage: "failed",
      readyReceived: false,
    });
    expect(report.devices.check).toBe("forbidden");
    expect(report.recommendation).toContain("Reauthorize");
  });
  it("bounds the local DRM check so diagnosis cannot itself remain pending", async () => {
    vi.useFakeTimers();
    requestMedia.mockImplementation(() => new Promise(() => {}));
    const pending = checkSpotifyConnection(snapshot);
    await vi.advanceTimersByTimeAsync(4000);
    expect((await pending).media.drm).toBe("timed-out");
  });

  it("identifies a listed but inactive browser without assuming the unknown subscription is free", async () => {
    vi.mocked(api).mockImplementation(
      async (path) =>
        (path === "/me"
          ? {}
          : {
              devices: [
                {
                  id: snapshot.deviceId,
                  name: "Private browser",
                  is_active: false,
                  is_restricted: false,
                },
              ],
            }) as never,
    );
    const report = await checkSpotifyConnection(snapshot);
    expect(report.devices.currentDeviceListed).toBe(true);
    expect(report.devices.currentDeviceActive).toBe(false);
    expect(report.recommendation).toContain("device picker");
    expect(report.account.subscription).toBe("unreported");
    expect(JSON.stringify(report)).not.toContain(snapshot.deviceId);
    expect(JSON.stringify(report)).not.toContain("Private browser");
  });
});

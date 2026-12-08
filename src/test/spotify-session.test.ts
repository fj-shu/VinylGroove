import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as sp from "@/lib/spotify";
import { acquireSpotifyPlayer, resetSpotifySession } from "@/lib/spotify-session";

vi.mock("@/lib/spotify", () => ({
  loadSdk: vi.fn(async () => {}),
  getClientId: vi.fn(() => "app"),
  getAuthVersion: vi.fn(() => 0),
  getToken: vi.fn(async () => "fresh-token"),
}));

function nativePlayer(id: string) {
  const listeners = new Map<string, Set<(value: unknown) => void>>();
  const emit = (event: string, value: unknown) => {
    listeners.get(event)?.forEach((callback) => callback(value));
  };
  return {
    emit,
    connect: vi.fn(async () => {
      emit("ready", { device_id: id });
      return true;
    }),
    pause: vi.fn(async () => {}),
    disconnect: vi.fn(),
    resume: vi.fn(async () => {}),
    seek: vi.fn(async () => {}),
    activateElement: vi.fn(async () => {}),
    getCurrentState: vi.fn(async () => null),
    addListener: vi.fn((event: string, callback: (value: unknown) => void) => {
      const callbacks = listeners.get(event) ?? new Set();
      callbacks.add(callback);
      listeners.set(event, callbacks);
      return true;
    }),
    removeListener: vi.fn(
      (event: string, callback: (value: unknown) => void) =>
        listeners.get(event)?.delete(callback) ?? false,
    ),
  };
}

let instances: ReturnType<typeof nativePlayer>[];
let options: { getOAuthToken(callback: (token: string) => void): void };
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(sp.getAuthVersion).mockReturnValue(0);
  vi.mocked(sp.getToken).mockResolvedValue("fresh-token");
  instances = [];
  vi.stubGlobal("Spotify", {
    Player: vi.fn(function (config: typeof options) {
      options = config;
      const player = nativePlayer(`device-${instances.length}`);
      instances.push(player);
      return player;
    }),
  });
});
afterEach(() => {
  resetSpotifySession();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("Spotify device ownership across routes", () => {
  it("replays readiness for the next route without reconnecting or delivering old route events", async () => {
    const first = await acquireSpotifyPlayer();
    const oldReady = vi.fn();
    first.player.addListener("ready", oldReady);
    await first.player.connect();
    first.release();
    const next = await acquireSpotifyPlayer();
    const nextReady = vi.fn();
    next.player.addListener("ready", nextReady);
    await next.player.connect();
    expect(instances).toHaveLength(1);
    expect(instances[0]!.connect).toHaveBeenCalledTimes(1);
    expect(instances[0]!.pause).toHaveBeenCalledTimes(1);
    expect(instances[0]!.disconnect).not.toHaveBeenCalled();
    expect(oldReady).toHaveBeenCalledTimes(1);
    expect(nextReady).toHaveBeenCalledWith({ device_id: "device-0" });
    instances[0]!.emit("ready", { device_id: "device-0" });
    expect(oldReady).toHaveBeenCalledTimes(1);
    await expect(first.player.resume()).rejects.toThrow("session changed");
    next.release();
  });

  it("finishes the outgoing pause before giving the device to the incoming route", async () => {
    const first = await acquireSpotifyPlayer();
    await first.player.connect();
    let acknowledge!: () => void;
    instances[0]!.pause.mockImplementationOnce(
      () => new Promise<void>((resolve) => (acknowledge = resolve)),
    );
    first.release();
    const acquired = vi.fn();
    const pending = acquireSpotifyPlayer().then((lease) => {
      acquired();
      return lease;
    });
    await Promise.resolve();
    expect(acquired).not.toHaveBeenCalled();
    acknowledge();
    const next = await pending;
    await next.player.resume();
    expect(instances).toHaveLength(1);
    expect(instances[0]!.resume).toHaveBeenCalledTimes(1);
    next.release();
  });

  it("discards a device whose outgoing pause never acknowledges", async () => {
    vi.useFakeTimers();
    const first = await acquireSpotifyPlayer();
    await first.player.connect();
    instances[0]!.pause.mockImplementationOnce(() => new Promise(() => {}));
    first.release();
    const pending = acquireSpotifyPlayer();
    await vi.advanceTimersByTimeAsync(3000);
    const next = await pending;
    await next.player.connect();
    expect(instances).toHaveLength(2);
    expect(instances[0]!.disconnect).toHaveBeenCalledTimes(1);
    expect(instances[1]!.connect).toHaveBeenCalledTimes(1);
    next.release();
  });

  it("keeps token refresh alive after a route unmounts and stops callbacks after reset", async () => {
    const first = await acquireSpotifyPlayer();
    await first.player.connect();
    first.release();
    const receive = vi.fn();
    options.getOAuthToken(receive);
    await Promise.resolve();
    expect(receive).toHaveBeenCalledWith("fresh-token");
    resetSpotifySession();
    receive.mockClear();
    options.getOAuthToken(receive);
    await Promise.resolve();
    expect(receive).not.toHaveBeenCalled();
  });

  it("cancels a queued ready replay when its listener is removed", async () => {
    const first = await acquireSpotifyPlayer();
    await first.player.connect();
    const ready = vi.fn();
    first.player.addListener("ready", ready);
    first.player.removeListener("ready", ready);
    await Promise.resolve();
    expect(ready).not.toHaveBeenCalled();
    first.release();
  });

  it("releases an idle device after the route transition grace period", async () => {
    vi.useFakeTimers();
    const first = await acquireSpotifyPlayer();
    await first.player.connect();
    first.release();
    await vi.advanceTimersByTimeAsync(29999);
    expect(instances[0]!.disconnect).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(instances[0]!.disconnect).toHaveBeenCalledTimes(1);
  });

  it("creates a new device after the account authorization changes", async () => {
    const first = await acquireSpotifyPlayer();
    await first.player.connect();
    first.release();
    vi.mocked(sp.getAuthVersion).mockReturnValue(1);
    const next = await acquireSpotifyPlayer();
    expect(instances).toHaveLength(2);
    expect(instances[0]!.disconnect).toHaveBeenCalledTimes(1);
    next.release();
  });
});

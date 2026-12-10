import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, SpotifyApiError } from "@/lib/spotify";
import { SpotifyDeviceUnavailableError, withSpotifyDevice } from "@/lib/spotify-playback";

vi.mock("@/lib/spotify", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/spotify")>()),
  api: vi.fn(),
}));
const active = { devices: [{ id: "browser", is_active: true }] };
beforeEach(() => {
  vi.useFakeTimers();
  vi.mocked(api).mockReset();
});
afterEach(() => vi.useRealTimers());

describe("Spotify device activation", () => {
  it("waits through delayed Web API registration and never substitutes a different active device", async () => {
    const started = Date.now();
    let transferred = false;
    vi.mocked(api).mockImplementation(async (path) => {
      const registered = Date.now() - started >= 5000;
      if (path === "/me/player") {
        if (!registered) throw new SpotifyApiError(404, "Device not found");
        transferred = true;
        return undefined as never;
      }
      return (
        registered
          ? { devices: [{ id: "browser", is_active: transferred }] }
          : { devices: [{ id: "other-browser", is_active: true }] }
      ) as never;
    });
    const play = vi.fn(async () => {});
    const pending = withSpotifyDevice("browser", new AbortController().signal, play);
    await vi.advanceTimersByTimeAsync(2000);
    expect(play).not.toHaveBeenCalled();
    await vi.runAllTimersAsync();
    await pending;
    expect(play).toHaveBeenCalledTimes(1);
    for (const [path, options] of vi.mocked(api).mock.calls) {
      if (path === "/me/player")
        expect(JSON.parse(options!.body as string).device_ids).toEqual(["browser"]);
    }
  });
  it("uses an already active browser without transferring another session", async () => {
    vi.mocked(api).mockResolvedValue(active);
    const play = vi.fn(async () => {});
    await withSpotifyDevice("browser", new AbortController().signal, play);
    expect(play).toHaveBeenCalledWith(false);
    expect(api).toHaveBeenCalledTimes(1);
  });

  it("transfers to the browser and confirms activation before issuing player commands", async () => {
    const order: string[] = [];
    let transferred = false;
    vi.mocked(api).mockImplementation(async (path) => {
      if (path === "/me/player") {
        order.push("transfer");
        transferred = true;
        return undefined as never;
      }
      order.push("devices");
      return { devices: [{ id: "browser", is_active: transferred }] } as never;
    });
    const play = vi.fn(async () => {
      order.push("play");
    });
    const pending = withSpotifyDevice("browser", new AbortController().signal, play);
    await vi.advanceTimersByTimeAsync(0);
    expect(play).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(400);
    await pending;
    expect(order).toEqual(["devices", "transfer", "devices", "play"]);
    expect(api).toHaveBeenCalledWith(
      "/me/player",
      expect.objectContaining({
        body: JSON.stringify({ device_ids: ["browser"], play: false }),
        responseType: "empty",
      }),
    );
  });

  it("waits for a newly registered device after a transient transfer 404", async () => {
    let transfers = 0;
    vi.mocked(api).mockImplementation(async (path) => {
      if (path === "/me/player") {
        if (++transfers === 1) throw new SpotifyApiError(404, "Device not found");
        return undefined as never;
      }
      return (transfers >= 2 ? active : { devices: [] }) as never;
    });
    const play = vi.fn(async () => {});
    const pending = withSpotifyDevice("browser", new AbortController().signal, play);
    await vi.runAllTimersAsync();
    await pending;
    expect(transfers).toBe(2);
    expect(play).toHaveBeenCalledTimes(1);
  });

  it.each([500, 502, 503, 504])(
    "backs off and recovers a temporary HTTP %i transfer failure",
    async (status) => {
      let transfers = 0;
      vi.mocked(api).mockImplementation(async (path) => {
        if (path === "/me/player") {
          if (++transfers === 1) throw new SpotifyApiError(status, "Server error");
          return undefined as never;
        }
        return (
          transfers >= 2 ? active : { devices: [{ id: "browser", is_active: false }] }
        ) as never;
      });
      const play = vi.fn(async () => {});
      const pending = withSpotifyDevice("browser", new AbortController().signal, play);
      await vi.advanceTimersByTimeAsync(999);
      expect(transfers).toBe(1);
      expect(play).not.toHaveBeenCalled();
      await vi.runAllTimersAsync();
      await pending;
      expect(transfers).toBe(2);
      expect(play).toHaveBeenCalledExactlyOnceWith(false);
    },
  );

  it("confirms a transfer that took effect despite a 500 response without transferring again", async () => {
    let transferred = false;
    vi.mocked(api).mockImplementation(async (path) => {
      if (path === "/me/player") {
        transferred = true;
        throw new SpotifyApiError(500, "Server error");
      }
      return (transferred ? active : { devices: [] }) as never;
    });
    const play = vi.fn(async () => {});
    const pending = withSpotifyDevice("browser", new AbortController().signal, play);
    await vi.runAllTimersAsync();
    await pending;
    expect(vi.mocked(api).mock.calls.map(([path]) => path)).toEqual([
      "/me/player/devices",
      "/me/player",
      "/me/player/devices",
    ]);
    expect(play).toHaveBeenCalledExactlyOnceWith(false);
  });

  it("recovers a device-list server failure without transferring an already active browser", async () => {
    vi.mocked(api)
      .mockRejectedValueOnce(new SpotifyApiError(503, "Server error"))
      .mockResolvedValue(active);
    const play = vi.fn(async () => {});
    const pending = withSpotifyDevice("browser", new AbortController().signal, play);
    await vi.runAllTimersAsync();
    await pending;
    expect(vi.mocked(api).mock.calls.map(([path]) => path)).toEqual([
      "/me/player/devices",
      "/me/player/devices",
    ]);
    expect(play).toHaveBeenCalledTimes(1);
  });

  it("preserves a persistent server error after two retries and never issues playback commands", async () => {
    const error = new SpotifyApiError(500, "Server error");
    const transferTimes: number[] = [];
    const start = Date.now();
    vi.mocked(api).mockImplementation(async (path) => {
      if (path === "/me/player") {
        transferTimes.push(Date.now() - start);
        throw error;
      }
      return { devices: [] } as never;
    });
    const play = vi.fn(async () => {});
    const pending = withSpotifyDevice("browser", new AbortController().signal, play);
    const rejected = expect(pending).rejects.toBe(error);
    await vi.runAllTimersAsync();
    await rejected;
    expect(transferTimes).toEqual([0, 1000, 3000]);
    expect(play).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("cancels server-error backoff when the connection changes", async () => {
    const controller = new AbortController();
    vi.mocked(api).mockImplementation(async (path) => {
      if (path === "/me/player") throw new SpotifyApiError(500, "Server error");
      return { devices: [] } as never;
    });
    const play = vi.fn(async () => {});
    const pending = withSpotifyDevice("browser", controller.signal, play);
    const rejected = expect(pending).rejects.toMatchObject({ name: "AbortError" });
    await vi.advanceTimersByTimeAsync(0);
    controller.abort();
    await rejected;
    await vi.runAllTimersAsync();
    expect(api).toHaveBeenCalledTimes(2);
    expect(play).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each([401, 403, 429])("does not retry HTTP %i activation errors", async (status) => {
    const error = new SpotifyApiError(status, "Access or quota error");
    vi.mocked(api).mockImplementation(async (path) => {
      if (path === "/me/player") throw error;
      return { devices: [] } as never;
    });
    const play = vi.fn(async () => {});
    await expect(withSpotifyDevice("browser", new AbortController().signal, play)).rejects.toBe(
      error,
    );
    expect(api).toHaveBeenCalledTimes(2);
    expect(play).not.toHaveBeenCalled();
  });

  it("stops after bounded registration attempts when the SDK device has expired", async () => {
    vi.mocked(api).mockImplementation(async (path) => {
      if (path === "/me/player") throw new SpotifyApiError(404, "Device not found");
      return { devices: [] } as never;
    });
    const play = vi.fn(async () => {});
    const pending = withSpotifyDevice("browser", new AbortController().signal, play);
    const rejected = expect(pending).rejects.toBeInstanceOf(SpotifyDeviceUnavailableError);
    await vi.runAllTimersAsync();
    await rejected;
    expect(api).toHaveBeenCalledTimes(16);
    expect(play).not.toHaveBeenCalled();
  });

  it("recovers a player-command 404 by transferring again before one retry", async () => {
    vi.mocked(api).mockResolvedValue(active);
    const play = vi
      .fn(async () => {})
      .mockRejectedValueOnce(new SpotifyApiError(404, "Device not found"));
    const pending = withSpotifyDevice("browser", new AbortController().signal, play);
    await vi.runAllTimersAsync();
    await pending;
    expect(play.mock.calls).toEqual([[false], [true]]);
    expect(vi.mocked(api).mock.calls.filter(([path]) => path === "/me/player")).toHaveLength(1);
  });

  it("distinguishes an accepted transfer that never becomes active from a missing device", async () => {
    vi.mocked(api).mockImplementation(
      async (path) =>
        (path === "/me/player"
          ? undefined
          : { devices: [{ id: "browser", is_active: false }] }) as never,
    );
    const play = vi.fn(async () => {});
    const pending = withSpotifyDevice("browser", new AbortController().signal, play);
    const rejected = expect(pending).rejects.toMatchObject({
      activation: {
        reason: "not-active",
        attempts: 8,
        transferAccepted: true,
        targetListed: true,
        targetActive: false,
      },
    });
    await vi.runAllTimersAsync();
    await rejected;
    expect(play).not.toHaveBeenCalled();
  });

  it("reports restricted devices without attempting transfer or playback", async () => {
    vi.mocked(api).mockResolvedValue({
      devices: [{ id: "browser", is_active: true, is_restricted: true }],
    } as never);
    const play = vi.fn(async () => {});
    await expect(
      withSpotifyDevice("browser", new AbortController().signal, play),
    ).rejects.toMatchObject({
      activation: { reason: "restricted", attempts: 1, transferAccepted: false },
    });
    expect(api).toHaveBeenCalledTimes(1);
    expect(play).not.toHaveBeenCalled();
  });

  it("reports a reconnect action after a second command 404", async () => {
    vi.mocked(api).mockResolvedValue(active);
    const play = vi
      .fn(async () => {})
      .mockRejectedValue(new SpotifyApiError(404, "Device not found"));
    const pending = withSpotifyDevice("browser", new AbortController().signal, play);
    const rejected = expect(pending).rejects.toThrow("Reconnect turntable");
    await vi.runAllTimersAsync();
    await rejected;
    expect(play).toHaveBeenCalledTimes(2);
  });

  it.each([401, 403, 429, 500, 502, 503, 504])(
    "preserves HTTP %i errors without repeating player commands",
    async (status) => {
      vi.mocked(api).mockResolvedValue(active);
      const error = new SpotifyApiError(status, "Account or quota error");
      const play = vi.fn(async () => {}).mockRejectedValue(error);
      await expect(withSpotifyDevice("browser", new AbortController().signal, play)).rejects.toBe(
        error,
      );
      expect(api).toHaveBeenCalledTimes(1);
      expect(play).toHaveBeenCalledTimes(1);
    },
  );

  it("cancels registration and pending playback when the SDK connection changes", async () => {
    vi.mocked(api).mockResolvedValue({ devices: [] });
    const controller = new AbortController();
    const play = vi.fn(async () => {});
    const pending = withSpotifyDevice("browser", controller.signal, play);
    const rejected = expect(pending).rejects.toMatchObject({ name: "AbortError" });
    await vi.advanceTimersByTimeAsync(0);
    controller.abort();
    await rejected;
    await vi.runAllTimersAsync();
    expect(play).not.toHaveBeenCalled();
    expect(api).toHaveBeenCalledTimes(2);
  });
});

import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SpotifyRecordPlayer } from "@/components/SpotifyRecordPlayer";
import { api, type PlaybackState, type SpotifyPlayer } from "@/lib/spotify";
import type { SpotifyAlbum, SpotifyTrack } from "@/lib/spotify-record";

vi.mock("@/lib/spotify", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/spotify")>()),
  api: vi.fn(),
}));

const tracks: SpotifyTrack[] = Array.from({ length: 4 }, (_, i) => ({
  id: `${i + 1}`,
  uri: `spotify:track:${i + 1}`,
  name: `Song ${i + 1}`,
  duration_ms: 120000,
}));
const album: SpotifyAlbum = {
  id: "album",
  uri: "spotify:album:album",
  name: "Test Album",
  artists: [{ name: "Test Artist" }],
  images: [{ url: "/cover.jpg" }],
  release_date: "2026-01-01",
  label: "Test Label",
  tracks,
};

function mockPlayer() {
  let state: PlaybackState | null = null;
  const listeners = new Set<(value: PlaybackState | null) => void>();
  const emit = (next: PlaybackState | null) => {
    state = next;
    listeners.forEach((listener) => listener(next));
  };
  const snapshot = (track: SpotifyTrack, position: number, paused = false): PlaybackState => ({
    paused,
    position,
    duration: track.duration_ms,
    track_window: { current_track: track },
  });
  const player = {
    connect: vi.fn(async () => true),
    disconnect: vi.fn(),
    activateElement: vi.fn(async () => {}),
    pause: vi.fn(async () => {
      if (state) emit({ ...state, paused: true });
    }),
    resume: vi.fn(async () => {
      if (state) emit({ ...state, paused: false });
    }),
    seek: vi.fn(async (position: number) => {
      if (state) emit({ ...state, position });
    }),
    getCurrentState: vi.fn(async () => state),
    addListener: vi.fn((_event: string, callback: (value: PlaybackState | null) => void) => {
      listeners.add(callback);
      return true;
    }),
    removeListener: vi.fn((_event: string, callback: (value: PlaybackState | null) => void) =>
      listeners.delete(callback),
    ),
  };
  vi.mocked(api).mockImplementation(async (path, init) => {
    if (path === "/me/player/devices")
      return { devices: [{ id: "device", is_active: true }] } as never;
    if (path.startsWith("/me/player/play?")) {
      const body = JSON.parse(init?.body as string) as { uris: string[]; position_ms: number };
      emit(
        snapshot(
          tracks.find((t) => t.uri === body.uris[0])!,
          body.position_ms,
        ),
      );
    }
    return undefined as never;
  });
  return { player, emit, snapshot, sdk: player as unknown as SpotifyPlayer };
}

async function mount() {
  const mock = mockPlayer();
  const view = render(<SpotifyRecordPlayer album={album} player={mock.sdk} deviceId="device" />);
  await waitFor(() => expect(screen.getByRole("button", { name: "Lift needle" })).toBeEnabled());
  return { ...mock, ...view };
}

beforeEach(() => {
  vi.mocked(api).mockReset();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("Spotify vinyl controls", () => {
  it("places collection immediately after Next without changing playback", async () => {
    const mock = await mount();
    expect(screen.getByRole("button", { name: "Next" }).nextElementSibling).toBe(
      screen.getByRole("button", { name: "Add to collection" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Add to collection" }));
    expect(screen.getByRole("heading", { name: "Add to a box" })).toBeInTheDocument();
    expect(mock.player.pause).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Lift needle" })).toBeEnabled();
  });
  it.each(["audio activation", "pause", "seek"])(
    "recovers from a stalled SDK %s command",
    async (action) => {
      const mock = mockPlayer();
      const unavailable = vi.fn();
      render(
        <SpotifyRecordPlayer
          album={album}
          player={mock.sdk}
          deviceId="device"
          autoPlay={false}
          onDeviceUnavailable={unavailable}
        />,
      );
      if (action !== "audio activation") {
        fireEvent.click(screen.getByRole("button", { name: "Drop needle" }));
        await waitFor(() =>
          expect(screen.getByRole("button", { name: "Lift needle" })).toBeEnabled(),
        );
      }
      vi.useFakeTimers();
      if (action === "audio activation") {
        mock.player.activateElement.mockImplementation(() => new Promise(() => {}));
        fireEvent.click(screen.getByRole("button", { name: "Drop needle" }));
      } else if (action === "pause") {
        mock.player.pause.mockImplementation(() => new Promise(() => {}));
        fireEvent.click(screen.getByRole("button", { name: "Lift needle" }));
      } else {
        mock.player.seek.mockImplementation(() => new Promise(() => {}));
        fireEvent.click(
          within(screen.getByRole("list", { name: "Side A tracks" })).getByRole("button", {
            name: /Song 1/,
          }),
        );
      }
      await act(async () => vi.advanceTimersByTimeAsync(8000));
      expect(screen.getByRole("alert")).toHaveTextContent(`${action} timed out`);
      expect(unavailable).toHaveBeenCalledWith(expect.stringContaining("Reconnect turntable"));
    },
  );
  it("starts an ordered side queue and uses SDK time rather than demo speed", async () => {
    const mock = await mount();
    const play = vi.mocked(api).mock.calls.find(([path]) => path.startsWith("/me/player/play?"));
    expect(JSON.parse(play![1]!.body as string)).toEqual({
      uris: ["spotify:track:1", "spotify:track:2"],
      position_ms: 0,
    });
    expect(api).toHaveBeenCalledWith("/me/player/shuffle?state=false&device_id=device", {
      method: "PUT",
      responseType: "empty",
      signal: expect.any(AbortSignal),
    });
    act(() => mock.emit(mock.snapshot(tracks[1]!, 30000)));
    expect(screen.getByRole("slider")).toHaveAttribute("aria-valuenow", "63");
    expect(screen.getByText("2:30 / 4:00 · Side A")).toBeInTheDocument();
  });

  it("lifts to pause and drops to resume at the actual position", async () => {
    const mock = await mount();
    act(() => mock.emit(mock.snapshot(tracks[0]!, 45000)));
    fireEvent.click(screen.getByRole("button", { name: "Lift needle" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Drop needle" })).toBeEnabled());
    expect(screen.getByRole("slider")).toHaveAttribute("aria-valuetext", "Needle up");
    fireEvent.click(screen.getByRole("button", { name: "Drop needle" }));
    await waitFor(() => expect(mock.player.seek).toHaveBeenCalledWith(45000));
    expect(mock.player.resume).toHaveBeenCalled();
  });

  it("flips to side B paused and plays only B tracks when the needle is dropped", async () => {
    const mock = await mount();
    fireEvent.click(screen.getByRole("button", { name: "Flip to side B" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Drop needle" })).toBeEnabled(), {
      timeout: 2000,
    });
    expect(mock.player.pause).toHaveBeenCalled();
    const list = screen.getByRole("list", { name: "Side B tracks" });
    expect(within(list).getByRole("button", { name: /Song 3/ })).toBeInTheDocument();
    expect(
      vi.mocked(api).mock.calls.filter(([path]) => path.startsWith("/me/player/play?")),
    ).toHaveLength(1);
    fireEvent.click(within(list).getByRole("button", { name: /Song 4/ }));
    await waitFor(() =>
      expect(api).toHaveBeenLastCalledWith("/me/player/play?device_id=device", {
        method: "PUT",
        responseType: "empty",
        signal: expect.any(AbortSignal),
        body: JSON.stringify({ uris: ["spotify:track:4"], position_ms: 0 }),
      }),
    );
  });

  it("supports keyboard needle seeking across tracks and sleeve flipping", async () => {
    await mount();
    fireEvent.keyDown(screen.getByRole("slider"), { key: "End" });
    await waitFor(() =>
      expect(api).toHaveBeenLastCalledWith("/me/player/play?device_id=device", {
        method: "PUT",
        responseType: "empty",
        signal: expect.any(AbortSignal),
        body: JSON.stringify({ uris: ["spotify:track:2"], position_ms: 119999 }),
      }),
    );
    const sleeve = screen.getByRole("button", { name: "Flip sleeve" });
    expect(sleeve).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(sleeve);
    expect(sleeve).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("SIDE B")).toBeVisible();
  });

  it("returns a flipped side to its beginning instead of resuming a stale track", async () => {
    const mock = await mount();
    act(() => mock.emit(mock.snapshot(tracks[1]!, 45000)));
    fireEvent.click(screen.getByRole("button", { name: "Flip to side B" }));
    await waitFor(
      () => expect(screen.getByRole("button", { name: "Flip to side A" })).toBeEnabled(),
      { timeout: 2000 },
    );
    fireEvent.click(screen.getByRole("button", { name: "Flip to side A" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Drop needle" })).toBeEnabled(), {
      timeout: 2000,
    });
    expect(screen.getByText("0:00 / 4:00 · Side A")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Drop needle" }));
    await waitFor(() =>
      expect(api).toHaveBeenLastCalledWith("/me/player/play?device_id=device", {
        method: "PUT",
        responseType: "empty",
        signal: expect.any(AbortSignal),
        body: JSON.stringify({ uris: ["spotify:track:1", "spotify:track:2"], position_ms: 0 }),
      }),
    );
  });

  it("keeps a one-track release on side A", async () => {
    const mock = mockPlayer();
    render(
      <SpotifyRecordPlayer
        album={{ ...album, tracks: [tracks[0]!] }}
        player={mock.sdk}
        deviceId="device"
      />,
    );
    await waitFor(() => expect(screen.getByRole("button", { name: "Lift needle" })).toBeEnabled());
    expect(screen.getByRole("button", { name: "Flip to side B" })).toBeDisabled();
    expect(
      within(screen.getByRole("list", { name: "Side A tracks" })).getAllByRole("button"),
    ).toHaveLength(1);
  });

  it("pauses at the side boundary rather than automatically starting side B", async () => {
    const mock = await mount();
    act(() => mock.emit(mock.snapshot(tracks[2]!, 0)));
    await waitFor(() => expect(mock.player.pause).toHaveBeenCalled());
    expect(screen.getByText("End of side")).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "Side A tracks" })).toBeInTheDocument();
    expect(screen.getByText("4:00 / 4:00 · Side A")).toBeInTheDocument();
  });

  it("reports playback errors and allows retry", async () => {
    await mount();
    vi.mocked(api).mockRejectedValueOnce(new Error("Spotify unavailable"));
    fireEvent.click(
      within(screen.getByRole("list", { name: "Side A tracks" })).getByRole("button", {
        name: /Song 2/,
      }),
    );
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Spotify unavailable"));
    expect(
      within(screen.getByRole("list", { name: "Side A tracks" })).getByRole("button", {
        name: /Song 2/,
      }),
    ).toBeEnabled();
  });

  it("cleans up SDK listeners when changing albums", async () => {
    const mock = await mount();
    mock.unmount();
    expect(mock.player.removeListener).toHaveBeenCalledWith(
      "player_state_changed",
      expect.any(Function),
    );
  });

  it("keeps a newer SDK event when an older position poll resolves late", async () => {
    const mock = mockPlayer();
    let resolvePoll!: (snapshot: PlaybackState | null) => void;
    mock.player.getCurrentState.mockReturnValueOnce(
      new Promise((resolve) => {
        resolvePoll = resolve;
      }),
    );
    render(<SpotifyRecordPlayer album={album} player={mock.sdk} deviceId="device" />);
    await waitFor(() => expect(screen.getByRole("button", { name: "Lift needle" })).toBeEnabled());
    act(() => mock.emit(mock.snapshot(tracks[1]!, 30000)));
    await act(async () => {
      resolvePoll(mock.snapshot(tracks[0]!, 0, true));
    });
    expect(screen.getByText("2:30 / 4:00 · Side A")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Lift needle" })).toBeEnabled();
  });

  it("can restart a paused final track without mistaking the seek for the end of a side", async () => {
    const mock = await mount();
    act(() => mock.emit(mock.snapshot(tracks[1]!, 119000)));
    fireEvent.click(screen.getByRole("button", { name: "Lift needle" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Drop needle" })).toBeEnabled());
    fireEvent.click(
      within(screen.getByRole("list", { name: "Side A tracks" })).getByRole("button", {
        name: /Song 2/,
      }),
    );
    await waitFor(() => expect(mock.player.seek).toHaveBeenCalledWith(0));
    await waitFor(() => expect(screen.getByRole("button", { name: "Lift needle" })).toBeEnabled());
    expect(screen.queryByText("End of side")).not.toBeInTheDocument();
  });
});

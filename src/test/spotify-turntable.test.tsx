import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SpotifyTurntable } from "@/components/SpotifyTurntable";
import { getRecord } from "@/lib/records";
import { getSpotifyAlbum, type SpotifyAlbum } from "@/lib/spotify-record";
import { linkSpotifyAlbum, linkedSpotifyAlbum } from "@/lib/spotify-catalog";
import * as sp from "@/lib/spotify";
import { stubBrowserStorage } from "./browser-storage";

vi.mock("@/lib/spotify", () => ({
  getClientId: vi.fn(() => "a".repeat(32)),
  redirectUri: () => "http://127.0.0.1:5173/spotify",
  getToken: vi.fn(),
  loadSdk: vi.fn(),
  api: vi.fn(),
  logout: vi.fn(),
  setClientId: vi.fn(),
  login: vi.fn(),
  completeLogin: vi.fn(),
  spotifyEnvironmentIssue: vi.fn(),
  localSpotifyUrl: vi.fn(),
}));
vi.mock("@/lib/spotify-record", () => ({ getSpotifyAlbum: vi.fn() }));
vi.mock("@/components/SpotifyRecordPlayer", () => ({
  SpotifyRecordPlayer: ({ album, autoPlay }: { album: SpotifyAlbum; autoPlay: boolean }) => (
    <div aria-label="Loaded Spotify album">
      {album.name} · {autoPlay ? "started" : "waiting for needle"}
    </div>
  ),
}));

const id = "a".repeat(22);
const record = getRecord("dragongroove.blonde");
const selected: SpotifyAlbum = {
  id,
  uri: `spotify:album:${id}`,
  name: "Blonde",
  artists: [{ name: "Frank Ocean" }],
  images: [],
  release_date: "2016-08-20",
  total_tracks: 17,
  tracks: [{ id: "track", uri: "spotify:track:track", name: "Nikes", duration_ms: 300000 }],
};
let player: {
  connect: ReturnType<typeof vi.fn>;
  pause: ReturnType<typeof vi.fn>;
  disconnect: ReturnType<typeof vi.fn>;
  activateElement: ReturnType<typeof vi.fn>;
  addListener: ReturnType<typeof vi.fn>;
};
let listeners: Map<string, (value: unknown) => void>;

beforeEach(() => {
  vi.clearAllMocks();
  stubBrowserStorage();
  vi.mocked(sp.spotifyEnvironmentIssue).mockReturnValue(null);
  vi.mocked(sp.localSpotifyUrl).mockReturnValue("http://127.0.0.1:5173/spotify");
  listeners = new Map<string, (value: unknown) => void>();
  player = {
    connect: vi.fn(async () => {
      listeners.get("ready")?.({ device_id: "mock-device" });
      return true;
    }),
    pause: vi.fn(async () => {}),
    disconnect: vi.fn(),
    activateElement: vi.fn(async () => {}),
    addListener: vi.fn((event: string, callback: (value: unknown) => void) => {
      listeners.set(event, callback);
      return true;
    }),
  };
  vi.stubGlobal("Spotify", {
    Player: vi.fn(function () {
      return player;
    }),
  });
  vi.mocked(sp.getToken).mockResolvedValue("mock-token");
  vi.mocked(sp.loadSdk).mockResolvedValue();
  vi.mocked(sp.login).mockResolvedValue();
  vi.mocked(sp.api).mockResolvedValue({ albums: { items: [selected], next: null } });
  vi.mocked(getSpotifyAlbum).mockResolvedValue(selected);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("Catalog Spotify playback", () => {
  it("switches collected albums on the existing device without loading the old edition again", async () => {
    const nextRecord = getRecord("dragongroove.tony-bennett-bill-evans-expanded");
    const nextId = "b".repeat(22);
    const nextAlbum = { ...selected, id: nextId, name: "Tony Bennett and Bill Evans" };
    linkSpotifyAlbum(record.id, id);
    linkSpotifyAlbum(nextRecord.id, nextId);
    vi.mocked(getSpotifyAlbum).mockImplementation(async (albumId) =>
      albumId === nextId ? nextAlbum : selected,
    );
    const view = render(<SpotifyTurntable record={record} />);
    await screen.findByLabelText("Loaded Spotify album");
    view.rerender(<SpotifyTurntable record={nextRecord} />);
    await waitFor(() =>
      expect(screen.getByLabelText("Loaded Spotify album")).toHaveTextContent(nextAlbum.name),
    );
    expect(getSpotifyAlbum).toHaveBeenCalledTimes(2);
    expect(vi.mocked(getSpotifyAlbum).mock.calls.map(([albumId]) => albumId)).toEqual([id, nextId]);
    expect(player.connect).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("textbox", { name: /Search albums/ })).toHaveValue(
      `${nextRecord.artist} ${nextRecord.title}`,
    );
    expect(player.activateElement).not.toHaveBeenCalled();
  });

  it("clears the previous album when the next collected record has no Spotify link", async () => {
    linkSpotifyAlbum(record.id, id);
    const view = render(<SpotifyTurntable record={record} />);
    await screen.findByLabelText("Loaded Spotify album");
    const nextRecord = getRecord("dragongroove.tony-bennett-bill-evans-expanded");
    view.rerender(<SpotifyTurntable record={nextRecord} />);
    await waitFor(() =>
      expect(screen.queryByLabelText("Loaded Spotify album")).not.toBeInTheDocument(),
    );
    expect(screen.getByText(/Find this album below/)).toBeInTheDocument();
    expect(player.pause).toHaveBeenCalledTimes(1);
    expect(player.connect).toHaveBeenCalledTimes(1);
  });

  it("offers reconnection when the previous album cannot be paused during a switch", async () => {
    linkSpotifyAlbum(record.id, id);
    const nextRecord = getRecord("dragongroove.tony-bennett-bill-evans-expanded");
    const nextId = "b".repeat(22);
    linkSpotifyAlbum(nextRecord.id, nextId);
    vi.mocked(getSpotifyAlbum).mockImplementation(async (albumId) => ({
      ...selected,
      id: albumId,
      name: albumId === nextId ? "Tony Bennett" : "Blonde",
    }));
    const view = render(<SpotifyTurntable record={record} />);
    await screen.findByLabelText("Loaded Spotify album");
    vi.useFakeTimers();
    player.pause.mockImplementationOnce(() => new Promise(() => {}));
    view.rerender(<SpotifyTurntable record={nextRecord} />);
    await act(async () => vi.advanceTimersByTimeAsync(3000));
    expect(screen.getByRole("alert")).toHaveTextContent(/previous album could not be paused/i);
    fireEvent.click(screen.getByRole("button", { name: "Reconnect turntable" }));
    await act(async () => {});
    expect(screen.getByLabelText("Loaded Spotify album")).toHaveTextContent("Tony Bennett");
  });
  it("loads a saved album while the Spotify device is still connecting", async () => {
    linkSpotifyAlbum(record.id, id);
    player.connect.mockImplementation(() => new Promise(() => {}));
    render(<SpotifyTurntable record={record} />);
    await waitFor(() => expect(getSpotifyAlbum).toHaveBeenCalledWith(id, expect.anything()));
    expect(screen.queryByLabelText("Loaded Spotify album")).not.toBeInTheDocument();
    await act(async () => listeners.get("ready")?.({ device_id: "late-device" }));
    expect(await screen.findByLabelText("Loaded Spotify album")).toHaveTextContent(
      "waiting for needle",
    );
    expect(getSpotifyAlbum).toHaveBeenCalledTimes(1);
  });

  it("restores a saved album without waiting for an idle player's pause acknowledgement", async () => {
    linkSpotifyAlbum(record.id, id);
    player.pause.mockImplementation(() => new Promise(() => {}));
    render(<SpotifyTurntable record={record} />);
    expect(await screen.findByLabelText("Loaded Spotify album")).toHaveTextContent(
      "waiting for needle",
    );
    expect(player.pause).not.toHaveBeenCalled();
  });

  it("reports a stalled device connection and lets a new attempt recover", async () => {
    vi.useFakeTimers();
    player.connect.mockImplementationOnce(() => new Promise(() => {}));
    render(<SpotifyTurntable record={record} />);
    await act(async () => {});
    await act(async () => vi.advanceTimersByTimeAsync(20000));
    expect(screen.getByRole("alert")).toHaveTextContent(/timed out/i);
    expect(player.disconnect).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Reconnect turntable" }));
    await act(async () => {});
    expect(screen.getByRole("status")).toHaveTextContent(/Spotify connected/);
  });
  it("stops showing a waiting message after a loaded album's device connection fails", async () => {
    linkSpotifyAlbum(record.id, id);
    vi.useFakeTimers();
    player.connect.mockImplementation(() => new Promise(() => {}));
    render(<SpotifyTurntable record={record} />);
    await act(async () => {});
    expect(
      screen.getByText("Your album is loaded. Waiting for the Spotify playback device."),
    ).toBeInTheDocument();
    await act(async () => vi.advanceTimersByTimeAsync(20000));
    expect(
      screen.queryByText("Your album is loaded. Waiting for the Spotify playback device."),
    ).not.toBeInTheDocument();
    expect(screen.getByText(/playback device could not connect/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Check connection" })).toBeEnabled();
    expect(screen.getByRole("link", { name: /Open album in Spotify/ })).toHaveAttribute(
      "href",
      `https://open.spotify.com/album/${id}`,
    );
  });
  it("disconnects an expired SDK session even if its pause acknowledgement never arrives", async () => {
    player.pause.mockImplementation(() => new Promise(() => {}));
    const view = render(<SpotifyTurntable />);
    await screen.findByText(/Spotify connected/);
    view.unmount();
    expect(player.pause).toHaveBeenCalled();
    expect(player.disconnect).toHaveBeenCalledTimes(1);
  });

  it("blocks login on HTTP network addresses and offers a local URL before loading any Spotify services", async () => {
    vi.mocked(sp.spotifyEnvironmentIssue).mockReturnValue(
      "Spotify login requires HTTPS when accessed over a network.",
    );
    vi.mocked(sp.localSpotifyUrl).mockReturnValue("http://127.0.0.1:8080/spotify");
    render(<SpotifyTurntable record={record} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("requires HTTPS");
    expect(screen.getByRole("link", { name: "http://127.0.0.1:8080/spotify" })).toHaveAttribute(
      "href",
      "http://127.0.0.1:8080/spotify",
    );
    const button = screen.getByRole("button", { name: "Connect Spotify" });
    expect(button).toBeDisabled();
    fireEvent.submit(button.closest("form")!);
    expect(sp.login).not.toHaveBeenCalled();
    expect(sp.getToken).not.toHaveBeenCalled();
    expect(sp.loadSdk).not.toHaveBeenCalled();
    expect(sp.setClientId).not.toHaveBeenCalled();
    expect(screen.queryByText("App owner setup")).not.toBeInTheDocument();
  });

  it("connects with a return destination preserving the selected record", async () => {
    vi.mocked(sp.getToken).mockResolvedValue(null);
    render(<SpotifyTurntable record={record} />);
    fireEvent.click(await screen.findByRole("button", { name: "Connect Spotify" }));
    expect(sp.login).toHaveBeenCalledWith("/play?record=dragongroove.blonde&source=spotify");
    expect(sp.loadSdk).not.toHaveBeenCalled();
  });

  it("requires an explicit edition choice before remembering or starting an album", async () => {
    render(<SpotifyTurntable record={record} />);
    await screen.findByText(/Spotify connected/);
    expect(screen.getByRole("textbox", { name: /Search albums/ })).toHaveValue(
      "Frank Ocean Blonde",
    );
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    const edition = await screen.findByRole("button", { name: /Use this edition/ });
    expect(getSpotifyAlbum).not.toHaveBeenCalled();
    expect(linkedSpotifyAlbum(record.id)).toBeNull();
    fireEvent.click(edition);
    await screen.findByLabelText("Loaded Spotify album");
    expect(linkedSpotifyAlbum(record.id)).toBe(id);
    expect(screen.getByLabelText("Loaded Spotify album")).toHaveTextContent("started");
    expect(player.activateElement).toHaveBeenCalled();
  });

  it("restores a saved edition without auto-playing, and releases the SDK on exit", async () => {
    linkSpotifyAlbum(record.id, id);
    const view = render(<SpotifyTurntable record={record} />);
    expect(await screen.findByLabelText("Loaded Spotify album")).toHaveTextContent(
      "waiting for needle",
    );
    expect(sp.api).not.toHaveBeenCalled();
    expect(player.activateElement).not.toHaveBeenCalled();
    view.unmount();
    await waitFor(() => expect(player.disconnect).toHaveBeenCalledTimes(1));
    expect(player.pause).toHaveBeenCalled();
  });

  it("does not save a mapping when the chosen edition cannot be loaded", async () => {
    vi.mocked(getSpotifyAlbum).mockRejectedValue(
      new Error("This edition is unavailable in your region."),
    );
    render(<SpotifyTurntable record={record} />);
    await screen.findByText(/Spotify connected/);
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    fireEvent.click(await screen.findByRole("button", { name: /Use this edition/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent("unavailable in your region");
    expect(linkedSpotifyAlbum(record.id)).toBeNull();
    expect(screen.queryByLabelText("Loaded Spotify album")).not.toBeInTheDocument();
  });
});

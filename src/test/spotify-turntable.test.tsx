import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SpotifyBrowse, SpotifyTurntable } from "@/components/SpotifyTurntable";
import { getRecord } from "@/lib/records";
import { getSpotifyAlbum, type SpotifyAlbum } from "@/lib/spotify-record";
import { linkSpotifyAlbum, linkedSpotifyAlbum } from "@/lib/spotify-catalog";
import * as sp from "@/lib/spotify";
import { resetSpotifySession } from "@/lib/spotify-session";
import type { SpotifyActivationFailure } from "@/lib/spotify-playback";
import { stubBrowserStorage } from "./browser-storage";
import { savedSpotifyCollectionRecord } from "@/lib/spotify-collection";
import { useCollection } from "@/lib/collection";
import { useCatalogRecords } from "@/lib/catalog-client";

const { navigate } = vi.hoisted(() => ({ navigate: vi.fn(async () => {}) }));
vi.mock("@tanstack/react-router", () => ({ useNavigate: () => navigate }));

vi.mock("@/lib/collection", () => ({ useCollection: vi.fn() }));
vi.mock("@/lib/catalog-client", () => ({ useCatalogRecords: vi.fn() }));

vi.mock("@/lib/spotify", async (importOriginal) => ({
  SpotifyApiError: (await importOriginal<typeof import("@/lib/spotify")>()).SpotifyApiError,
  getClientId: vi.fn(() => "a".repeat(32)),
  getAuthVersion: vi.fn(() => 0),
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
vi.mock("@/lib/spotify-record", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/spotify-record")>()),
  getSpotifyAlbum: vi.fn(),
}));
vi.mock("@/components/SpotifyRecordPlayer", () => ({
  SpotifyRecordPlayer: ({
    album,
    autoPlay,
    onDeviceUnavailable,
  }: {
    album: SpotifyAlbum;
    autoPlay: boolean;
    onDeviceUnavailable?: (message: string, activation?: SpotifyActivationFailure) => void;
  }) => (
    <div aria-label="Loaded Spotify album">
      {album.name} · {autoPlay ? "started" : "waiting for needle"}
      <button onClick={() => onDeviceUnavailable?.("Device activation failed.")}>
        Simulate device failure
      </button>
      <button
        onClick={() =>
          onDeviceUnavailable?.("Device not listed.", {
            reason: "not-listed",
            attempts: 8,
            transferAccepted: false,
            targetListed: false,
            targetActive: null,
            lastHttpStatus: 404,
          })
        }
      >
        Simulate missing device
      </button>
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
  removeListener: ReturnType<typeof vi.fn>;
};
let listeners: Map<string, Set<(value: unknown) => void>>;
let constructPlayer: ReturnType<typeof vi.fn>;
const emit = (event: string, value: unknown) => {
  listeners.get(event)?.forEach((callback) => callback(value));
};

beforeEach(() => {
  vi.clearAllMocks();
  stubBrowserStorage();
  vi.mocked(useCollection).mockReturnValue({ boxes: [], ready: true });
  vi.mocked(useCatalogRecords).mockReturnValue({ records: new Map() } as ReturnType<
    typeof useCatalogRecords
  >);
  vi.mocked(sp.getClientId).mockReturnValue("a".repeat(32));
  vi.mocked(sp.spotifyEnvironmentIssue).mockReturnValue(null);
  vi.mocked(sp.localSpotifyUrl).mockReturnValue("http://127.0.0.1:5173/spotify");
  listeners = new Map();
  player = {
    connect: vi.fn(async () => {
      emit("ready", { device_id: "mock-device" });
      return true;
    }),
    pause: vi.fn(async () => {}),
    disconnect: vi.fn(),
    activateElement: vi.fn(async () => {}),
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
  constructPlayer = vi.fn(function () {
    return player;
  });
  vi.stubGlobal("Spotify", { Player: constructPlayer });
  vi.mocked(sp.getToken).mockResolvedValue("mock-token");
  vi.mocked(sp.loadSdk).mockResolvedValue();
  vi.mocked(sp.login).mockResolvedValue();
  vi.mocked(sp.api).mockResolvedValue({ albums: { items: [selected], next: null } });
  vi.mocked(getSpotifyAlbum).mockResolvedValue(selected);
});
afterEach(() => {
  cleanup();
  resetSpotifySession();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("Catalog Spotify playback", () => {
  it("offers an English access request for a forbidden album, preserving the selection for retry", async () => {
    vi.mocked(getSpotifyAlbum).mockRejectedValueOnce(
      new sp.SpotifyApiError(403, `Spotify GET /albums/${id} failed (HTTP 403).`),
    );
    render(<SpotifyBrowse />);
    await screen.findByText("Connected");
    fireEvent.change(screen.getByRole("textbox", { name: /Search albums/ }), {
      target: { value: "Frank Ocean Blonde" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    fireEvent.click(await screen.findByRole("button", { name: /Play album/ }));

    const dialog = await screen.findByRole("dialog", { name: "Request Spotify access" });
    expect(dialog).toHaveAccessibleDescription(
      "Due to Spotify SDK limitation, you need to be invited to use this app.",
    );
    expect(dialog).toHaveTextContent("We'll email you when access is ready.");
    fireEvent.click(within(dialog).getByRole("button", { name: "Email developer" }));
    const options = within(dialog).getByRole("region", { name: "Choose email app" });
    for (const [provider, host, subjectKey] of [
      ["Gmail", "mail.google.com", "su"],
      ["Outlook", "outlook.live.com", "subject"],
    ]) {
      const link = within(options).getByRole("link", { name: provider! });
      const destination = new URL(link.getAttribute("href")!);
      expect(destination.protocol).toBe("https:");
      expect(destination.hostname).toBe(host);
      expect(destination.searchParams.get("to")).toBe("fj.shu@outlook.com");
      if (provider === "Outlook")
        expect(destination.searchParams.get("prompt")).toBe("select_account");
      expect(destination.searchParams.get(subjectKey!)).toBe("VinylGroove Spotify Access Request");
      expect(destination.searchParams.get("body")).toContain("Spotify account email:");
      expect(destination.searchParams.get("body")).not.toMatch(/name\s*:/i);
      expect(link).toHaveAttribute("target", "_blank");
      expect(link.getAttribute("rel")).toContain("noopener");
    }
    const gmail = new URL(
      within(options).getByRole("link", { name: "Gmail" }).getAttribute("href")!,
    );
    expect(gmail.searchParams.get("body")).toBe(
      "Hi,\r\n\r\nI'd like to request Spotify playback access for VinylGroove.\r\n\r\nSpotify account email: [Enter the email linked to your Spotify account]\r\n\r\nThank you!",
    );
    expect(navigate).not.toHaveBeenCalled();
    expect(localStorage.getItem("vinylgroove.spotify.collection.v1")).toBeNull();
    fireEvent.click(within(dialog).getAllByRole("button", { name: "Close" })[0]!);
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() =>
      expect(screen.getByRole("textbox", { name: /Search albums/ })).toHaveFocus(),
    );
    expect(screen.getByRole("textbox", { name: /Search albums/ })).toHaveValue(
      "Frank Ocean Blonde",
    );
    fireEvent.click(screen.getByRole("button", { name: /Play album/ }));
    await waitFor(() => expect(navigate).toHaveBeenCalledOnce());
    expect(constructPlayer).not.toHaveBeenCalled();
    expect(sp.logout).not.toHaveBeenCalled();
  });

  it("offers access when restoring a saved edition is forbidden, keeping its link and device", async () => {
    linkSpotifyAlbum(record.id, id);
    vi.mocked(getSpotifyAlbum).mockRejectedValue(
      new sp.SpotifyApiError(403, "Album access forbidden."),
    );
    render(<SpotifyTurntable record={record} />);
    const dialog = await screen.findByRole("dialog", { name: "Request Spotify access" });
    fireEvent.click(within(dialog).getAllByRole("button", { name: "Close" })[0]!);
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(linkedSpotifyAlbum(record.id)).toBe(id);
    expect(screen.getByRole("button", { name: "Retry loading" })).toBeEnabled();
    expect(constructPlayer).toHaveBeenCalledOnce();
    expect(player.disconnect).not.toHaveBeenCalled();
  });

  it("offers access when automatic album search is forbidden", async () => {
    vi.mocked(sp.api).mockRejectedValue(new sp.SpotifyApiError(403, "Catalog access forbidden."));
    render(<SpotifyTurntable record={record} />);
    await screen.findByRole("dialog", { name: "Request Spotify access" });
    expect(linkedSpotifyAlbum(record.id)).toBeNull();
    expect(sp.logout).not.toHaveBeenCalled();
  });

  it.each(["Blonde", `https://open.spotify.com/album/${id}`])(
    "offers access when searching %s is forbidden",
    async (query) => {
      const error = new sp.SpotifyApiError(403, "Catalog access forbidden.");
      vi.mocked(sp.api).mockRejectedValue(error);
      vi.mocked(getSpotifyAlbum).mockRejectedValue(error);
      render(<SpotifyBrowse />);
      await screen.findByText("Connected");
      fireEvent.change(screen.getByRole("textbox", { name: /Search albums/ }), {
        target: { value: query },
      });
      fireEvent.click(screen.getByRole("button", { name: "Search" }));
      await screen.findByRole("dialog", { name: "Request Spotify access" });
      expect(constructPlayer).not.toHaveBeenCalled();
    },
  );

  it.each([401, 404, 429, 500])("keeps HTTP %i separate from access requests", async (status) => {
    vi.mocked(getSpotifyAlbum).mockRejectedValue(
      new sp.SpotifyApiError(status, `Album request failed (${status}).`),
    );
    linkSpotifyAlbum(record.id, id);
    render(<SpotifyTurntable record={record} />);
    expect(await screen.findByRole("alert")).toHaveTextContent(`Album request failed (${status}).`);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("does not open an access request for a canceled album response", async () => {
    let rejectAlbum!: (reason: unknown) => void;
    vi.mocked(getSpotifyAlbum).mockImplementationOnce(
      () => new Promise((_, reject) => (rejectAlbum = reject)),
    );
    linkSpotifyAlbum(record.id, id);
    const view = render(<SpotifyTurntable record={record} />);
    await waitFor(() => expect(getSpotifyAlbum).toHaveBeenCalledOnce());
    view.rerender(<SpotifyTurntable record={getRecord("dragongroove.monica")} />);
    await screen.findByRole("button", { name: /Use this edition/ });
    await act(async () => rejectAlbum(new sp.SpotifyApiError(403, "Canceled album forbidden.")));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("browses and opens the exact Spotify edition in Play without creating a device or auto-collecting", async () => {
    render(<SpotifyBrowse />);
    await screen.findByText("Connected");
    fireEvent.change(screen.getByRole("textbox", { name: /Search albums/ }), {
      target: { value: "Blonde" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    fireEvent.click(await screen.findByRole("button", { name: /Play album/ }));
    await waitFor(() =>
      expect(navigate).toHaveBeenCalledWith({
        to: "/play",
        search: { record: `spotify.${id}`, source: "spotify" },
      }),
    );
    expect(savedSpotifyCollectionRecord(`spotify.${id}`)?.catalog?.spotifyAlbumId).toBe(id);
    expect(localStorage.getItem("wax-universe-collection")).toBeNull();
    expect(constructPlayer).not.toHaveBeenCalled();
    expect(sp.loadSdk).not.toHaveBeenCalled();
    expect(player.activateElement).not.toHaveBeenCalled();
    expect(screen.queryByLabelText("Loaded Spotify album")).not.toBeInTheDocument();
  });

  it("restores the browser search input, results and pagination when returning from Play", async () => {
    vi.mocked(sp.api).mockResolvedValue({
      albums: { items: [selected], next: "https://api.spotify.com/v1/search?offset=10" },
    });
    const view = render(<SpotifyBrowse />);
    await screen.findByText("Connected");
    fireEvent.change(screen.getByRole("textbox", { name: /Search albums/ }), {
      target: { value: "Frank Ocean" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    await screen.findByRole("button", { name: /Play album/ });
    view.unmount();
    render(<SpotifyBrowse />);
    await screen.findByText("Connected");
    expect(screen.getByRole("textbox", { name: /Search albums/ })).toHaveValue("Frank Ocean");
    expect(screen.getByRole("button", { name: /Play album/ })).toBeEnabled();
    expect(screen.getByRole("button", { name: "More results" })).toBeInTheDocument();
    expect(sp.api).toHaveBeenCalledTimes(1);
    expect(constructPlayer).not.toHaveBeenCalled();
  });
  it("places recommendations after results and pagination, and searches the chosen cover without selecting a version", async () => {
    vi.mocked(useCollection).mockReturnValue({
      boxes: [{ id: "box", name: "Collection", recordIds: [record.id] }],
      ready: true,
    });
    vi.mocked(useCatalogRecords).mockReturnValue({
      records: new Map([[record.id, record]]),
    } as ReturnType<typeof useCatalogRecords>);
    vi.mocked(sp.api).mockResolvedValue({
      albums: { items: [selected], next: "https://api.spotify.com/v1/search?offset=10" },
    });
    render(<SpotifyBrowse />);
    await screen.findByText("Connected");
    fireEvent.click(await screen.findByRole("button", { name: "Search Blonde by Frank Ocean" }));
    expect(screen.getByRole("textbox", { name: /Search albums/ })).toHaveValue(
      "Frank Ocean Blonde",
    );
    await screen.findByRole("button", { name: /Play album/ });
    const recommendations = screen.getByRole("region", { name: "Recommended" });
    const results = screen.getByRole("region", { name: "Spotify album search results" });
    expect(
      results.compareDocumentPosition(recommendations) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      screen
        .getByRole("button", { name: "More results" })
        .compareDocumentPosition(recommendations) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(getSpotifyAlbum).not.toHaveBeenCalled();
    expect(screen.queryByLabelText("Loaded Spotify album")).not.toBeInTheDocument();
    expect(player.pause).not.toHaveBeenCalled();
  });
  it("automatically searches the selected record without choosing an edition", async () => {
    render(<SpotifyTurntable record={record} />);
    expect(await screen.findByRole("button", { name: /Use this edition/ })).toBeEnabled();
    expect(sp.api).toHaveBeenCalledWith(
      expect.stringContaining(
        new URLSearchParams({ q: `${record.artist} ${record.title}` }).toString(),
      ),
      expect.anything(),
    );
    expect(getSpotifyAlbum).not.toHaveBeenCalled();
    expect(linkedSpotifyAlbum(record.id)).toBeNull();
  });
  it("reuses the Play device when entering Spotify search and returning to Play", async () => {
    linkSpotifyAlbum(record.id, id);
    const playView = render(<SpotifyTurntable record={record} />);
    await screen.findByLabelText("Loaded Spotify album");
    playView.unmount();
    expect(player.pause).toHaveBeenCalledTimes(1);

    const spotifyView = render(<SpotifyBrowse />);
    await screen.findByText("Connected");
    fireEvent.change(screen.getByRole("textbox", { name: /Search albums/ }), {
      target: { value: "Blonde" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    fireEvent.click(await screen.findByRole("button", { name: /Play album/ }));
    await waitFor(() =>
      expect(navigate).toHaveBeenCalledWith({
        to: "/play",
        search: { record: `spotify.${id}`, source: "spotify" },
      }),
    );
    expect(screen.queryByLabelText("Loaded Spotify album")).not.toBeInTheDocument();
    spotifyView.unmount();

    render(<SpotifyTurntable record={record} />);
    expect(await screen.findByLabelText("Loaded Spotify album")).toHaveTextContent(
      "waiting for needle",
    );
    expect(constructPlayer).toHaveBeenCalledTimes(1);
    expect(player.connect).toHaveBeenCalledTimes(1);
    expect(player.disconnect).not.toHaveBeenCalled();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("re-registers a missing device once while preserving the searched album and requiring another needle drop", async () => {
    let registrations = 0;
    player.connect.mockImplementation(async () => {
      emit("ready", { device_id: `browser-${++registrations}` });
      return true;
    });
    render(<SpotifyTurntable record={record} />);
    await screen.findByText("Connected");
    fireEvent.change(screen.getByRole("textbox", { name: /Search albums/ }), {
      target: { value: "Blonde" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    fireEvent.click(await screen.findByRole("button", { name: /Use this edition/ }));
    expect(await screen.findByLabelText("Loaded Spotify album")).toHaveTextContent("started");
    fireEvent.click(screen.getByRole("button", { name: "Simulate missing device" }));
    await screen.findByText("Spotify device refreshed. Drop the needle to play.");
    expect(screen.getByLabelText("Loaded Spotify album")).toHaveTextContent("waiting for needle");
    expect(player.connect).toHaveBeenCalledTimes(2);
    expect(player.disconnect).toHaveBeenCalledTimes(1);
    expect(getSpotifyAlbum).toHaveBeenCalledTimes(1);
    expect(sp.logout).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Simulate missing device" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Device not listed");
    expect(player.connect).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("button", { name: "Reconnect turntable" })).toBeEnabled();
  });
  it("checks the last SDK device after a playback failure clears the active player", async () => {
    linkSpotifyAlbum(record.id, id);
    render(<SpotifyTurntable record={record} />);
    await screen.findByLabelText("Loaded Spotify album");
    fireEvent.click(screen.getByRole("button", { name: "Simulate device failure" }));
    vi.mocked(sp.api).mockImplementation(
      async (path) =>
        (path === "/me"
          ? {}
          : {
              devices: [
                {
                  id: "mock-device",
                  name: "VinylGroove Turntable",
                  is_active: false,
                  is_restricted: false,
                },
              ],
            }) as never,
    );
    fireEvent.click(screen.getByText("Connection options"));
    fireEvent.click(screen.getByRole("button", { name: "Check connection" }));
    await screen.findByRole("button", { name: "Copy connection report" });
    const report = JSON.parse(
      screen.getByText((_, element) => element?.tagName === "PRE").textContent!,
    );
    expect(report.sdk.stage).toBe("failed");
    expect(report.devices.currentDeviceListed).toBe(true);
    expect(report.devices.currentDeviceActive).toBe(false);
    expect(JSON.stringify(report)).not.toContain("mock-device");
  });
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
    expect(
      screen.getByRole("heading", { name: "Find this record on Spotify" }),
    ).toBeInTheDocument();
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
    await act(async () => emit("ready", { device_id: "late-device" }));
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
    expect(screen.getByRole("status")).toHaveTextContent("Connected");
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
    fireEvent.click(screen.getByText("Connection options"));
    expect(screen.getByRole("button", { name: "Check connection" })).toBeEnabled();
    expect(screen.getByRole("link", { name: /Open album in Spotify/ })).toHaveAttribute(
      "href",
      `https://open.spotify.com/album/${id}`,
    );
  });
  it("disconnects an expired SDK session even if its pause acknowledgement never arrives", async () => {
    player.pause.mockImplementation(() => new Promise(() => {}));
    const view = render(<SpotifyTurntable record={record} />);
    await screen.findByText("Connected");
    vi.useFakeTimers();
    view.unmount();
    expect(player.pause).toHaveBeenCalled();
    expect(player.disconnect).not.toHaveBeenCalled();
    await act(async () => vi.advanceTimersByTimeAsync(3000));
    expect(player.disconnect).toHaveBeenCalledTimes(1);
  });

  it("blocks login on HTTP network addresses and offers a local URL before loading any Spotify services", async () => {
    vi.mocked(sp.spotifyEnvironmentIssue).mockReturnValue(
      "Spotify login requires HTTPS when accessed over a network.",
    );
    vi.mocked(sp.localSpotifyUrl).mockReturnValue("http://127.0.0.1:8080/spotify");
    render(<SpotifyTurntable record={record} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("requires HTTPS");
    expect(screen.getByRole("link", { name: "Open local version" })).toHaveAttribute(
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
    expect(sp.login).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Yes, connect Spotify" }));
    expect(sp.login).toHaveBeenCalledWith("/play?record=dragongroove.blonde&source=spotify");
    expect(sp.loadSdk).not.toHaveBeenCalled();
  });

  it("asks about Premium before login and lets the user dismiss the question", async () => {
    vi.mocked(sp.getToken).mockResolvedValue(null);
    render(<SpotifyBrowse />);
    const connect = await screen.findByRole("button", { name: "Connect Spotify" });
    expect(screen.queryByText("Premium Account Needed")).not.toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    fireEvent.click(connect);
    const dialog = screen.getByRole("dialog", { name: "Do you have Spotify Premium?" });
    expect(within(dialog).getByRole("button", { name: "Yes, connect Spotify" })).toBeEnabled();
    expect(within(dialog).getByRole("link", { name: "No, try simulated audio" })).toBeVisible();
    expect(sp.login).not.toHaveBeenCalled();
    expect(sp.setClientId).not.toHaveBeenCalled();
    expect(sp.loadSdk).not.toHaveBeenCalled();
    fireEvent.keyDown(dialog, { key: "Escape", code: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(connect).toHaveFocus());
    expect(sp.login).not.toHaveBeenCalled();
  });

  it("offers simulated audio for the same record when the user does not have Premium", async () => {
    vi.mocked(sp.getToken).mockResolvedValue(null);
    render(<SpotifyTurntable record={record} />);
    fireEvent.click(await screen.findByRole("button", { name: "Connect Spotify" }));
    expect(screen.getByRole("link", { name: "No, try simulated audio" })).toHaveAttribute(
      "href",
      "/play?record=dragongroove.blonde&source=demo",
    );
    expect(sp.login).not.toHaveBeenCalled();
    expect(sp.setClientId).not.toHaveBeenCalled();
    expect(sp.loadSdk).not.toHaveBeenCalled();
  });

  it("offers the existing Explore simulation entry from standalone Spotify", async () => {
    vi.mocked(sp.getToken).mockResolvedValue(null);
    render(<SpotifyBrowse />);
    fireEvent.click(await screen.findByRole("button", { name: "Connect Spotify" }));
    expect(screen.getByRole("link", { name: "No, try simulated audio" })).toHaveAttribute(
      "href",
      "/explore",
    );
    expect(sp.login).not.toHaveBeenCalled();
  });

  it("keeps app settings collapsed when configured and offers simulation for the same record", async () => {
    vi.mocked(sp.getToken).mockResolvedValue(null);
    render(<SpotifyTurntable record={record} />);
    expect(await screen.findByRole("button", { name: "Connect Spotify" })).toBeEnabled();
    expect(screen.getByText("Connection settings").closest("details")).not.toHaveAttribute("open");
    expect(screen.getByRole("link", { name: "Try simulated audio" })).toHaveAttribute(
      "href",
      "/play?record=dragongroove.blonde&source=demo",
    );
  });

  it("opens manual setup on request, validates the ID and keeps settings open while editing", async () => {
    vi.mocked(sp.getToken).mockResolvedValue(null);
    vi.mocked(sp.getClientId).mockReturnValue("");
    render(<SpotifyBrowse />);
    const connect = await screen.findByRole("button", { name: "Connect Spotify" });
    expect(connect).toBeDisabled();
    const setup = screen.getByText("Set up Spotify");
    const settings = setup.closest("details");
    expect(settings).not.toHaveAttribute("open");
    fireEvent.click(setup);
    expect(settings).toHaveAttribute("open");
    const input = screen.getByLabelText("Spotify Client ID");
    fireEvent.change(input, { target: { value: "invalid" } });
    fireEvent.click(connect);
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveFocus();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(sp.login).not.toHaveBeenCalled();
    expect(sp.setClientId).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { value: "b".repeat(32) } });
    expect(settings).toHaveAttribute("open");
    fireEvent.click(connect);
    fireEvent.click(screen.getByRole("button", { name: "Yes, connect Spotify" }));
    expect(sp.setClientId).toHaveBeenCalledWith("b".repeat(32));
    expect(sp.login).toHaveBeenCalledWith("/spotify");
  });

  it("prevents duplicate login requests and offers retry when opening Spotify fails", async () => {
    vi.mocked(sp.getToken).mockResolvedValue(null);
    let rejectLogin!: (error: Error) => void;
    vi.mocked(sp.login).mockImplementationOnce(
      () =>
        new Promise((_, reject) => {
          rejectLogin = reject;
        }),
    );
    render(<SpotifyBrowse />);
    const connect = await screen.findByRole("button", { name: "Connect Spotify" });
    fireEvent.click(connect);
    fireEvent.click(screen.getByRole("button", { name: "Yes, connect Spotify" }));
    expect(screen.getByRole("button", { name: "Connecting…" })).toBeDisabled();
    fireEvent.submit(connect.closest("form")!);
    expect(sp.login).toHaveBeenCalledTimes(1);
    await act(async () => rejectLogin(new Error("Check your network and try again.")));
    expect(screen.getByRole("alert")).toHaveTextContent("Check your network");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    fireEvent.click(screen.getByRole("button", { name: "Yes, connect Spotify" }));
    expect(sp.login).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("handles an unavailable clipboard without starting a login", async () => {
    vi.mocked(sp.getToken).mockResolvedValue(null);
    vi.mocked(sp.getClientId).mockReturnValue("");
    render(<SpotifyBrowse />);
    await screen.findByRole("button", { name: "Connect Spotify" });
    fireEvent.click(screen.getByText("Set up Spotify"));
    fireEvent.click(screen.getByText("App owner setup"));
    fireEvent.click(screen.getByRole("button", { name: "Copy redirect URI" }));
    expect(await screen.findByText("Select and copy the address above.")).toBeInTheDocument();
    expect(sp.login).not.toHaveBeenCalled();
  });

  it("requires an explicit edition choice before remembering or starting an album", async () => {
    render(<SpotifyTurntable record={record} />);
    await screen.findByText("Connected");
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

  it("restores a saved edition without auto-playing, pauses on exit and releases the idle SDK", async () => {
    linkSpotifyAlbum(record.id, id);
    const view = render(<SpotifyTurntable record={record} />);
    expect(await screen.findByLabelText("Loaded Spotify album")).toHaveTextContent(
      "waiting for needle",
    );
    expect(sp.api).not.toHaveBeenCalled();
    expect(player.activateElement).not.toHaveBeenCalled();
    vi.useFakeTimers();
    view.unmount();
    expect(player.pause).toHaveBeenCalled();
    expect(player.disconnect).not.toHaveBeenCalled();
    await act(async () => vi.advanceTimersByTimeAsync(30000));
    expect(player.disconnect).toHaveBeenCalledTimes(1);
  });

  it("does not save a mapping when the chosen edition cannot be loaded", async () => {
    vi.mocked(getSpotifyAlbum).mockRejectedValue(
      new Error("This edition is unavailable in your region."),
    );
    render(<SpotifyTurntable record={record} />);
    await screen.findByText("Connected");
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    fireEvent.click(await screen.findByRole("button", { name: /Use this edition/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent("unavailable in your region");
    expect(linkedSpotifyAlbum(record.id)).toBeNull();
    expect(screen.queryByLabelText("Loaded Spotify album")).not.toBeInTheDocument();
  });
});

import { useCallback, useEffect, useRef, useState } from "react";
import * as sp from "@/lib/spotify";
import { getSpotifyAlbum, type SpotifyAlbum, type SpotifyAlbumSummary } from "@/lib/spotify-record";
import {
  linkedSpotifyAlbum,
  linkSpotifyAlbum,
  parseSpotifyAlbumId,
  searchSpotifyAlbums,
} from "@/lib/spotify-catalog";
import type { Record as VinylRecord } from "@/lib/records";
import { SpotifyRecordPlayer } from "./SpotifyRecordPlayer";
import { spotifyDeadline } from "@/lib/spotify-async";
import { checkSpotifyConnection, type SpotifyConnectionReport } from "@/lib/spotify-diagnostics";

export function SpotifyTurntable({ record }: { record?: VinylRecord }) {
  const recordId = record?.id;
  const [clientId, setClientId] = useState("");
  const [redirect, setRedirect] = useState("");
  const [environmentIssue, setEnvironmentIssue] = useState<string | null>(null);
  const [localAddress, setLocalAddress] = useState("");
  const [authed, setAuthed] = useState(false);
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [deviceId, setDeviceId] = useState("");
  const [sdkPlayer, setSdkPlayer] = useState<sp.SpotifyPlayer | null>(null);
  const [connectionAttempt, setConnectionAttempt] = useState(0);
  const [connectionPhase, setConnectionPhase] = useState<"sdk" | "device" | "ready" | "failed">(
    "sdk",
  );
  const [diagnosing, setDiagnosing] = useState(false);
  const [diagnostics, setDiagnostics] = useState<SpotifyConnectionReport | null>(null);
  const [diagnosticsCopied, setDiagnosticsCopied] = useState(false);
  const connectionTrace = useRef({
    lastEvent: "not-started",
    connectResolved: null as boolean | null,
    readyReceived: false,
    startedAt: 0,
  });
  const diagnosticsRun = useRef(0);
  const [loadedAlbum, setAlbum] = useState<SpotifyAlbum | null>(null);
  const [albumOwner, setAlbumOwner] = useState(recordId);
  const album = albumOwner === recordId ? loadedAlbum : null;
  const [autoPlay, setAutoPlay] = useState(false);
  const [savedLink, setSavedLink] = useState<{
    recordId: string | undefined;
    albumId: string | null;
  }>({
    recordId: undefined,
    albumId: null,
  });
  const savedAlbum = savedLink.recordId === recordId ? savedLink.albumId : null;
  const [loading, setLoading] = useState(false);
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState(record ? `${record.artist} ${record.title}` : "");
  const [albums, setAlbums] = useState<SpotifyAlbumSummary[]>([]);
  const [lastQuery, setLastQuery] = useState("");
  const [nextOffset, setNextOffset] = useState<number | null>(null);
  const [searched, setSearched] = useState(false);
  const player = useRef<sp.SpotifyPlayer | null>(null);
  const currentAlbum = useRef<SpotifyAlbum | null>(null);
  const previousRecord = useRef(recordId);
  const previousPause = useRef(Promise.resolve(true));
  const albumRequest = useRef<AbortController | null>(null);
  const searchRequest = useRef<AbortController | null>(null);
  const boot = useRef<Promise<{ authed: boolean; returnTo?: string; error?: string }> | null>(null);
  useEffect(
    () => () => {
      diagnosticsRun.current++;
    },
    [],
  );

  useEffect(() => {
    if (previousRecord.current === recordId) return;
    previousRecord.current = recordId;
    albumRequest.current?.abort();
    searchRequest.current?.abort();
    if (currentAlbum.current && player.current) {
      previousPause.current = spotifyDeadline(
        player.current.pause(),
        3000,
        "Previous album pause timed out.",
      ).then(
        () => true,
        () => {
          if (previousRecord.current === recordId)
            setError(
              "The previous album could not be paused. Click Reconnect turntable to continue.",
            );
          return false;
        },
      );
    }
    currentAlbum.current = null;
    setAlbum(null);
    setAutoPlay(false);
    setLoading(false);
    setSearching(false);
    setAlbums([]);
    setSearched(false);
    setNextOffset(null);
    setLastQuery("");
    setQuery(record ? `${record.artist} ${record.title}` : "");
    setError("");
    setNotice("");
  }, [recordId, record]);

  useEffect(() => {
    let cancelled = false;
    setClientId(sp.getClientId());
    setRedirect(sp.redirectUri());
    const issue = sp.spotifyEnvironmentIssue();
    setEnvironmentIssue(issue);
    setLocalAddress(sp.localSpotifyUrl());
    if (issue) {
      setChecking(false);
      return;
    }
    setSavedLink({
      recordId,
      albumId: record?.catalog?.spotifyAlbumId || (recordId ? linkedSpotifyAlbum(recordId) : null),
    });
    boot.current ??= (async () => {
      try {
        const params = new URLSearchParams(window.location.search);
        if (
          window.location.pathname === "/spotify" &&
          (params.has("code") || params.has("error"))
        ) {
          const returnTo = await sp.completeLogin(window.location.search);
          window.history.replaceState({}, "", "/spotify");
          return { authed: true, returnTo };
        }
        return { authed: !!(await sp.getToken()) };
      } catch (e) {
        if (window.location.pathname === "/spotify")
          window.history.replaceState({}, "", "/spotify");
        return { authed: false, error: (e as Error).message };
      }
    })();
    void boot.current.then((result) => {
      if (cancelled) return;
      if (result.returnTo && result.returnTo !== "/spotify") {
        window.location.replace(result.returnTo);
        return;
      }
      setAuthed(result.authed);
      setError(result.error ?? "");
      setChecking(false);
    });
    return () => {
      cancelled = true;
      albumRequest.current?.abort();
      searchRequest.current?.abort();
    };
  }, [recordId, record?.catalog?.spotifyAlbumId]);

  useEffect(() => {
    if (!authed) return;
    connectionTrace.current = {
      lastEvent: "loading-sdk",
      connectResolved: null,
      readyReceived: false,
      startedAt: Date.now(),
    };
    let cancelled = false;
    let instance: sp.SpotifyPlayer | null = null;
    let readyTimer: ReturnType<typeof setTimeout> | undefined;
    const release = () => {
      clearTimeout(readyTimer);
      if (cancelled) return;
      cancelled = true;
      if (player.current === instance) player.current = null;
      instance?.disconnect();
    };
    const fail = ({ message }: { message: string }) => {
      if (cancelled) return;
      setError(message);
      setConnectionPhase("failed");
      setDeviceId("");
      setSdkPlayer(null);
      setAutoPlay(false);
      release();
    };
    setDeviceId("");
    setSdkPlayer(null);
    setConnectionPhase("sdk");
    void (async () => {
      await sp.loadSdk();
      if (cancelled) return;
      connectionTrace.current.lastEvent = "sdk-loaded";
      setConnectionPhase("device");
      const sdk = (
        window as unknown as { Spotify: { Player: new (options: object) => sp.SpotifyPlayer } }
      ).Spotify;
      const report = ({ message }: { message: string }) => {
        if (!cancelled) setError(message);
      };
      const p = new sdk.Player({
        name: "VinylGroove Turntable",
        getOAuthToken: (callback: (token: string) => void) => {
          if (cancelled) return;
          connectionTrace.current.lastEvent = "token-requested";
          void sp
            .getToken()
            .then((token) => {
              if (cancelled) return;
              if (token) {
                connectionTrace.current.lastEvent = "token-provided";
                callback(token);
              } else
                fail({ message: "Your Spotify session expired. Disconnect and connect again." });
            })
            .catch((e: Error) => fail(e));
        },
        volume: 0.8,
      });
      instance = p;
      player.current = p;
      p.addListener("ready", ({ device_id }) => {
        if (!cancelled) {
          connectionTrace.current.readyReceived = true;
          connectionTrace.current.lastEvent = "ready";
          clearTimeout(readyTimer);
          setConnectionPhase("ready");
          setDeviceId(device_id);
        }
      });
      p.addListener("not_ready", () => {
        if (!cancelled) connectionTrace.current.lastEvent = "not-ready";
        fail({
          message:
            "Spotify lost this browser's device. Click Reconnect turntable, then drop the needle again.",
        });
      });
      p.addListener("account_error", () =>
        fail({
          message:
            "Spotify Premium is required for playback. Each tester needs their own Premium account.",
        }),
      );
      p.addListener("authentication_error", (event) => {
        if (!cancelled) connectionTrace.current.lastEvent = "authentication-error";
        fail(event);
      });
      p.addListener("initialization_error", (event) => {
        if (!cancelled) connectionTrace.current.lastEvent = "initialization-error";
        fail(event);
      });
      p.addListener("playback_error", report);
      p.addListener("autoplay_failed", () =>
        report({ message: "Press Drop needle to allow Spotify audio in this browser." }),
      );
      setSdkPlayer(p);
      readyTimer = setTimeout(
        () =>
          fail({
            message:
              "Spotify device connection timed out. Check your network, VPN or browser blocking settings, then click Reconnect turntable.",
          }),
        20000,
      );
      const connected = await p.connect();
      if (!cancelled) connectionTrace.current.connectResolved = connected;
      if (!connected && !cancelled)
        fail({ message: "Spotify could not connect. Click Reconnect turntable to try again." });
    })().catch((e: Error) => {
      fail(e);
    });
    return () => {
      if (instance && !cancelled) {
        void instance.pause().catch(() => {});
        // An expired device may never acknowledge pause. Always release the SDK session.
      }
      release();
    };
  }, [authed, connectionAttempt]);

  const deviceUnavailable = useCallback((message?: string) => {
    setAutoPlay(false);
    setDeviceId("");
    setConnectionPhase("failed");
    setError(
      message ??
        "Spotify lost this browser's playback device. Click Reconnect turntable, then drop the needle again.",
    );
  }, []);

  const loadAlbum = useCallback(
    async (id: string, start: boolean, remember: boolean) => {
      if (!authed) return;
      const p = player.current;
      if (start && !p) return;
      albumRequest.current?.abort();
      const request = new AbortController();
      albumRequest.current = request;
      setError("");
      setNotice("");
      setLoading(true);
      try {
        if (start && p)
          await spotifyDeadline(
            p.activateElement(),
            8000,
            "Spotify audio activation timed out. Reconnect the turntable and try again.",
          );
        const selected = await getSpotifyAlbum(id, request.signal);
        if (!selected.tracks.length)
          throw new Error(
            "This album has no playable tracks in your region. Choose another edition or use simulated audio.",
          );
        if (request.signal.aborted) return;
        if (!(await previousPause.current))
          throw new Error(
            "The previous album could not be paused. Click Reconnect turntable to continue.",
          );
        if (request.signal.aborted) return;
        // A newly connected, idle device has nothing to pause. Its acknowledgement
        // may never arrive, and must not block restoration of a collected album.
        if (currentAlbum.current && p)
          await spotifyDeadline(
            p.pause(),
            3000,
            "Spotify did not acknowledge pause. Reconnect the turntable and try again.",
          );
        if (request.signal.aborted) return;
        if (remember && recordId) {
          try {
            linkSpotifyAlbum(recordId, selected.id);
          } catch {
            setNotice("This edition will play, but your browser could not save its link.");
          }
        }
        setAutoPlay(start);
        currentAlbum.current = selected;
        setAlbumOwner(recordId);
        setAlbum(selected);
      } catch (e) {
        if (!request.signal.aborted) setError((e as Error).message);
      } finally {
        if (!request.signal.aborted) setLoading(false);
      }
    },
    [authed, recordId],
  );

  useEffect(() => {
    if (savedAlbum) void loadAlbum(savedAlbum, false, false);
  }, [savedAlbum, loadAlbum]);

  const search = async (offset = 0) => {
    const text = offset ? lastQuery : query.trim();
    if (!text) return;
    searchRequest.current?.abort();
    const request = new AbortController();
    searchRequest.current = request;
    setSearching(true);
    setError("");
    try {
      const id = parseSpotifyAlbumId(text);
      const result = id
        ? { items: [await getSpotifyAlbum(id, request.signal)], nextOffset: null }
        : await searchSpotifyAlbums(text, request.signal, offset);
      if (request.signal.aborted) return;
      setAlbums((previous) =>
        offset
          ? [...previous, ...result.items.filter((item) => !previous.some((a) => a.id === item.id))]
          : result.items,
      );
      setNextOffset(result.nextOffset);
      setLastQuery(text);
      setSearched(true);
    } catch (e) {
      if (!request.signal.aborted) setError((e as Error).message);
    } finally {
      if (!request.signal.aborted) setSearching(false);
    }
  };

  const disconnect = () => {
    diagnosticsRun.current++;
    setDiagnosing(false);
    setDiagnostics(null);
    albumRequest.current?.abort();
    searchRequest.current?.abort();
    sp.logout();
    setAuthed(false);
    currentAlbum.current = null;
    setAlbum(null);
    setAlbums([]);
    setSavedLink({ recordId, albumId: null });
    setDeviceId("");
    setError("");
    setLoading(false);
    setSearching(false);
  };

  const diagnose = async () => {
    const run = ++diagnosticsRun.current;
    setDiagnosing(true);
    setDiagnostics(null);
    setDiagnosticsCopied(false);
    try {
      const trace = connectionTrace.current;
      const report = await checkSpotifyConnection({
        stage: connectionPhase,
        lastEvent: trace.lastEvent,
        connectResolved: trace.connectResolved,
        readyReceived: trace.readyReceived,
        deviceId,
        elapsedMs: Date.now() - trace.startedAt,
      });
      if (run === diagnosticsRun.current) setDiagnostics(report);
    } catch {
      if (run === diagnosticsRun.current)
        setError("The connection check could not complete. Reconnect Spotify and retry.");
    } finally {
      if (run === diagnosticsRun.current) setDiagnosing(false);
    }
  };

  return (
    <section aria-label="Spotify playback" className="min-w-0 space-y-6">
      {error && (
        <p
          role="alert"
          className="rounded border border-destructive/40 bg-card p-4 text-sm text-destructive"
        >
          {error}
        </p>
      )}
      {checking ? (
        <p role="status" className="text-sm text-muted-foreground">
          Checking your Spotify connection…
        </p>
      ) : !authed ? (
        <div className="space-y-4 rounded-lg border bg-card p-5 sm:p-6">
          <h2 className="font-display text-lg">Connect Spotify to play this record</h2>
          <p className="text-sm text-muted-foreground">
            Each listener needs Spotify Premium and access to this test app.
          </p>
          {environmentIssue && (
            <div
              role="alert"
              className="space-y-3 rounded border border-primary/40 bg-muted p-4 text-sm"
            >
              <p>{environmentIssue}</p>
              <p className="text-muted-foreground">
                On the computer running VinylGroove, open the local address below. Other devices
                need an HTTPS URL.
              </p>
              <a href={localAddress} className="block break-all text-primary underline">
                {localAddress}
              </a>
              <p className="text-muted-foreground">
                Register that exact address as the Redirect URI in your Spotify app settings, then
                connect again.
              </p>
            </div>
          )}
          {!environmentIssue && (
            <details className="text-sm text-muted-foreground">
              <summary className="cursor-pointer text-primary">App owner setup</summary>
              <ol className="mt-3 list-decimal space-y-2 pl-5">
                <li>
                  Create an app in the{" "}
                  <a
                    href="https://developer.spotify.com/dashboard"
                    target="_blank"
                    rel="noreferrer"
                    className="text-primary underline"
                  >
                    Spotify Developer Dashboard
                  </a>{" "}
                  with Web API and Web Playback SDK enabled.
                </li>
                <li>
                  Register this exact Redirect URI:{" "}
                  <code className="break-all rounded bg-muted px-1 text-foreground">
                    {redirect}
                  </code>
                  . Use 127.0.0.1 for local testing or HTTPS when deployed.
                </li>
                <li>
                  In Users Management, add the testers' Spotify emails. Development mode supports up
                  to 5 users; the app owner also needs Premium.
                </li>
                <li>Enter the app's Client ID below. Share the same app with your testers.</li>
              </ol>
            </details>
          )}
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (environmentIssue) return;
              sp.setClientId(clientId);
              const returnTo = recordId
                ? `/play?${new URLSearchParams({ record: recordId, source: "spotify" })}`
                : "/spotify";
              void sp.login(returnTo).catch((e: Error) => setError(e.message));
            }}
            className="flex flex-wrap gap-2"
          >
            <label className="sr-only" htmlFor="spotify-client-id">
              Spotify Client ID
            </label>
            <input
              id="spotify-client-id"
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              placeholder="Spotify Client ID"
              autoComplete="off"
              className="min-w-0 flex-[1_1_200px] rounded border border-input bg-background px-3 py-2 font-mono text-sm"
            />
            <button
              disabled={!clientId.trim() || !!environmentIssue}
              className="rounded bg-primary px-4 py-2 font-display text-sm text-primary-foreground disabled:opacity-50"
            >
              Connect Spotify
            </button>
          </form>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p role="status" className="text-sm text-muted-foreground">
              {connectionPhase === "failed"
                ? "Spotify connection failed · reconnect to try again"
                : loading
                  ? "Loading your Spotify edition…"
                  : deviceId
                    ? album
                      ? "Spotify connected · drop the needle to play"
                      : "Spotify connected · choose an album below"
                    : connectionPhase === "sdk"
                      ? "Loading the Spotify player…"
                      : "Connecting your Spotify turntable…"}
            </p>
            <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs">
              <button
                disabled={diagnosing}
                onClick={() => void diagnose()}
                className="text-primary underline disabled:opacity-50"
              >
                {diagnosing ? "Checking connection…" : "Check connection"}
              </button>
              <button
                onClick={() => {
                  diagnosticsRun.current++;
                  setDiagnosing(false);
                  setDiagnostics(null);
                  setError("");
                  setAutoPlay(false);
                  previousPause.current = Promise.resolve(true);
                  setConnectionAttempt((n) => n + 1);
                  if (!album && savedAlbum) void loadAlbum(savedAlbum, false, false);
                }}
                className="text-primary underline"
              >
                Reconnect turntable
              </button>
              <button onClick={disconnect} className="text-muted-foreground underline">
                Disconnect Spotify
              </button>
            </div>
          </div>
          {diagnostics && (
            <div className="space-y-3 rounded border bg-card p-4 text-sm">
              <p role="status">{diagnostics.recommendation}</p>
              {(diagnostics.media.drm === "blocked" || diagnostics.media.drm === "unavailable") && (
                <a
                  href="https://support.google.com/chrome/answer/4410268?co=GENIE.Platform%3DDesktop&hl=en"
                  target="_blank"
                  rel="noreferrer"
                  className="block text-primary underline"
                >
                  Chrome protected content settings ↗
                </a>
              )}
              <p className="text-xs text-muted-foreground">
                This report contains no tokens, emails or device IDs.
              </p>
              <details>
                <summary className="cursor-pointer text-primary">Connection details</summary>
                <pre className="mt-3 max-h-72 overflow-auto whitespace-pre-wrap break-all text-xs">
                  {JSON.stringify(diagnostics, null, 2)}
                </pre>
              </details>
              <button
                onClick={() => {
                  void (async () => {
                    try {
                      await navigator.clipboard.writeText(JSON.stringify(diagnostics, null, 2));
                      setDiagnosticsCopied(true);
                    } catch {
                      setNotice("Open Connection details to select and copy the report.");
                    }
                  })();
                }}
                className="text-primary underline"
              >
                {diagnosticsCopied ? "Copied connection report" : "Copy connection report"}
              </button>
            </div>
          )}
          {album && sdkPlayer && deviceId ? (
            <div className="space-y-4">
              {recordId && (
                <p className="text-xs text-muted-foreground">
                  {record?.catalog?.spotifyAlbumId
                    ? "A shared Spotify album is linked to this record."
                    : "Spotify album linked to this record in this browser."}{" "}
                  Playback uses Spotify's track list and timing.
                </p>
              )}
              <SpotifyRecordPlayer
                key={`${recordId ?? "search"}:${album.id}:${deviceId}`}
                album={album}
                player={sdkPlayer}
                deviceId={deviceId}
                autoPlay={autoPlay}
                onDeviceUnavailable={deviceUnavailable}
              />
            </div>
          ) : (
            <div className="rounded-lg border border-dashed bg-card p-6 text-sm text-muted-foreground">
              {album ? (
                <div className="space-y-3">
                  <p>
                    {connectionPhase === "failed"
                      ? "Your album is loaded, but the Spotify playback device could not connect. Reconnect or check the connection above."
                      : "Your album is loaded. Waiting for the Spotify playback device."}
                  </p>
                  <a
                    href={`https://open.spotify.com/album/${album.id}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-block text-primary underline"
                  >
                    Open album in Spotify ↗
                  </a>
                </div>
              ) : savedAlbum ? (
                <>
                  Loading your linked Spotify edition independently of the playback device.{" "}
                  <button
                    disabled={loading}
                    onClick={() => void loadAlbum(savedAlbum, false, false)}
                    className="text-primary underline disabled:opacity-50"
                  >
                    Retry loading
                  </button>
                </>
              ) : record ? (
                <>
                  Find this album below and choose the matching edition. Check the artist, year and
                  track count, especially for Deluxe or Expanded releases. Your choice will be
                  remembered in this browser.
                </>
              ) : (
                "Search for an album below, then place it on the turntable."
              )}
            </div>
          )}
          <div className="space-y-4 border-t pt-6">
            <h2 className="font-display text-base">
              {recordId
                ? album
                  ? "Choose a different Spotify edition"
                  : "Find this record on Spotify"
                : "Find a Spotify album"}
            </h2>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                void search();
              }}
              className="flex gap-2"
            >
              <label className="sr-only" htmlFor="spotify-album-search">
                Search albums or paste a Spotify album link
              </label>
              <input
                id="spotify-album-search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Album / artist, or Spotify album link…"
                className="min-w-0 flex-1 rounded border border-input bg-background px-3 py-2 text-sm"
              />
              <button
                disabled={searching || !query.trim()}
                className="rounded bg-primary px-4 py-2 text-sm text-primary-foreground disabled:opacity-40"
              >
                {searching ? "Searching…" : "Search"}
              </button>
            </form>
            {searched && !albums.length && (
              <p role="status" className="text-sm text-muted-foreground">
                No Spotify albums found. Try the artist and a shorter title, or paste the album's
                Spotify link. Availability can vary by region and release date.
              </p>
            )}
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              {albums.map((item) => (
                <button
                  key={item.id}
                  onClick={() => void loadAlbum(item.id, true, true)}
                  disabled={!deviceId || loading || item.id === album?.id}
                  className="min-w-0 text-left disabled:opacity-50"
                >
                  {item.images[0] && (
                    <img
                      src={item.images[0].url}
                      alt={`${item.name} cover`}
                      loading="lazy"
                      className="aspect-square w-full rounded-sm object-contain shadow-record"
                    />
                  )}
                  <p className="mt-2 text-sm font-medium">{item.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {item.artists.map((artist) => artist.name).join(", ")}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {[
                      item.release_date?.slice(0, 4),
                      item.total_tracks !== undefined ? `${item.total_tracks} tracks` : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  <p className="mt-2 text-xs text-primary">
                    {item.id === album?.id
                      ? "On the platter"
                      : recordId
                        ? "Use this edition →"
                        : "Play album →"}
                  </p>
                </button>
              ))}
            </div>
            {nextOffset !== null && (
              <button
                disabled={searching}
                onClick={() => void search(nextOffset)}
                className="text-sm text-primary underline disabled:opacity-50"
              >
                More results
              </button>
            )}
          </div>
        </>
      )}
      {notice && (
        <p role="status" className="text-sm text-muted-foreground">
          {notice}
        </p>
      )}
    </section>
  );
}

import { useI18n } from "@/lib/language-context";
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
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
import { SpotifyConnect } from "./SpotifyConnect";
import { SpotifyAccessDialog } from "./SpotifyAccessDialog";
import { SpotifyRecommendations } from "./SpotifyRecommendations";
import { Check, LoaderCircle, TriangleAlert } from "lucide-react";
import { spotifyDeadline } from "@/lib/spotify-async";
import {
  acquireSpotifyPlayer,
  resetSpotifySession,
  type SpotifyPlayerLease,
} from "@/lib/spotify-session";
import type { SpotifyActivationFailure } from "@/lib/spotify-playback";
import {
  isSpotifyCollectionRecord,
  rememberSpotifyCollectionAlbum,
} from "@/lib/spotify-collection";
import { readSpotifySearchState, saveSpotifySearchState } from "@/lib/spotify-search-state";
import { checkSpotifyConnection, type SpotifyConnectionReport } from "@/lib/spotify-diagnostics";

export function SpotifyBrowse() {
  return <SpotifyExperience />;
}

export function SpotifyTurntable({ record }: { record: VinylRecord }) {
  return <SpotifyExperience record={record} />;
}

function SpotifyExperience({ record }: { record?: VinylRecord }) {
  const { t, te } = useI18n();

  const navigate = useNavigate();
  const recordId = record?.id;
  const playbackMode = !!recordId;
  const [clientId, setClientId] = useState("");
  const [redirect, setRedirect] = useState("");
  const [environmentIssue, setEnvironmentIssue] = useState<string | null>(null);
  const [localAddress, setLocalAddress] = useState("");
  const [authed, setAuthed] = useState(false);
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState("");
  const [accessRequestOpen, setAccessRequestOpen] = useState(false);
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
    deviceId: "",
    activation: null as SpotifyActivationFailure | null,
  });
  const diagnosticsRun = useRef(0);
  const automaticReconnects = useRef(0);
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
  const [searchRestored, setSearchRestored] = useState(false);
  const player = useRef<sp.SpotifyPlayer | null>(null);
  const currentAlbum = useRef<SpotifyAlbum | null>(null);
  const previousRecord = useRef(recordId);
  const previousPause = useRef(Promise.resolve(true));
  const albumRequest = useRef<AbortController | null>(null);
  const searchRequest = useRef<AbortController | null>(null);
  const boot = useRef<Promise<{ authed: boolean; returnTo?: string; error?: string }> | null>(null);
  useEffect(() => {
    if (playbackMode) return;
    const saved = readSpotifySearchState();
    if (saved) {
      setQuery(saved.query);
      setAlbums(saved.albums);
      setLastQuery(saved.lastQuery);
      setNextOffset(saved.nextOffset);
      setSearched(saved.searched);
    }
    setSearchRestored(true);
  }, [playbackMode]);

  useEffect(() => {
    if (!playbackMode && searchRestored)
      saveSpotifySearchState({ query, albums, lastQuery, nextOffset, searched });
  }, [playbackMode, searchRestored, query, albums, lastQuery, nextOffset, searched]);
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
    setAccessRequestOpen(false);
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
    if (!authed || !playbackMode) return;
    connectionTrace.current = {
      lastEvent: "loading-sdk",
      connectResolved: null,
      readyReceived: false,
      startedAt: Date.now(),
      deviceId: "",
      activation: null,
    };
    let cancelled = false;
    let instance: sp.SpotifyPlayer | null = null;
    let lease: SpotifyPlayerLease | null = null;
    let readyTimer: ReturnType<typeof setTimeout> | undefined;
    const release = (invalidate = false) => {
      clearTimeout(readyTimer);
      if (cancelled) return;
      cancelled = true;
      if (player.current === instance) player.current = null;
      if (invalidate) lease?.invalidate();
      else lease?.release();
    };
    const fail = ({ message }: { message: string }) => {
      if (cancelled) return;
      setError(message);
      setNotice("");
      setConnectionPhase("failed");
      setDeviceId("");
      setSdkPlayer(null);
      setAutoPlay(false);
      release(true);
    };
    setDeviceId("");
    setSdkPlayer(null);
    setConnectionPhase("sdk");
    void (async () => {
      const acquired = await acquireSpotifyPlayer();
      if (cancelled) {
        acquired.release();
        return;
      }
      lease = acquired;
      connectionTrace.current.lastEvent = "sdk-loaded";
      setConnectionPhase("device");
      const report = ({ message }: { message: string }) => {
        if (!cancelled) setError(message);
      };
      const p = acquired.player;
      instance = p;
      player.current = p;
      p.addListener("ready", ({ device_id }) => {
        if (!cancelled) {
          connectionTrace.current.readyReceived = true;
          connectionTrace.current.lastEvent = "ready";
          connectionTrace.current.deviceId = device_id;
          clearTimeout(readyTimer);
          setConnectionPhase("ready");
          setDeviceId(device_id);
          if (automaticReconnects.current)
            setNotice("Spotify device refreshed. Drop the needle to play.");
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
    return () => release();
  }, [authed, connectionAttempt, playbackMode]);

  const deviceUnavailable = useCallback(
    (message?: string, activation?: SpotifyActivationFailure) => {
      connectionTrace.current.activation = activation ?? null;
      setAutoPlay(false);
      setDeviceId("");
      // Never substitute another device with the same display name: it might
      // belong to a different tab. Re-register our own SDK session once instead.
      if (activation?.reason === "not-listed" && automaticReconnects.current === 0) {
        automaticReconnects.current++;
        resetSpotifySession();
        diagnosticsRun.current++;
        setDiagnosing(false);
        setDiagnostics(null);
        setError("");
        setNotice("Refreshing the Spotify playback device…");
        setConnectionPhase("sdk");
        setSdkPlayer(null);
        previousPause.current = Promise.resolve(true);
        setConnectionAttempt((n) => n + 1);
        return;
      }
      setNotice("");
      setConnectionPhase("failed");
      setError(
        message ??
          "Spotify lost this browser's playback device. Click Reconnect turntable, then drop the needle again.",
      );
    },
    [],
  );

  const reportAlbumError = useCallback((error: unknown) => {
    // A forbidden catalog request can indicate missing app access or another
    // permission restriction. Offer an access request without claiming its cause.
    if (error instanceof sp.SpotifyApiError && error.status === 403) setAccessRequestOpen(true);
    setError(error instanceof Error ? error.message : "Spotify could not load this album.");
  }, []);

  const loadAlbum = useCallback(
    async (id: string, start: boolean, remember: boolean) => {
      if (!authed) return;
      const p = player.current;
      if (start && playbackMode && !p) return;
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
        if (!playbackMode) {
          // Preparing a Play destination does not add the album to a collection box.
          const selectedRecord = rememberSpotifyCollectionAlbum(selected);
          await navigate({ to: "/play", search: { record: selectedRecord, source: "spotify" } });
          return;
        }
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
        if (!request.signal.aborted) reportAlbumError(e);
      } finally {
        if (!request.signal.aborted) setLoading(false);
      }
    },
    [authed, recordId, playbackMode, navigate, reportAlbumError],
  );

  useEffect(() => {
    if (savedAlbum) void loadAlbum(savedAlbum, false, false);
  }, [savedAlbum, loadAlbum]);

  useEffect(() => {
    if (!authed || checking || !recordId || savedLink.recordId !== recordId || savedAlbum) return;
    const text = `${record.artist} ${record.title}`.trim();
    const request = new AbortController();
    searchRequest.current?.abort();
    searchRequest.current = request;
    setSearching(true);
    void searchSpotifyAlbums(text, request.signal)
      .then((result) => {
        if (request.signal.aborted) return;
        setAlbums(result.items);
        setNextOffset(result.nextOffset);
        setLastQuery(text);
        setSearched(true);
      })
      .catch((e: Error) => {
        if (!request.signal.aborted) reportAlbumError(e);
      })
      .finally(() => {
        if (!request.signal.aborted) setSearching(false);
      });
    return () => request.abort();
  }, [
    authed,
    checking,
    recordId,
    record?.artist,
    record?.title,
    savedLink.recordId,
    savedAlbum,
    reportAlbumError,
  ]);

  const search = async (offset = 0, searchText?: string) => {
    const text = offset ? lastQuery : (searchText ?? query).trim();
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
      if (!request.signal.aborted) reportAlbumError(e);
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
    resetSpotifySession();
    sp.logout();
    automaticReconnects.current = 0;
    setNotice("");
    connectionTrace.current.deviceId = "";
    connectionTrace.current.activation = null;
    setAuthed(false);
    setAccessRequestOpen(false);
    currentAlbum.current = null;
    setAlbum(null);
    setAlbums([]);
    setQuery("");
    setLastQuery("");
    setNextOffset(null);
    setSearched(false);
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
        deviceId: trace.deviceId,
        activation: trace.activation,
        automaticReconnects: automaticReconnects.current,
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

  const reconnect = () => {
    resetSpotifySession();
    automaticReconnects.current = 0;
    setNotice("");
    diagnosticsRun.current++;
    setDiagnosing(false);
    setDiagnostics(null);
    setError("");
    setAutoPlay(false);
    previousPause.current = Promise.resolve(true);
    setConnectionAttempt((n) => n + 1);
    if (!album && savedAlbum) void loadAlbum(savedAlbum, false, false);
  };
  const needsReconnect = connectionPhase === "failed" || !!error;

  return (
    <section
      aria-label={playbackMode ? t("Spotify playback") : t("Spotify search")}
      className="spotify-panel min-w-0 space-y-6"
    >
      <SpotifyAccessDialog open={accessRequestOpen} onOpenChange={setAccessRequestOpen} />
      {error && (
        <p
          role="alert"
          className="rounded border border-destructive/40 bg-card p-4 text-sm text-destructive"
        >
          {te(error)}
        </p>
      )}
      {checking ? (
        <div
          role="status"
          className="flex items-center gap-3 rounded-xl border bg-card p-6 text-sm text-muted-foreground"
        >
          <LoaderCircle className="size-5 motion-safe:animate-spin" aria-hidden="true" />
          {t("Connecting…")}
        </div>
      ) : !authed ? (
        <SpotifyConnect
          clientId={clientId}
          onClientIdChange={setClientId}
          redirect={redirect}
          environmentIssue={environmentIssue}
          localAddress={localAddress}
          recordId={recordId}
          onConnect={async () => {
            setError("");
            sp.setClientId(clientId);
            const returnTo = recordId
              ? `/play?${new URLSearchParams({ record: recordId, source: "spotify" })}`
              : "/spotify";
            await sp.login(returnTo);
          }}
        />
      ) : (
        <>
          {!playbackMode ? (
            <div className="spotify-page-heading">
              <h1>Spotify</h1>
              <div className="spotify-connection">
                <p role="status">
                  <span className="spotify-connected-dot" aria-hidden="true" />
                  {t("Connected")}
                </p>
                <button
                  onClick={disconnect}
                  className="min-h-10 text-xs text-muted-foreground underline underline-offset-4"
                >
                  {t("Disconnect Spotify")}
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="spotify-device-status space-y-3 rounded-lg border bg-card p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className={`flex size-10 shrink-0 items-center justify-center rounded-full ${connectionPhase === "failed" ? "bg-destructive/10 text-destructive" : "bg-primary/15 text-primary"}`}
                    >
                      {connectionPhase === "failed" ? (
                        <TriangleAlert className="size-5" aria-hidden="true" />
                      ) : deviceId ? (
                        <Check className="size-5" aria-hidden="true" />
                      ) : (
                        <LoaderCircle
                          className="size-5 motion-safe:animate-spin"
                          aria-hidden="true"
                        />
                      )}
                    </span>
                    <div>
                      <p role="status" className="text-sm font-medium">
                        {connectionPhase === "failed"
                          ? t("Connection lost")
                          : loading
                            ? t("Loading album…")
                            : deviceId
                              ? t("Connected")
                              : t("Connecting…")}
                      </p>
                      {deviceId && !loading && connectionPhase !== "failed" && (
                        <p className="mt-1 text-xs text-muted-foreground">
                          {album ? t("Drop the needle to play.") : t("Choose an album below.")}
                        </p>
                      )}
                    </div>
                  </div>
                  {needsReconnect && (
                    <button
                      onClick={reconnect}
                      className="min-h-10 rounded-md border border-primary bg-primary px-3 text-xs text-primary-foreground"
                    >
                      {t("Reconnect turntable")}
                    </button>
                  )}
                </div>
                <details className="text-xs">
                  <summary className="flex min-h-10 cursor-pointer items-center text-muted-foreground underline underline-offset-4">
                    {t("Connection options")}
                  </summary>
                  <div className="flex flex-wrap items-center gap-2 pt-2">
                    <button
                      disabled={diagnosing}
                      onClick={() => void diagnose()}
                      className="min-h-10 rounded-md px-3 text-primary underline underline-offset-4 hover:bg-muted disabled:opacity-50"
                    >
                      {diagnosing ? t("Checking…") : t("Check connection")}
                    </button>
                    {!needsReconnect && (
                      <button
                        onClick={reconnect}
                        className="min-h-10 rounded-md border px-3 hover:bg-muted"
                      >
                        {t("Reconnect turntable")}
                      </button>
                    )}
                    <button
                      onClick={disconnect}
                      className="min-h-10 rounded-md px-3 text-muted-foreground underline underline-offset-4 hover:bg-muted"
                    >
                      {t("Disconnect Spotify")}
                    </button>
                  </div>
                </details>
              </div>
              {diagnostics && (
                <div className="space-y-3 rounded border bg-card p-4 text-sm">
                  <p role="status">{t(diagnostics.recommendation)}</p>
                  {(diagnostics.media.drm === "blocked" ||
                    diagnostics.media.drm === "unavailable") && (
                    <a
                      href="https://support.google.com/chrome/answer/4410268?co=GENIE.Platform%3DDesktop&hl=en"
                      target="_blank"
                      rel="noreferrer"
                      className="block text-primary underline"
                    >
                      {t("Chrome protected content settings ↗")}
                    </a>
                  )}
                  <p className="text-xs text-muted-foreground">
                    {t("This report contains no tokens, emails or device IDs.")}
                  </p>
                  <details>
                    <summary className="cursor-pointer text-primary">
                      {t("Connection details")}
                    </summary>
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
                    {diagnosticsCopied
                      ? t("Copied connection report")
                      : t("Copy connection report")}
                  </button>
                </div>
              )}
            </>
          )}
          {album && sdkPlayer && deviceId ? (
            <div className="space-y-4">
              {recordId && (
                <p className="text-xs text-muted-foreground">
                  {isSpotifyCollectionRecord(recordId)
                    ? t("This Spotify album is saved in this browser.")
                    : record?.catalog?.spotifyAlbumId
                      ? t("A shared Spotify album is linked to this record.")
                      : t("Spotify album linked to this record in this browser.")}{" "}
                  {t("Playback uses Spotify's track list and timing.")}
                </p>
              )}
              <SpotifyRecordPlayer
                key={`${recordId ?? "search"}:${album.id}:${deviceId}`}
                album={album}
                recordId={recordId && !isSpotifyCollectionRecord(recordId) ? recordId : undefined}
                player={sdkPlayer}
                deviceId={deviceId}
                autoPlay={autoPlay}
                showHeading={!record}
                colors={record?.colors}
                onDeviceUnavailable={deviceUnavailable}
              />
            </div>
          ) : album || savedAlbum ? (
            <div className="rounded-lg border border-dashed bg-card p-6 text-sm text-muted-foreground">
              {album ? (
                <div className="space-y-3">
                  <p>
                    {connectionPhase === "failed"
                      ? t(
                          "Your album is loaded, but the Spotify playback device could not connect. Reconnect or check the connection above.",
                        )
                      : t("Your album is loaded. Waiting for the Spotify playback device.")}
                  </p>
                  <a
                    href={`https://open.spotify.com/album/${album.id}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-block text-primary underline"
                  >
                    {t("Open album in Spotify ↗")}
                  </a>
                </div>
              ) : savedAlbum ? (
                <>
                  {t("Loading your linked Spotify edition independently of the playback device.")}{" "}
                  <button
                    disabled={loading}
                    onClick={() => void loadAlbum(savedAlbum, false, false)}
                    className="text-primary underline disabled:opacity-50"
                  >
                    {t("Retry loading")}
                  </button>
                </>
              ) : null}
            </div>
          ) : null}
          <div className="spotify-search-section space-y-4 border-t pt-6">
            <h2 className="font-display text-base">
              {recordId
                ? album
                  ? t("Choose a different Spotify edition")
                  : t("Find this record on Spotify")
                : t("Find a Spotify album")}
            </h2>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                void search();
              }}
              className="spotify-search-form"
            >
              <label className="sr-only" htmlFor="spotify-album-search">
                {t("Search albums or paste a Spotify album link")}
              </label>
              <input
                id="spotify-album-search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t("Album / artist, or Spotify album link…")}
                className="min-w-0 flex-1 rounded border border-input bg-background px-3 py-2 text-sm"
              />
              <button
                disabled={searching || !query.trim()}
                className="rounded bg-primary px-4 py-2 text-sm text-primary-foreground disabled:opacity-40"
              >
                {searching ? t("Searching…") : t("Search")}
              </button>
            </form>
            {searched && !albums.length && (
              <p role="status" className="text-sm text-muted-foreground">
                {t(
                  "No Spotify albums found. Try the artist and a shorter title, or paste the album's Spotify link. Availability can vary by region and release date.",
                )}
              </p>
            )}
            <section
              aria-label={t("Spotify album search results")}
              className="spotify-album-results"
            >
              {albums.map((item) => (
                <button
                  key={item.id}
                  onClick={() => void loadAlbum(item.id, true, true)}
                  disabled={(playbackMode && !deviceId) || loading || item.id === album?.id}
                  className="spotify-result"
                  aria-label={t("{0}: {1} by {2}{3}{4}", [
                    t(recordId ? "Use this edition" : "Play album"),
                    item.name,
                    item.artists.map((artist) => artist.name).join(", "),
                    item.release_date ? ` · ${item.release_date.slice(0, 4)}` : "",
                    item.total_tracks !== undefined ? t(" · {0} tracks", [item.total_tracks]) : "",
                  ])}
                >
                  {item.images[0] ? (
                    <img
                      src={item.images[0].url}
                      alt={t("{0} cover", [item.name])}
                      loading="lazy"
                      className="spotify-result-cover shadow-record"
                    />
                  ) : (
                    <span className="spotify-result-cover" aria-hidden="true" />
                  )}
                </button>
              ))}
            </section>
            {nextOffset !== null && (
              <button
                disabled={searching}
                onClick={() => void search(nextOffset)}
                className="text-sm text-primary underline disabled:opacity-50"
              >
                {t("More results")}
              </button>
            )}
            {!recordId && (
              <SpotifyRecommendations
                onSearch={(text) => {
                  setQuery(text);
                  void search(0, text);
                  document
                    .getElementById("spotify-album-search")
                    ?.scrollIntoView?.({ behavior: "smooth", block: "center" });
                }}
              />
            )}
          </div>
        </>
      )}
      {notice && (
        <p role="status" className="text-sm text-muted-foreground">
          {t(notice)}
        </p>
      )}
    </section>
  );
}

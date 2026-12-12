import { useI18n } from "@/lib/language-context";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, type PlaybackState, type SpotifyPlayer } from "@/lib/spotify";
import {
  SpotifyDeviceUnavailableError,
  withSpotifyDevice,
  type SpotifyActivationFailure,
} from "@/lib/spotify-playback";
import { spotifyDeadline, SpotifyTimeoutError } from "@/lib/spotify-async";
import {
  matchesTrack,
  sideDuration,
  splitAlbumSides,
  trackAtPosition,
  type Side,
  type SpotifyAlbum,
  type SpotifyTrack,
} from "@/lib/spotify-record";
import { fmt } from "@/lib/records";
import { RecordSleeve, SleeveMetadata } from "./Sleeve";
import { TurntableDeck, NEEDLE_REST, NEEDLE_START, NEEDLE_END } from "./TurntableDeck";
import { SpotifyCollect } from "./SpotifyCollect";
import { PlayerSurface } from "./PlayerSurface";

type Props = {
  album: SpotifyAlbum;
  player: SpotifyPlayer;
  deviceId: string;
  autoPlay?: boolean;
  showHeading?: boolean;
  colors?: readonly string[] | undefined;
  recordId?: string | undefined;
  onDeviceUnavailable?: (message?: string, activation?: SpotifyActivationFailure) => void;
};

const sdkCommand = <T,>(promise: Promise<T>, action: string) =>
  spotifyDeadline(
    promise,
    8000,
    `Spotify ${action} timed out. Click Reconnect turntable, then drop the needle again.`,
  );

export function SpotifyRecordPlayer({
  album,
  player,
  deviceId,
  autoPlay = true,
  showHeading = true,
  colors,
  recordId,
  onDeviceUnavailable,
}: Props) {
  const { t, te } = useI18n();

  const sides = useMemo(() => splitAlbumSides(album.tracks), [album.tracks]);
  const [side, setSide] = useState<Side>("A");
  const [playback, setPlayback] = useState<PlaybackState | null>(null);
  const [dragging, setDragging] = useState(false);
  const [dragAngle, setDragAngle] = useState(NEEDLE_REST);
  const [flipping, setFlipping] = useState(false);
  const [busy, setBusy] = useState(false);
  const [ended, setEnded] = useState(false);
  const [waitingForNeedle, setWaitingForNeedle] = useState(false);
  const [error, setError] = useState("");
  const alive = useRef(true);
  const busyRef = useRef(false);
  const playbackRef = useRef<PlaybackState | null>(null);
  const holdSide = useRef(false);
  const expectedSide = useRef<SpotifyTrack[] | null>(null);
  const target = useRef<{ track: SpotifyTrack; since: number } | null>(null);
  const pausePending = useRef(Promise.resolve(true));
  const flipTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const commandController = useRef<AbortController | null>(null);

  const tracks = sides[side];
  const current = playback?.track_window.current_track;
  const trackIndex =
    current && !waitingForNeedle ? tracks.findIndex((t) => matchesTrack(t, current)) : -1;
  const total = sideDuration(tracks);
  const elapsed = ended
    ? total
    : trackIndex < 0
      ? 0
      : sideDuration(tracks.slice(0, trackIndex)) +
        Math.min(playback?.position ?? 0, tracks[trackIndex]!.duration_ms);
  const playing =
    !!deviceId &&
    !!playback &&
    !playback.paused &&
    trackIndex >= 0 &&
    !dragging &&
    !flipping &&
    !ended;
  const angle = dragging
    ? dragAngle
    : playing
      ? NEEDLE_START + (elapsed / total) * (NEEDLE_END - NEEDLE_START)
      : NEEDLE_REST;

  const report = useCallback(
    (e: unknown) => {
      if (alive.current) {
        setError(e instanceof Error ? e.message : "Spotify playback failed. Please try again.");
        if (e instanceof SpotifyTimeoutError) onDeviceUnavailable?.(e.message);
      }
    },
    [onDeviceUnavailable],
  );

  useEffect(() => {
    alive.current = true;
    const controller = new AbortController();
    commandController.current = controller;
    let cancelled = false,
      polling = false,
      eventVersion = 0;
    const receive = (next: PlaybackState | null) => {
      if (cancelled) return;
      const previous = playbackRef.current;
      if (next && target.current) {
        if (!matchesTrack(target.current.track, next.track_window.current_track)) {
          if (Date.now() - target.current.since < 10000) return;
          target.current = null;
          expectedSide.current = null;
          setError("Spotify did not switch tracks. Drop the needle to try again.");
        } else target.current = null;
      }
      if (next && expectedSide.current) {
        const queue = expectedSide.current;
        const index = queue.findIndex((t) => matchesTrack(t, next.track_window.current_track));
        const lastFinished =
          !busyRef.current &&
          index === queue.length - 1 &&
          (next.position >= next.duration - 50 ||
            (next.paused &&
              previous &&
              matchesTrack(queue[index]!, previous.track_window.current_track) &&
              previous.position >= previous.duration - 1500 &&
              next.position < previous.position));
        // Stop at the virtual side boundary, including Spotify autoplay beyond the queue.
        if (index < 0 || lastFinished) {
          expectedSide.current = null;
          holdSide.current = true;
          setEnded(true);
          setPlayback((s) => (s ? { ...s, paused: true } : s));
          void sdkCommand(player.pause(), "pause").catch(report);
          return;
        }
      }
      playbackRef.current = next;
      setPlayback(next);
      if (next && !next.paused && !holdSide.current) {
        const active = (["A", "B"] as const).find((s) =>
          sides[s].some((t) => matchesTrack(t, next.track_window.current_track)),
        );
        if (active) {
          setSide(active);
          setEnded(false);
        }
      }
    };
    const onStateChanged = (next: PlaybackState | null) => {
      eventVersion++;
      receive(next);
    };
    player.addListener("player_state_changed", onStateChanged);
    const poll = async () => {
      if (polling) return;
      polling = true;
      const version = eventVersion;
      try {
        const snapshot = await player.getCurrentState();
        // A slower poll must not overwrite a newer SDK event after a track/side change.
        if (version === eventVersion) receive(snapshot);
      } catch (e) {
        report(e);
      } finally {
        polling = false;
      }
    };
    void poll();
    const timer = setInterval(() => void poll(), 500);
    return () => {
      cancelled = true;
      controller.abort();
      alive.current = false;
      clearInterval(timer);
      if (flipTimer.current) clearTimeout(flipTimer.current);
      player.removeListener("player_state_changed", onStateChanged);
    };
  }, [player, sides, report, deviceId]);

  const run = useCallback(
    async (action: () => Promise<void>) => {
      if (busyRef.current) return;
      busyRef.current = true;
      setBusy(true);
      setError("");
      try {
        await action();
      } catch (e) {
        target.current = null;
        expectedSide.current = null;
        if (!(e instanceof Error && e.name === "AbortError")) {
          report(e);
          if (alive.current && e instanceof SpotifyDeviceUnavailableError)
            onDeviceUnavailable?.(e.message, e.activation);
        }
      } finally {
        busyRef.current = false;
        if (alive.current) setBusy(false);
      }
    },
    [report, onDeviceUnavailable],
  );

  const playAt = useCallback(
    async (selectedSide: Side, index: number, position = 0) => {
      const queue = sides[selectedSide];
      const track = queue[index];
      if (!track || !deviceId) return;
      await run(async () => {
        const paused = await pausePending.current;
        pausePending.current = Promise.resolve(true);
        if (!paused || !alive.current) return;
        await sdkCommand(player.activateElement(), "audio activation");
        if (!alive.current) return;
        const signal = commandController.current?.signal;
        if (!signal || signal.aborted) return;
        await withSpotifyDevice(deviceId, signal, async (recovered) => {
          if (!alive.current || signal.aborted) return;
          target.current = { track, since: Date.now() };
          const snapshot = playbackRef.current;
          const sameTrack =
            !recovered &&
            snapshot &&
            matchesTrack(track, snapshot.track_window.current_track) &&
            expectedSide.current === queue;
          expectedSide.current = queue;
          holdSide.current = false;
          setEnded(false);
          setWaitingForNeedle(false);
          setSide(selectedSide);
          if (sameTrack) {
            await sdkCommand(player.seek(position), "seek");
            if (alive.current && !signal.aborted) await sdkCommand(player.resume(), "resume");
          } else {
            // Keep Spotify's queue in album order and let the needle stop at the side boundary.
            await api(`/me/player/shuffle?state=false&device_id=${encodeURIComponent(deviceId)}`, {
              method: "PUT",
              responseType: "empty",
              signal,
            });
            if (!alive.current || signal.aborted) return;
            await api(`/me/player/repeat?state=off&device_id=${encodeURIComponent(deviceId)}`, {
              method: "PUT",
              responseType: "empty",
              signal,
            });
            if (!alive.current || signal.aborted) return;
            await api(`/me/player/play?device_id=${encodeURIComponent(deviceId)}`, {
              method: "PUT",
              responseType: "empty",
              signal,
              body: JSON.stringify({
                uris: queue.slice(index).map((t) => t.uri),
                position_ms: position,
              }),
            });
          }
        });
      });
    },
    [sides, deviceId, run, player],
  );

  const started = useRef(false);
  useEffect(() => {
    if (started.current || !autoPlay) return;
    started.current = true;
    void playAt("A", 0);
  }, [playAt, autoPlay]);

  const lift = () =>
    run(async () => {
      await pausePending.current;
      await sdkCommand(player.pause(), "pause");
      if (!alive.current) return;
      holdSide.current = true;
      setPlayback((s) => (s ? { ...s, paused: true } : s));
    });

  const drop = (nextAngle: number) => {
    setDragging(false);
    if (nextAngle < NEEDLE_START) {
      void lift();
      return;
    }
    const position = ((nextAngle - NEEDLE_START) / (NEEDLE_END - NEEDLE_START)) * total;
    const destination = trackAtPosition(tracks, position);
    if (destination) void playAt(side, destination.index, destination.position);
  };

  const flip = () =>
    void run(async () => {
      await sdkCommand(player.pause(), "pause");
      if (!alive.current) return;
      holdSide.current = true;
      expectedSide.current = null;
      target.current = null;
      setPlayback((s) => (s ? { ...s, paused: true } : s));
      setEnded(false);
      setWaitingForNeedle(true);
      setFlipping(true);
      setSide((s) => (s === "A" ? "B" : "A"));
      flipTimer.current = setTimeout(() => {
        if (alive.current) setFlipping(false);
      }, 600);
    });

  const cover = album.images[0]?.url;
  const artwork = cover ? (
    <img
      src={cover}
      alt={t("{0} album cover", [album.name])}
      className="h-full w-full object-contain"
    />
  ) : (
    <div className="flex h-full items-center justify-center bg-muted font-display text-accent">
      {album.name}
    </div>
  );
  const sleeve = {
    title: album.name,
    artist: album.artists.map((a) => a.name).join(", "),
    year: album.release_date.slice(0, 4),
    label: album.label || "Spotify",
    sides: {
      A: sides.A.map((t) => ({ title: t.name, seconds: Math.floor(t.duration_ms / 1000) })),
      B: sides.B.map((t) => ({ title: t.name, seconds: Math.floor(t.duration_ms / 1000) })),
    },
  };
  const disabled = busy || flipping || !deviceId;
  const shownElapsed = dragging
    ? Math.max(0, ((dragAngle - NEEDLE_START) / (NEEDLE_END - NEEDLE_START)) * total)
    : elapsed;

  return (
    <section aria-label={t("Spotify vinyl player")} className="spotify-vinyl-player">
      {showHeading && (
        <div className="mb-8">
          <p className="font-display text-xs uppercase tracking-widest text-primary">
            {t("Now on the platter · Spotify")}
          </p>
          <h2 className="mt-2 text-3xl font-bold">{album.name}</h2>
          <p className="text-muted-foreground">
            {sleeve.artist} · {sleeve.year}
          </p>
        </div>
      )}
      {!!album.unavailableTracks && (
        <p role="status" className="mt-2 text-xs text-accent">
          {album.unavailableTracks} {t(" unavailable track(s) omitted in your Spotify region.")}
        </p>
      )}
      <div className="play-layout">
        <PlayerSurface artworkUrl={cover} colors={colors}>
          <TurntableDeck
            artwork={artwork}
            label="SPOTIFY"
            side={side}
            angle={angle}
            playing={playing}
            dragging={dragging}
            flipping={flipping}
            disabled={disabled}
            status={
              !deviceId
                ? "device offline"
                : dragging
                  ? "cueing…"
                  : busy
                    ? "connecting…"
                    : flipping
                      ? "flipping…"
                      : ended
                        ? "end of side"
                        : playing
                          ? "● playing"
                          : "drag the arm"
            }
            onDragStart={() => {
              setDragAngle(angle);
              setDragging(true);
              pausePending.current = sdkCommand(player.pause(), "pause")
                .then(() => true)
                .catch((e: unknown) => {
                  report(e);
                  return false;
                });
            }}
            onAngleChange={setDragAngle}
            onDrop={drop}
            onDragCancel={() => {
              setDragging(false);
            }}
          />
          <div className="record-player-summary">
            <div className="min-w-0">
              <p className="truncate font-display text-sm text-accent">
                {ended
                  ? t("End of side")
                  : trackIndex >= 0
                    ? `${side}${trackIndex + 1}. ${tracks[trackIndex]!.name}`
                    : t("Needle up")}
              </p>
              <p className="text-xs text-muted-foreground">
                {fmt(Math.floor(shownElapsed / 1000))} / {fmt(Math.floor(total / 1000))}{" "}
                {t("· Side {0}", [side])}
              </p>
            </div>
            <button
              onClick={flip}
              disabled={disabled || !sides.B.length || dragging}
              className="shrink-0 rounded-md border border-primary px-4 py-2 font-display text-xs uppercase text-primary transition hover:bg-primary hover:text-primary-foreground disabled:opacity-40"
            >
              {t("Flip to side {0}", [side === "A" ? "B" : "A"])}
            </button>
          </div>
          <div className="record-player-controls">
            <button
              disabled={disabled || dragging || trackIndex <= 0}
              onClick={() => void playAt(side, trackIndex - 1)}
              className="rounded border px-3 py-2 text-sm disabled:opacity-40"
            >
              {t("Prev")}
            </button>
            <button
              disabled={disabled || dragging || !tracks.length}
              onClick={() => {
                if (playing) void lift();
                else
                  void playAt(
                    side,
                    ended ? 0 : Math.max(0, trackIndex),
                    ended ? 0 : trackIndex >= 0 ? (playback?.position ?? 0) : 0,
                  );
              }}
              className="rounded bg-primary px-4 py-2 text-sm text-primary-foreground disabled:opacity-40"
            >
              {playing ? t("Lift needle") : t("Drop needle")}
            </button>
            <div className="flex gap-2">
              <button
                disabled={disabled || dragging || trackIndex < 0 || trackIndex >= tracks.length - 1}
                onClick={() => void playAt(side, trackIndex + 1)}
                className="rounded border px-3 py-2 text-sm disabled:opacity-40"
              >
                {t("Next")}
              </button>
              <SpotifyCollect album={album} recordId={recordId} />
            </div>
          </div>
          <ol aria-label={t("Side {0} tracks", [side])} className="record-track-list">
            {tracks.map((t, i) => (
              <li key={t.uri}>
                <button
                  disabled={disabled || dragging}
                  onClick={() => void playAt(side, i)}
                  aria-current={i === trackIndex ? "true" : undefined}
                  className={`flex w-full items-start justify-between gap-3 rounded px-3 py-1.5 text-left text-sm transition hover:bg-muted disabled:opacity-40 ${i === trackIndex ? "bg-muted text-accent" : ""}`}
                >
                  <span>
                    <span className="font-display text-muted-foreground">
                      {side}
                      {i + 1}
                    </span>{" "}
                    {t.name}
                  </span>
                  <span className="shrink-0 text-muted-foreground">
                    {fmt(Math.floor(t.duration_ms / 1000))}
                  </span>
                </button>
              </li>
            ))}
          </ol>
          {error && (
            <p role="alert" className="w-full max-w-[460px] text-sm text-destructive">
              {te(error)}
            </p>
          )}
        </PlayerSurface>
        <aside className="play-sleeve space-y-4">
          <RecordSleeve
            key={album.id}
            record={sleeve}
            artwork={artwork}
            footer={`${album.label || "Spotify"} · ${t("Virtual vinyl edition")}`}
          />
          <SleeveMetadata
            edition={t("{0} · {1} tracks · Virtual A/B sides", [sleeve.year, album.tracks.length])}
            label={album.label || ""}
          />
          <a
            href={`https://open.spotify.com/album/${album.id}`}
            target="_blank"
            rel="noreferrer"
            className="block text-center text-xs text-primary underline"
          >
            {t("Open album on Spotify ↗")}
          </a>
        </aside>
      </div>
    </section>
  );
}

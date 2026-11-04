import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import * as sp from "@/lib/spotify";
import { getSpotifyAlbum, type SpotifyAlbum, type SpotifyAlbumSummary } from "@/lib/spotify-record";
import { SpotifyRecordPlayer } from "@/components/SpotifyRecordPlayer";

export const Route = createFileRoute("/spotify")({
  head: () => ({
    meta: [
      { title: "Spotify Turntable — VinylGroove" },
      {
        name: "description",
        content:
          "Play Spotify albums with a draggable tonearm, virtual vinyl sides and a flippable sleeve.",
      },
      { property: "og:title", content: "Spotify Turntable — VinylGroove" },
      { property: "og:description", content: "Test real album playback through Spotify." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SpotifyPage,
});

function SpotifyPage() {
  const [clientId, setCid] = useState("");
  const [redirect, setRedirect] = useState("");
  const [authed, setAuthed] = useState(false);
  const [error, setError] = useState("");
  const [deviceId, setDeviceId] = useState("");
  const [album, setAlbum] = useState<SpotifyAlbum | null>(null);
  const [sdkPlayer, setSdkPlayer] = useState<sp.SpotifyPlayer | null>(null);
  const [loading, setLoading] = useState(false);
  const [searching, setSearching] = useState(false);
  const [q, setQ] = useState("");
  const [albums, setAlbums] = useState<SpotifyAlbumSummary[]>([]);
  const player = useRef<sp.SpotifyPlayer | null>(null);
  const albumRequest = useRef<AbortController | null>(null);
  const searchRequest = useRef<AbortController | null>(null);

  useEffect(
    () => () => {
      albumRequest.current?.abort();
      searchRequest.current?.abort();
    },
    [],
  );

  useEffect(() => {
    setCid(sp.getClientId());
    setRedirect(sp.redirectUri());
    const params = new URLSearchParams(window.location.search);
    const code = params.get("code");
    const run = async () => {
      if (code) {
        try {
          await sp.exchangeCode(code);
        } catch (e) {
          setError((e as Error).message);
        }
        window.history.replaceState({}, "", "/spotify");
      } else if (params.get("error")) setError(params.get("error")!);
      setAuthed(!!(await sp.getToken().catch(() => null)));
    };
    void run();
  }, []);

  useEffect(() => {
    if (!authed) return;
    let cancelled = false;
    void sp
      .loadSdk()
      .then(() => {
        if (cancelled) return;
        const S = (
          window as unknown as { Spotify: { Player: new (o: object) => sp.SpotifyPlayer } }
        ).Spotify;
        const p = new S.Player({
          name: "VinylGroove Turntable",
          getOAuthToken: (cb: (t: string) => void) =>
            void sp
              .getToken()
              .then((t) => {
                if (t) cb(t);
              })
              .catch((e: Error) => {
                if (!cancelled) setError(e.message);
              }),
          volume: 0.8,
        });
        p.addListener("ready", ({ device_id }) => {
          if (!cancelled) setDeviceId(device_id);
        });
        p.addListener("not_ready", () => {
          if (!cancelled) setDeviceId("");
        });
        p.addListener("account_error", () => setError("Spotify Premium is required for playback."));
        p.addListener("authentication_error", ({ message }: { message: string }) =>
          setError(message),
        );
        p.addListener("initialization_error", ({ message }: { message: string }) =>
          setError(message),
        );
        p.addListener("playback_error", ({ message }) => {
          if (!cancelled) setError(message);
        });
        p.addListener("autoplay_failed", () => {
          if (!cancelled) setError("Playback needs a click. Press Drop needle to continue.");
        });
        void p
          .connect()
          .then((connected) => {
            if (!connected && !cancelled)
              setError("Spotify could not connect. Please refresh and try again.");
          })
          .catch((e: Error) => {
            if (!cancelled) setError(e.message);
          });
        player.current = p;
        setSdkPlayer(p);
      })
      .catch((e: Error) => {
        if (!cancelled) setError(e.message);
      });
    return () => {
      cancelled = true;
      player.current?.disconnect();
    };
  }, [authed]);

  const search = async () => {
    if (!q.trim()) return;
    searchRequest.current?.abort();
    const request = new AbortController();
    searchRequest.current = request;
    setError("");
    setSearching(true);
    try {
      const r = await sp.api<{ albums: { items: SpotifyAlbumSummary[] } }>(
        `/search?type=album&limit=10&q=${encodeURIComponent(q.trim())}`,
        { signal: request.signal },
      );
      if (!request.signal.aborted) setAlbums(r.albums.items.filter(Boolean));
    } catch (e) {
      if (!request.signal.aborted) setError((e as Error).message);
    } finally {
      if (!request.signal.aborted) setSearching(false);
    }
  };

  const playAlbum = async (selected: SpotifyAlbumSummary) => {
    if (!player.current || !deviceId) return;
    albumRequest.current?.abort();
    const request = new AbortController();
    albumRequest.current = request;
    setError("");
    setLoading(true);
    try {
      // Activate audio during the user's click, before fetching album metadata.
      await player.current.activateElement();
      const record = await getSpotifyAlbum(selected.id, request.signal);
      if (!record.tracks.length)
        throw new Error("This album has no playable tracks in your region.");
      if (request.signal.aborted) return;
      await player.current.pause();
      if (!request.signal.aborted) setAlbum(record);
    } catch (e) {
      if (!request.signal.aborted) setError((e as Error).message);
    } finally {
      if (!request.signal.aborted) setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <p className="font-display text-xs uppercase tracking-widest text-primary">Spotify</p>
      <h1 className="mb-6 text-3xl font-bold">Your Spotify turntable</h1>

      {!authed ? (
        <div className="space-y-4 rounded-md border border-border bg-card p-6">
          <ol className="list-decimal space-y-2 pl-5 text-sm text-muted-foreground">
            <li>
              Create an app at{" "}
              <a
                className="text-primary underline"
                href="https://developer.spotify.com/dashboard"
                target="_blank"
                rel="noreferrer"
              >
                developer.spotify.com/dashboard
              </a>{" "}
              and tick “Web API” and “Web Playback SDK”.
            </li>
            <li>
              Add this Redirect URI:{" "}
              <code className="rounded bg-muted px-1 text-foreground">{redirect}</code>
            </li>
            <li>Under User Management, add your Spotify email. A Premium account is needed.</li>
            <li>Paste the app's Client ID below.</li>
          </ol>
          <div className="flex gap-2">
            <input
              value={clientId}
              onChange={(e) => setCid(e.target.value)}
              placeholder="Client ID"
              className="min-w-0 flex-1 rounded border border-input bg-background px-3 py-2 font-mono text-sm"
            />
            <button
              disabled={!clientId}
              onClick={() => {
                sp.setClientId(clientId);
                void sp.login().catch((e: Error) => setError(e.message));
              }}
              className="rounded bg-primary px-4 py-2 font-display text-sm text-primary-foreground disabled:opacity-50"
            >
              Connect Spotify
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="mb-8 flex flex-wrap items-center justify-between gap-3">
            <p role="status" className="text-sm text-muted-foreground">
              {loading
                ? "Loading the record…"
                : deviceId
                  ? "Turntable ready · drag the arm to cue a track"
                  : "Connecting your Spotify turntable…"}
            </p>
            <button
              onClick={() => {
                sp.logout();
                location.reload();
              }}
              className="text-xs text-muted-foreground underline"
            >
              Disconnect
            </button>
          </div>
          {album && sdkPlayer ? (
            <SpotifyRecordPlayer
              key={album.id}
              album={album}
              player={sdkPlayer}
              deviceId={deviceId}
            />
          ) : (
            <div className="rounded-lg border border-dashed bg-card px-6 py-16 text-center">
              <h2 className="font-display text-xl">Pick your first record</h2>
              <p className="mt-3 text-sm text-muted-foreground">
                Search for an album below, then place it on the turntable.
              </p>
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void search();
            }}
            className="mt-10 flex gap-2"
          >
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              aria-label="Search albums"
              placeholder="Search an album…"
              className="min-w-0 flex-1 rounded border border-input bg-background px-3 py-2 text-sm"
            />
            <button
              disabled={searching || !q.trim()}
              className="rounded bg-primary px-4 py-2 text-sm text-primary-foreground disabled:opacity-40"
            >
              {searching ? "Searching…" : "Search"}
            </button>
          </form>
          <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
            {albums.map((a) => (
              <button
                key={a.id}
                onClick={() => void playAlbum(a)}
                disabled={!deviceId || loading || a.id === album?.id}
                className="text-left disabled:opacity-50"
              >
                <img
                  src={a.images[0]?.url}
                  alt={a.name}
                  className="aspect-square w-full rounded-sm object-contain shadow-record transition hover:-translate-y-1"
                />
                <p className="mt-2 truncate text-sm font-medium">
                  {a.name}
                  {a.id === album?.id ? " · On the platter" : ""}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {a.artists.map((x) => x.name).join(", ")}
                </p>
              </button>
            ))}
          </div>
        </>
      )}
      {error && (
        <p role="alert" className="mt-4 text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

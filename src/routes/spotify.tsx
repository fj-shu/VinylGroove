import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import * as sp from "@/lib/spotify";

export const Route = createFileRoute("/spotify")({
  head: () => ({
    meta: [
      { title: "Spotify test deck — Wax Universe" },
      { name: "description", content: "Connect Spotify and test real album playback on the Wax Universe turntable." },
      { property: "og:title", content: "Spotify test deck — Wax Universe" },
      { property: "og:description", content: "Test real album playback through Spotify." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SpotifyPage,
});

type Album = { id: string; uri: string; name: string; artists: { name: string }[]; images: { url: string }[] };
type PlayerState = { paused: boolean; position: number; duration: number; track_window: { current_track: { name: string; album: { images: { url: string }[] } } } };
type SpPlayer = {
  connect(): Promise<boolean>; disconnect(): void; togglePlay(): Promise<void>; seek(ms: number): Promise<void>;
  nextTrack(): Promise<void>; previousTrack(): Promise<void>; activateElement(): Promise<void>;
  addListener(ev: string, cb: (x: never) => void): void;
};

function SpotifyPage() {
  const [clientId, setCid] = useState("");
  const [redirect, setRedirect] = useState("");
  const [authed, setAuthed] = useState(false);
  const [error, setError] = useState("");
  const [deviceId, setDeviceId] = useState("");
  const [state, setState] = useState<PlayerState | null>(null);
  const [q, setQ] = useState("");
  const [albums, setAlbums] = useState<Album[]>([]);
  const player = useRef<SpPlayer | null>(null);

  useEffect(() => {
    setCid(sp.getClientId());
    setRedirect(sp.redirectUri());
    const params = new URLSearchParams(window.location.search);
    const code = params.get("code");
    const run = async () => {
      if (code) {
        try { await sp.exchangeCode(code); } catch (e) { setError((e as Error).message); }
        window.history.replaceState({}, "", "/spotify");
      } else if (params.get("error")) setError(params.get("error")!);
      setAuthed(!!(await sp.getToken().catch(() => null)));
    };
    void run();
  }, []);

  useEffect(() => {
    if (!authed) return;
    let cancelled = false;
    void sp.loadSdk().then(() => {
      if (cancelled) return;
      const S = (window as unknown as { Spotify: { Player: new (o: object) => SpPlayer } }).Spotify;
      const p = new S.Player({ name: "Wax Universe Turntable", getOAuthToken: (cb: (t: string) => void) => void sp.getToken().then((t) => t && cb(t)), volume: 0.8 });
      p.addListener("ready", ({ device_id }: { device_id: string }) => setDeviceId(device_id));
      p.addListener("player_state_changed", (s: PlayerState) => setState(s));
      p.addListener("account_error", () => setError("Spotify Premium is required for playback."));
      p.addListener("authentication_error", ({ message }: { message: string }) => setError(message));
      p.addListener("initialization_error", ({ message }: { message: string }) => setError(message));
      void p.connect();
      player.current = p;
    });
    return () => { cancelled = true; player.current?.disconnect(); };
  }, [authed]);

  // tick position while playing
  useEffect(() => {
    if (!state || state.paused) return;
    const t = setInterval(() => setState((s) => (s ? { ...s, position: Math.min(s.duration, s.position + 500) } : s)), 500);
    return () => clearInterval(t);
  }, [state?.paused, state?.track_window.current_track.name]);

  const search = async () => {
    setError("");
    try {
      const r = await sp.api<{ albums: { items: Album[] } }>(`/search?type=album&limit=10&q=${encodeURIComponent(q.trim())}`);
      setAlbums(r.albums.items.filter(Boolean));
    } catch (e) { setError((e as Error).message); }
  };

  const playAlbum = async (a: Album) => {
    setError("");
    try {
      await player.current?.activateElement();
      await sp.api(`/me/player/play?device_id=${deviceId}`, { method: "PUT", body: JSON.stringify({ context_uri: a.uri }) });
    } catch (e) { setError((e as Error).message); }
  };

  const track = state?.track_window.current_track;
  const cover = track?.album.images[0]?.url;

  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <p className="font-display text-xs uppercase tracking-widest text-primary">Test deck</p>
      <h1 className="mb-6 text-3xl font-bold">Spotify playback</h1>

      {!authed ? (
        <div className="space-y-4 rounded-md border border-border bg-card p-6">
          <ol className="list-decimal space-y-2 pl-5 text-sm text-muted-foreground">
            <li>Create an app at <a className="text-primary underline" href="https://developer.spotify.com/dashboard" target="_blank" rel="noreferrer">developer.spotify.com/dashboard</a> and tick “Web API” and “Web Playback SDK”.</li>
            <li>Add this Redirect URI: <code className="rounded bg-muted px-1 text-foreground">{redirect}</code></li>
            <li>Under User Management, add your Spotify email. A Premium account is needed.</li>
            <li>Paste the app's Client ID below.</li>
          </ol>
          <div className="flex gap-2">
            <input value={clientId} onChange={(e) => setCid(e.target.value)} placeholder="Client ID" className="flex-1 rounded border border-input bg-background px-3 py-2 font-mono text-sm" />
            <button disabled={!clientId} onClick={() => { sp.setClientId(clientId); void sp.login(); }} className="rounded bg-primary px-4 py-2 font-display text-sm text-primary-foreground disabled:opacity-50">Connect Spotify</button>
          </div>
        </div>
      ) : (
        <>
          <div className="grid items-center gap-10 md:grid-cols-[320px_1fr]">
            <div className="relative aspect-square rounded-full bg-foreground shadow-record" style={{ animation: state && !state.paused ? "spin 1.8s linear infinite" : undefined }}>
              <div className="absolute inset-[6%] rounded-full" style={{ background: "repeating-radial-gradient(circle, transparent 0 3px, hsl(0 0% 100% / 0.05) 3px 4px)" }} />
              {cover && <img src={cover} alt="" className="absolute inset-[33%] rounded-full object-cover" />}
              <div className="absolute inset-[48.5%] rounded-full bg-background" />
            </div>
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">{deviceId ? "Turntable ready" : "Warming up the turntable…"}</p>
              <h2 className="text-2xl font-bold">{track?.name ?? "No record playing"}</h2>
              {state && (
                <>
                  <input type="range" min={0} max={state.duration} value={state.position} onChange={(e) => { const v = +e.target.value; setState({ ...state, position: v }); void player.current?.seek(v); }} className="w-full accent-[hsl(var(--primary))]" aria-label="Needle position" />
                  <div className="flex gap-2">
                    <button onClick={() => void player.current?.previousTrack()} className="rounded border border-border px-3 py-2 text-sm">Prev</button>
                    <button onClick={() => void player.current?.togglePlay()} className="rounded bg-primary px-4 py-2 text-sm text-primary-foreground">{state.paused ? "Drop needle" : "Lift needle"}</button>
                    <button onClick={() => void player.current?.nextTrack()} className="rounded border border-border px-3 py-2 text-sm">Next</button>
                  </div>
                </>
              )}
              <button onClick={() => { sp.logout(); location.reload(); }} className="text-xs text-muted-foreground underline">Disconnect</button>
            </div>
          </div>

          <form onSubmit={(e) => { e.preventDefault(); void search(); }} className="mt-10 flex gap-2">
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search an album…" className="flex-1 rounded border border-input bg-background px-3 py-2 text-sm" />
            <button className="rounded bg-primary px-4 py-2 text-sm text-primary-foreground">Search</button>
          </form>
          <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
            {albums.map((a) => (
              <button key={a.id} onClick={() => void playAlbum(a)} disabled={!deviceId} className="text-left disabled:opacity-50">
                <img src={a.images[0]?.url} alt={a.name} className="aspect-square w-full rounded-sm object-cover shadow-record transition hover:-translate-y-1" />
                <p className="mt-2 truncate text-sm font-medium">{a.name}</p>
                <p className="truncate text-xs text-muted-foreground">{a.artists.map((x) => x.name).join(", ")}</p>
              </button>
            ))}
          </div>
        </>
      )}
      {error && <p className="mt-4 text-sm text-destructive">{error}</p>}
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
    </div>
  );
}

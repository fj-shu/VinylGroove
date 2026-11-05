import { useCallback, useEffect, useRef, useState } from "react";
import * as sp from "@/lib/spotify";
import { getSpotifyAlbum, type SpotifyAlbum, type SpotifyAlbumSummary } from "@/lib/spotify-record";
import { linkedSpotifyAlbum, linkSpotifyAlbum, parseSpotifyAlbumId, searchSpotifyAlbums } from "@/lib/spotify-catalog";
import type { Record as VinylRecord } from "@/lib/records";
import { SpotifyRecordPlayer } from "./SpotifyRecordPlayer";

export function SpotifyTurntable({ record }: { record?: VinylRecord }) {
  const recordId = record?.id;
  const [clientId, setClientId] = useState("");
  const [redirect, setRedirect] = useState("");
  const [authed, setAuthed] = useState(false);
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [deviceId, setDeviceId] = useState("");
  const [sdkPlayer, setSdkPlayer] = useState<sp.SpotifyPlayer | null>(null);
  const [connectionAttempt, setConnectionAttempt] = useState(0);
  const [album, setAlbum] = useState<SpotifyAlbum | null>(null);
  const [autoPlay, setAutoPlay] = useState(false);
  const [savedAlbum, setSavedAlbum] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState(record ? `${record.artist} ${record.title}` : "");
  const [albums, setAlbums] = useState<SpotifyAlbumSummary[]>([]);
  const [lastQuery, setLastQuery] = useState("");
  const [nextOffset, setNextOffset] = useState<number | null>(null);
  const [searched, setSearched] = useState(false);
  const player = useRef<sp.SpotifyPlayer | null>(null);
  const albumRequest = useRef<AbortController | null>(null);
  const searchRequest = useRef<AbortController | null>(null);
  const boot = useRef<Promise<{ authed: boolean; returnTo?: string; error?: string }> | null>(null);

  useEffect(() => {
    let cancelled = false;
    setClientId(sp.getClientId());
    setRedirect(sp.redirectUri());
    setSavedAlbum(recordId ? linkedSpotifyAlbum(recordId) : null);
    boot.current ??= (async () => {
      try {
        const params = new URLSearchParams(window.location.search);
        if (window.location.pathname === "/spotify" && (params.has("code") || params.has("error"))) {
          const returnTo = await sp.completeLogin(window.location.search);
          window.history.replaceState({}, "", "/spotify");
          return { authed: true, returnTo };
        }
        return { authed: !!(await sp.getToken()) };
      } catch (e) {
        if (window.location.pathname === "/spotify") window.history.replaceState({}, "", "/spotify");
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
  }, [recordId]);

  useEffect(() => {
    if (!authed) return;
    let cancelled = false;
    let instance: sp.SpotifyPlayer | null = null;
    setDeviceId("");
    setSdkPlayer(null);
    void (async () => {
      await sp.loadSdk();
      if (cancelled) return;
      const sdk = (window as unknown as { Spotify: { Player: new (options: object) => sp.SpotifyPlayer } }).Spotify;
      const report = ({ message }: { message: string }) => { if (!cancelled) setError(message); };
      const p = new sdk.Player({
        name: "VinylGroove Turntable",
        getOAuthToken: (callback: (token: string) => void) => {
          void sp.getToken().then((token) => {
            if (cancelled) return;
            if (token) callback(token);
            else setError("Your Spotify session expired. Disconnect and connect again.");
          }).catch((e: Error) => report(e));
        },
        volume: 0.8,
      });
      instance = p;
      player.current = p;
      p.addListener("ready", ({ device_id }) => { if (!cancelled) setDeviceId(device_id); });
      p.addListener("not_ready", () => { if (!cancelled) setDeviceId(""); });
      p.addListener("account_error", () => report({ message: "Spotify Premium is required for playback. Each tester needs their own Premium account." }));
      p.addListener("authentication_error", report);
      p.addListener("initialization_error", report);
      p.addListener("playback_error", report);
      p.addListener("autoplay_failed", () => report({ message: "Press Drop needle to allow Spotify audio in this browser." }));
      setSdkPlayer(p);
      if (!(await p.connect()) && !cancelled) setError("Spotify could not connect. Try connecting the turntable again.");
    })().catch((e: Error) => { if (!cancelled) setError(e.message); });
    return () => {
      cancelled = true;
      player.current = null;
      albumRequest.current?.abort();
      if (instance) {
        const previous = instance;
        void previous.pause().catch(() => {}).finally(() => previous.disconnect());
      }
    };
  }, [authed, connectionAttempt]);

  const loadAlbum = useCallback(async (id: string, start: boolean, remember: boolean) => {
    const p = player.current;
    if (!p || !deviceId) return;
    albumRequest.current?.abort();
    const request = new AbortController();
    albumRequest.current = request;
    setError("");
    setNotice("");
    setLoading(true);
    try {
      if (start) await p.activateElement();
      const selected = await getSpotifyAlbum(id, request.signal);
      if (!selected.tracks.length) throw new Error("This album has no playable tracks in your region. Choose another edition or use simulated audio.");
      if (request.signal.aborted) return;
      await p.pause();
      if (request.signal.aborted) return;
      if (remember && recordId) {
        try { linkSpotifyAlbum(recordId, selected.id); }
        catch { setNotice("This edition will play, but your browser could not save its link."); }
      }
      setAutoPlay(start);
      setAlbum(selected);
    } catch (e) {
      if (!request.signal.aborted) setError((e as Error).message);
    } finally {
      if (!request.signal.aborted) setLoading(false);
    }
  }, [deviceId, recordId]);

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
      setAlbums((previous) => offset ? [...previous, ...result.items.filter((item) => !previous.some((a) => a.id === item.id))] : result.items);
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
    albumRequest.current?.abort();
    searchRequest.current?.abort();
    sp.logout();
    setAuthed(false);
    setAlbum(null);
    setAlbums([]);
    setSavedAlbum(null);
    setDeviceId("");
    setError("");
    setLoading(false);
    setSearching(false);
  };

  return (
    <section aria-label="Spotify playback" className="min-w-0 space-y-6">
      {checking ? <p role="status" className="text-sm text-muted-foreground">Checking your Spotify connection…</p> : !authed ? (
        <div className="space-y-4 rounded-lg border bg-card p-5 sm:p-6">
          <h2 className="font-display text-lg">Connect Spotify to play this record</h2>
          <p className="text-sm text-muted-foreground">Each listener needs Spotify Premium and access to this test app.</p>
          <details className="text-sm text-muted-foreground">
            <summary className="cursor-pointer text-primary">App owner setup</summary>
            <ol className="mt-3 list-decimal space-y-2 pl-5">
              <li>Create an app in the <a href="https://developer.spotify.com/dashboard" target="_blank" rel="noreferrer" className="text-primary underline">Spotify Developer Dashboard</a> with Web API and Web Playback SDK enabled.</li>
              <li>Register this exact Redirect URI: <code className="break-all rounded bg-muted px-1 text-foreground">{redirect}</code>. Use 127.0.0.1 for local testing or HTTPS when deployed.</li>
              <li>In Users Management, add the testers' Spotify emails. Development mode supports up to 5 users; the app owner also needs Premium.</li>
              <li>Enter the app's Client ID below. Share the same app with your testers.</li>
            </ol>
          </details>
          <form onSubmit={(event) => {
            event.preventDefault();
            sp.setClientId(clientId);
            const returnTo = recordId ? `/play?${new URLSearchParams({ record: recordId, source: "spotify" })}` : "/spotify";
            void sp.login(returnTo).catch((e: Error) => setError(e.message));
          }} className="flex flex-wrap gap-2">
            <label className="sr-only" htmlFor="spotify-client-id">Spotify Client ID</label>
            <input id="spotify-client-id" value={clientId} onChange={(e) => setClientId(e.target.value)} placeholder="Spotify Client ID" autoComplete="off" className="min-w-0 flex-[1_1_200px] rounded border border-input bg-background px-3 py-2 font-mono text-sm" />
            <button disabled={!clientId.trim()} className="rounded bg-primary px-4 py-2 font-display text-sm text-primary-foreground disabled:opacity-50">Connect Spotify</button>
          </form>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p role="status" className="text-sm text-muted-foreground">{loading ? "Loading your Spotify edition…" : deviceId ? "Spotify connected · drop the needle to play" : "Connecting your Spotify turntable…"}</p>
            <div className="flex gap-4 text-xs">
              {!deviceId && <button onClick={() => { setError(""); setConnectionAttempt((n) => n + 1); }} className="text-primary underline">Retry connection</button>}
              <button onClick={disconnect} className="text-muted-foreground underline">Disconnect Spotify</button>
            </div>
          </div>
          {album && sdkPlayer ? (
            <div className="space-y-4">
              {recordId && <p className="text-xs text-muted-foreground">Spotify edition linked to this record in this browser. Playback uses Spotify's track list and timing.</p>}
              <SpotifyRecordPlayer key={`${recordId ?? "search"}:${album.id}`} album={album} player={sdkPlayer} deviceId={deviceId} autoPlay={autoPlay} />
            </div>
          ) : (
            <div className="rounded-lg border border-dashed bg-card p-6 text-sm text-muted-foreground">
              {savedAlbum ? <>Your linked Spotify edition will load when the player is ready. <button disabled={!deviceId || loading} onClick={() => void loadAlbum(savedAlbum, false, false)} className="text-primary underline disabled:opacity-50">Retry loading</button></> : record ? <>Find this album below and choose the matching edition. Check the artist, year and track count, especially for Deluxe or Expanded releases. Your choice will be remembered in this browser.</> : "Search for an album below, then place it on the turntable."}
            </div>
          )}
          <div className="space-y-4 border-t pt-6">
            <h2 className="font-display text-base">{recordId ? album ? "Choose a different Spotify edition" : "Find this record on Spotify" : "Find a Spotify album"}</h2>
            <form onSubmit={(event) => { event.preventDefault(); void search(); }} className="flex gap-2">
              <label className="sr-only" htmlFor="spotify-album-search">Search albums or paste a Spotify album link</label>
              <input id="spotify-album-search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Album / artist, or Spotify album link…" className="min-w-0 flex-1 rounded border border-input bg-background px-3 py-2 text-sm" />
              <button disabled={searching || !query.trim()} className="rounded bg-primary px-4 py-2 text-sm text-primary-foreground disabled:opacity-40">{searching ? "Searching…" : "Search"}</button>
            </form>
            {searched && !albums.length && <p role="status" className="text-sm text-muted-foreground">No Spotify albums found. Try the artist and a shorter title, or paste the album's Spotify link. Availability can vary by region and release date.</p>}
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              {albums.map((item) => (
                <button key={item.id} onClick={() => void loadAlbum(item.id, true, true)} disabled={!deviceId || loading || item.id === album?.id} className="min-w-0 text-left disabled:opacity-50">
                  {item.images[0] && <img src={item.images[0].url} alt={`${item.name} cover`} loading="lazy" className="aspect-square w-full rounded-sm object-contain shadow-record" />}
                  <p className="mt-2 text-sm font-medium">{item.name}</p>
                  <p className="text-xs text-muted-foreground">{item.artists.map((artist) => artist.name).join(", ")}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{[item.release_date?.slice(0, 4), item.total_tracks !== undefined ? `${item.total_tracks} tracks` : null].filter(Boolean).join(" · ")}</p>
                  <p className="mt-2 text-xs text-primary">{item.id === album?.id ? "On the platter" : recordId ? "Use this edition →" : "Play album →"}</p>
                </button>
              ))}
            </div>
            {nextOffset !== null && <button disabled={searching} onClick={() => void search(nextOffset)} className="text-sm text-primary underline disabled:opacity-50">More results</button>}
          </div>
        </>
      )}
      {notice && <p role="status" className="text-sm text-muted-foreground">{notice}</p>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </section>
  );
}

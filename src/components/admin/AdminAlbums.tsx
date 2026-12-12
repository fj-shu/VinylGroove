import { useI18n } from "@/lib/language-context";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { adminMutation, adminQuery } from "@/lib/catalog.functions";
import { unwrap } from "@/lib/catalog-client";
import { catalogAlbumRecord, compareTracklists, type CatalogAlbum } from "@/lib/catalog-model";
import { RecordCover } from "@/components/RecordCover";
import { getSpotifyAlbum, type SpotifyAlbum, type SpotifyAlbumSummary } from "@/lib/spotify-record";
import { parseSpotifyAlbumId, searchSpotifyAlbums } from "@/lib/spotify-catalog";
import * as sp from "@/lib/spotify";
import { adminButton, adminInput, adminSecondary } from "./AdminShell";
import { useAdminAlbums } from "./admin-data";

type SearchResult = { type: "master" | "release"; id: number; title: string; thumb: string };
export function AdminAlbumLibrary({
  onAdd,
  selectedIds = [],
}: {
  onAdd?: (album: CatalogAlbum) => void;
  selectedIds?: string[];
}) {
  const { t, te } = useI18n();

  const albums = useAdminAlbums(),
    queryClient = useQueryClient();
  const [query, setQuery] = useState(""),
    [filter, setFilter] = useState(""),
    [results, setResults] = useState<SearchResult[]>([]),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState("");
  const [linking, setLinking] = useState<CatalogAlbum | null>(null);
  const update = (album: CatalogAlbum) => {
    try {
      localStorage.setItem("vinylgroove.catalog.changed", String(Date.now()));
    } catch {
      /* cross-tab notifications are optional */
    }
    return queryClient.setQueryData<CatalogAlbum[]>(["admin", "albums"], (old) => [
      album,
      ...(old ?? []).filter((a) => a.id !== album.id),
    ]);
  };
  return (
    <section className="min-w-0 space-y-6">
      <div>
        <h1 className="text-2xl font-bold">
          {onAdd ? t("Add albums to this shop") : t("Album library")}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {t(
            "Reuse albums across shops. Collection items are based on the album and its songs, not physical pressing variants.",
          )}
        </p>
      </div>
      <form
        className="space-y-3 rounded border bg-card p-4"
        onSubmit={async (event) => {
          event.preventDefault();
          setError("");
          setBusy(true);
          setNotice("");
          try {
            setResults(
              unwrap<SearchResult[]>(await adminQuery({ data: { kind: "discogs", query } })),
            );
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <label className="block text-sm" htmlFor="discogs-search">
          {t("Discogs album / artist search or source URL")}
        </label>
        <div className="flex gap-2">
          <input
            id="discogs-search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("Artist and album, or a Discogs link")}
            className={adminInput}
          />
          <button className={adminButton} disabled={busy || !query.trim()}>
            {busy ? t("Working…") : t("Search Discogs")}
          </button>
        </div>
        {results.map((result) => (
          <div
            key={`${result.type}:${result.id}`}
            className="flex flex-wrap items-center justify-between gap-3 border-t pt-3"
          >
            <div>
              <p className="text-sm">{result.title}</p>
              <a
                href={`https://www.discogs.com/${result.type}/${result.id}`}
                target="_blank"
                rel="noreferrer"
                className="text-xs text-primary underline"
              >
                {t("View source ↗")}
              </a>
            </div>
            <button
              type="button"
              className={adminSecondary}
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                setError("");
                try {
                  const album = unwrap<CatalogAlbum>(
                    await adminMutation({
                      data: { kind: "import", sourceType: result.type, sourceId: result.id },
                    }),
                  );
                  update(album);
                  setNotice(
                    "Imported or reused the matching album. Shop drafts are unchanged until you add it.",
                  );
                } catch (e) {
                  setError((e as Error).message);
                } finally {
                  setBusy(false);
                }
              }}
            >
              {t("Import album")}
            </button>
          </div>
        ))}
        <p className="text-xs text-muted-foreground">
          {t(
            "Discogs source links supply metadata; you do not need to select a country, pressing or format. Live/remix recordings remain distinct.",
          )}
        </p>
      </form>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {te(error)}
        </p>
      )}
      {notice && (
        <p role="status" className="text-sm text-primary">
          {t(notice)}
        </p>
      )}
      <label className="block space-y-2 text-sm">
        <span>{t("Filter your album library")}</span>
        <input
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          className={adminInput}
          placeholder={t("Title or artist")}
        />
      </label>
      {albums.isLoading && <p role="status">{t("Loading album library…")}</p>}
      {albums.error && <p role="alert">{te(albums.error.message)}</p>}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {albums.data
          ?.filter((a) =>
            `${a.metadata?.title ?? a.id} ${a.metadata?.artist ?? ""}`
              .toLowerCase()
              .includes(filter.toLowerCase()),
          )
          .map((album) => (
            <article key={album.id} className="min-w-0 rounded border bg-card p-4">
              <div className="flex gap-3">
                <RecordCover
                  record={catalogAlbumRecord(album)}
                  className="h-20 w-20 shrink-0 rounded"
                />
                <div className="min-w-0">
                  <h2 className="font-medium">
                    {album.metadata?.title ?? t("Metadata unavailable")}
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    {album.metadata?.artist ?? album.id}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {album.metadata?.tracks.length ?? "—"} {t(" songs ·")}{" "}
                    {album.spotify?.status === "confirmed"
                      ? t("Spotify confirmed")
                      : album.spotify?.status === "needs_review"
                        ? t("Spotify needs review")
                        : t("Spotify not linked")}
                  </p>
                </div>
              </div>
              {album.metadata && (
                <details className="mt-3 text-xs">
                  <summary className="cursor-pointer text-primary">
                    {t("Track list and source")}
                  </summary>
                  <ol className="my-2 list-decimal space-y-1 pl-5">
                    {album.metadata.tracks.map((track, i) => (
                      <li key={i}>{track.title}</li>
                    ))}
                  </ol>
                  {album.metadata.sources.map((source) => (
                    <a
                      key={source.url}
                      href={source.url}
                      target="_blank"
                      rel="noreferrer"
                      className="mr-3 text-primary underline"
                    >
                      {source.label} ↗
                    </a>
                  ))}
                </details>
              )}
              {onAdd ? (
                <button
                  disabled={selectedIds.includes(album.id)}
                  className={`${adminSecondary} mt-4`}
                  onClick={() => onAdd(album)}
                >
                  {selectedIds.includes(album.id) ? t("Already in shop") : t("Add to shop")}
                </button>
              ) : (
                <button
                  className={`${adminSecondary} mt-4`}
                  disabled={!album.metadata}
                  onClick={() => setLinking(album)}
                >
                  {t("Match Spotify")}
                </button>
              )}
            </article>
          ))}
      </div>
      {onAdd && (
        <p className="text-sm text-muted-foreground">
          {t("Manage Spotify links in the")}{" "}
          <a
            href="/admin/albums"
            target="_blank"
            rel="noreferrer"
            className="text-primary underline"
          >
            {t("album library ↗")}
          </a>
          {t(". It opens separately so this shop editor stays intact.")}
        </p>
      )}
      {linking && (
        <SpotifyMatcher
          album={albums.data?.find((album) => album.id === linking.id) ?? linking}
          onClose={() => setLinking(null)}
          onSaved={(album) => {
            update(album);
            setLinking(null);
            setNotice(
              "Shared Spotify mapping confirmed. Visitors cannot change this catalog link.",
            );
          }}
        />
      )}
    </section>
  );
}

function SpotifyMatcher({
  album,
  onClose,
  onSaved,
}: {
  album: CatalogAlbum;
  onClose: () => void;
  onSaved: (album: CatalogAlbum) => void;
}) {
  const { t, te } = useI18n();

  const [connected, setConnected] = useState(false),
    [clientId, setClientId] = useState(""),
    [query, setQuery] = useState(`${album.metadata?.artist ?? ""} ${album.metadata?.title ?? ""}`),
    [results, setResults] = useState<SpotifyAlbumSummary[]>([]),
    [candidate, setCandidate] = useState<SpotifyAlbum | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [reviewed, setReviewed] = useState(false);
  useEffect(() => {
    setClientId(sp.getClientId());
    void sp
      .getToken()
      .then((t) => setConnected(!!t))
      .catch((e: Error) => setError(e.message));
  }, []);
  const tracks = (candidate?.allTracks ?? candidate?.tracks ?? []).map((t) => ({ title: t.name }));
  const comparison = compareTracklists(album.metadata?.tracks ?? [], tracks);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/85 p-4">
      <section
        role="dialog"
        aria-modal="true"
        aria-label={t("Match Spotify album")}
        className="max-h-[90dvh] w-full max-w-3xl space-y-4 overflow-y-auto rounded border bg-card p-5"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold">{t("Match Spotify")}</h2>
            <p className="text-sm text-muted-foreground">
              {album.metadata?.artist} — {album.metadata?.title}
            </p>
          </div>
          <button onClick={onClose} className={adminSecondary}>
            {t("Close")}
          </button>
        </div>
        {!connected ? (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              {t(
                "Connect the catalog owner's Spotify account. After authorization you will return to the album library; choose Match Spotify again.",
              )}
            </p>
            <label className="block space-y-2 text-sm">
              <span>{t("Spotify Client ID")}</span>
              <input
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                className={adminInput}
              />
            </label>
            <button
              className={adminButton}
              onClick={() => {
                sp.setClientId(clientId);
                void sp.login("/admin/albums").catch((e: Error) => setError(e.message));
              }}
            >
              {t("Connect Spotify")}
            </button>
          </div>
        ) : (
          <>
            <form
              className="flex gap-2"
              onSubmit={async (event) => {
                event.preventDefault();
                setBusy(true);
                setError("");
                setCandidate(null);
                setReviewed(false);
                try {
                  const id = parseSpotifyAlbumId(query);
                  setResults(
                    id ? [await getSpotifyAlbum(id)] : (await searchSpotifyAlbums(query)).items,
                  );
                } catch (e) {
                  setError((e as Error).message);
                } finally {
                  setBusy(false);
                }
              }}
            >
              <input
                aria-label={t("Spotify album search")}
                className={adminInput}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <button disabled={busy} className={adminButton}>
                {t("Search Spotify")}
              </button>
            </form>
            <div className="space-y-2">
              {results.map((result) => (
                <button
                  className="block w-full rounded border p-3 text-left text-sm hover:bg-muted"
                  key={result.id}
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    setError("");
                    setReviewed(false);
                    try {
                      setCandidate(await getSpotifyAlbum(result.id));
                    } catch (e) {
                      setError((e as Error).message);
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  {result.name} · {result.artists.map((a) => a.name).join(", ")} ·{" "}
                  {result.total_tracks ?? "?"} {t(" songs")}
                </button>
              ))}
            </div>
            {candidate && (
              <div className="space-y-3 rounded border p-4">
                <h3 className="font-medium">
                  {candidate.name} — {candidate.artists.map((a) => a.name).join(", ")}
                </h3>
                <p className="text-sm text-muted-foreground">
                  {tracks.length}{" "}
                  {t(
                    " songs. Track order and remaster labels are ignored; duplicate counts, live and remix versions are checked.",
                  )}
                </p>
                <p
                  role="status"
                  className={
                    comparison.matches ? "text-sm text-primary" : "text-sm text-destructive"
                  }
                >
                  {comparison.matches
                    ? t("Song lists match.")
                    : t("Song lists differ. Missing: {0}. Extra: {1}.", [
                        comparison.missing.join(", ") || "none",
                        comparison.extra.join(", ") || "none",
                      ])}
                </p>
                <ol className="max-h-48 list-decimal overflow-auto pl-5 text-sm">
                  {tracks.map((t, i) => (
                    <li key={i}>{t.title}</li>
                  ))}
                </ol>
                <label className="flex items-start gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={reviewed}
                    onChange={(e) => setReviewed(e.target.checked)}
                  />
                  <span>
                    {t("I checked the artist and recordings, not just similar song titles.")}
                  </span>
                </label>
                <button
                  disabled={!comparison.matches || !reviewed || busy}
                  className={adminButton}
                  onClick={async () => {
                    setBusy(true);
                    setError("");
                    try {
                      const token = await sp.getToken();
                      if (!token) throw new Error("Reconnect Spotify to continue.");
                      onSaved(
                        unwrap<CatalogAlbum>(
                          await adminMutation({
                            data: { kind: "spotify", id: album.id, spotifyId: candidate.id, token },
                          }),
                        ),
                      );
                    } catch (e) {
                      setError((e as Error).message);
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  {busy ? t("Verifying…") : t("Confirm shared Spotify link")}
                </button>
              </div>
            )}
          </>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {te(error)}
          </p>
        )}
      </section>
    </div>
  );
}

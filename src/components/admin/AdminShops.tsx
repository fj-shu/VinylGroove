import { Link, useBlocker, useNavigate, useRouter } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { adminMutation, adminQuery } from "@/lib/catalog.functions";
import { unwrap } from "@/lib/catalog-client";
import {
  CATALOG_CITIES,
  CATALOG_GENRES,
  shopDraftSchema,
  type CatalogAlbum,
  type ShopDetail,
  type ShopDraft,
} from "@/lib/catalog-model";
import { AdminAlbumLibrary } from "./AdminAlbums";
import { useAdminAlbums } from "./admin-data";
import { adminButton, adminInput, adminSecondary } from "./AdminShell";

export function AdminShopList() {
  const queryClient = useQueryClient();
  const shops = useQuery({
    queryKey: ["admin", "shops"],
    queryFn: async () => unwrap<ShopDetail[]>(await adminQuery({ data: { kind: "shops" } })),
  });
  const [error, setError] = useState(""),
    [busy, setBusy] = useState("");
  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">Your curated shops</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Edit privately, preview, then publish to Explore.
          </p>
        </div>
        <Link to="/admin/shops/$shopId" params={{ shopId: "new" }} className={adminButton}>
          Create shop
        </Link>
      </div>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      {shops.isLoading && <p role="status">Loading shops…</p>}
      {shops.error && <p role="alert">{shops.error.message}</p>}
      <div className="grid gap-4 sm:grid-cols-2">
        {shops.data?.map((shop) => {
          const city = CATALOG_CITIES.find((c) => c.id === shop.draft.cityId);
          return (
            <article key={shop.id} className="space-y-3 rounded border bg-card p-5">
              <h2 className="text-xl font-bold">{shop.draft.name}</h2>
              <p className="text-sm text-muted-foreground">
                {city?.name}, {city?.country} · {shop.draft.entries.length} albums
              </p>
              <p className="font-display text-xs text-primary">
                {shop.archived
                  ? "Archived"
                  : shop.published
                    ? "Published · draft changes stay private"
                    : "Draft · not visible to visitors"}
              </p>
              <div className="flex flex-wrap gap-3">
                <Link
                  to="/admin/shops/$shopId"
                  params={{ shopId: shop.id }}
                  className={adminSecondary}
                >
                  Edit shop
                </Link>
                {shop.published && !shop.archived && (
                  <Link
                    to="/explore/store/$storeId"
                    params={{ storeId: shop.id }}
                    className={adminSecondary}
                  >
                    View published
                  </Link>
                )}
                {shop.published && !shop.archived && (
                  <button
                    disabled={!!busy}
                    className="text-sm text-muted-foreground underline"
                    onClick={async () => {
                      if (
                        !window.confirm(
                          "Archive this shop? Existing collections will remain available.",
                        )
                      )
                        return;
                      setBusy(shop.id);
                      setError("");
                      try {
                        unwrap(await adminMutation({ data: { kind: "archive", id: shop.id } }));
                        await queryClient.invalidateQueries({ queryKey: ["admin", "shops"] });
                      } catch (e) {
                        setError((e as Error).message);
                      } finally {
                        setBusy("");
                      }
                    }}
                  >
                    Archive
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

export function AdminShopEditor({ id }: { id: string }) {
  const isNew = id === "new",
    queryClient = useQueryClient(),
    navigate = useNavigate(),
    router = useRouter();
  const existing = useQuery({
    queryKey: ["admin", "shop", id],
    queryFn: async () => unwrap<ShopDetail>(await adminQuery({ data: { kind: "shop", id } })),
    enabled: !isNew,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });
  const library = useAdminAlbums();
  const [draft, setDraft] = useState<ShopDraft>({
    name: "",
    cityId: "japan:tokyo",
    description: "",
    genres: ["Jazz"],
    entries: [],
  });
  const [dirty, setDirty] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false),
    [adding, setAdding] = useState(false);
  const dirtyRef = useRef(false);
  useBlocker({
    shouldBlockFn: () =>
      dirtyRef.current &&
      !window.confirm("Discard unsaved shop changes? Save the draft to keep them."),
    enableBeforeUnload: () => dirtyRef.current,
  });
  useEffect(() => {
    if (existing.data) {
      setDraft(existing.data.draft);
      setDirty(false);
      dirtyRef.current = false;
    }
  }, [existing.data]);
  const edit = (patch: Partial<ShopDraft>) => {
    setDraft((old) => ({ ...old, ...patch }));
    setDirty(true);
    dirtyRef.current = true;
    setNotice("");
  };
  const save = async (mode: "save" | "preview" | "publish") => {
    const parsed = shopDraftSchema.safeParse(draft);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the shop details.");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      let saved = unwrap<ShopDetail>(
        await adminMutation({ data: { kind: "save", draft: parsed.data } }),
      );
      if (mode === "publish")
        saved = unwrap<ShopDetail>(
          await adminMutation({ data: { kind: "publish", id: saved.id } }),
        );
      setDraft(saved.draft);
      setDirty(false);
      dirtyRef.current = false;
      queryClient.setQueryData(["admin", "shop", saved.id], saved);
      await queryClient.invalidateQueries({ queryKey: ["admin", "shops"] });
      if (mode === "preview")
        await navigate({ to: "/admin/shops/$shopId/preview", params: { shopId: saved.id } });
      else if (isNew)
        await navigate({ to: "/admin/shops/$shopId", params: { shopId: saved.id }, replace: true });
      else
        setNotice(
          mode === "publish"
            ? "Published. Visitors can now find this version in Explore."
            : "Draft saved. The published shop is unchanged.",
        );
      if (mode === "publish") void router.invalidate();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const add = (album: CatalogAlbum) => {
    if (draft.entries.some((entry) => entry.albumId === album.id)) return;
    const genre =
      album.metadata && draft.genres.includes(album.metadata.genre)
        ? album.metadata.genre
        : draft.genres[0]!;
    edit({ entries: [...draft.entries, { albumId: album.id, genre, note: "" }] });
  };
  const move = (index: number, delta: number) => {
    const entries = [...draft.entries];
    [entries[index], entries[index + delta]] = [entries[index + delta]!, entries[index]!];
    edit({ entries });
  };
  if (existing.isLoading && !isNew) return <p role="status">Loading shop draft…</p>;
  if (existing.error) return <p role="alert">{existing.error.message}</p>;
  return (
    <section className="min-w-0 space-y-7">
      <div>
        <Link to="/admin/shops" className="text-sm text-muted-foreground underline">
          ← All shops
        </Link>
        <h1 className="mt-3 text-3xl font-bold">{isNew ? "Create a shop" : draft.name}</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Virtual shop · {dirty ? "Unsaved changes" : "Draft editor"}. Save or preview before
          leaving this page.
        </p>
      </div>
      <div className="grid gap-5 rounded border bg-card p-5 sm:grid-cols-2">
        <label className="space-y-2 text-sm">
          <span>Shop name</span>
          <input
            value={draft.name}
            onChange={(e) => edit({ name: e.target.value })}
            maxLength={120}
            className={adminInput}
          />
        </label>
        <label className="space-y-2 text-sm">
          <span>City</span>
          <select
            value={draft.cityId}
            onChange={(e) => edit({ cityId: e.target.value })}
            className={adminInput}
          >
            {CATALOG_CITIES.map((city) => (
              <option key={city.id} value={city.id}>
                {city.country} · {city.name}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-2 text-sm sm:col-span-2">
          <span>Shop introduction</span>
          <textarea
            value={draft.description}
            onChange={(e) => edit({ description: e.target.value })}
            maxLength={2000}
            rows={3}
            className={adminInput}
          />
        </label>
        <fieldset className="sm:col-span-2">
          <legend className="mb-3 text-sm">Genre crates</legend>
          <div className="flex flex-wrap gap-3">
            {CATALOG_GENRES.map((genre) => (
              <label key={genre} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={draft.genres.includes(genre)}
                  onChange={() => {
                    const genres = draft.genres.includes(genre)
                      ? draft.genres.filter((g) => g !== genre)
                      : [...draft.genres, genre];
                    if (!genres.length) return;
                    edit({
                      genres,
                      entries: draft.entries.map((entry) => ({
                        ...entry,
                        genre: genres.includes(entry.genre) ? entry.genre : genres[0]!,
                      })),
                    });
                  }}
                />
                {genre}
              </label>
            ))}
          </div>
        </fieldset>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold">Albums in this shop · {draft.entries.length}</h2>
        <button onClick={() => setAdding((v) => !v)} className={adminSecondary}>
          {adding ? "Close album picker" : "Add albums"}
        </button>
      </div>
      {adding && (
        <div className="rounded border p-4">
          <AdminAlbumLibrary onAdd={add} selectedIds={draft.entries.map((e) => e.albumId)} />
        </div>
      )}
      {!draft.entries.length && (
        <p className="text-sm text-muted-foreground">
          Add albums from the shared library, or import a new album from Discogs.
        </p>
      )}
      <ol className="space-y-3">
        {draft.entries.map((entry, index) => {
          const album =
            library.data?.find((a) => a.id === entry.albumId) ??
            existing.data?.albums.find((a) => a.id === entry.albumId);
          return (
            <li
              key={entry.albumId}
              className="grid min-w-0 gap-3 rounded border bg-card p-4 sm:grid-cols-[1fr_180px]"
            >
              <div>
                <h3 className="font-medium">{album?.metadata?.title ?? entry.albumId}</h3>
                <p className="text-sm text-muted-foreground">
                  {album?.metadata?.artist} ·{" "}
                  {album?.spotify?.status === "confirmed"
                    ? "Spotify confirmed"
                    : "Spotify not confirmed; simulation remains available"}
                </p>
              </div>
              <label className="space-y-1 text-xs">
                <span>Crate</span>
                <select
                  aria-label={`Crate for album ${index + 1}`}
                  value={entry.genre}
                  className={adminInput}
                  onChange={(e) =>
                    edit({
                      entries: draft.entries.map((item, i) =>
                        i === index
                          ? { ...item, genre: e.target.value as typeof item.genre }
                          : item,
                      ),
                    })
                  }
                >
                  {draft.genres.map((genre) => (
                    <option key={genre}>{genre}</option>
                  ))}
                </select>
              </label>
              <label className="space-y-1 text-xs sm:col-span-2">
                <span>Curator note</span>
                <input
                  aria-label={`Curator note for album ${index + 1}`}
                  className={adminInput}
                  value={entry.note}
                  maxLength={1000}
                  onChange={(e) =>
                    edit({
                      entries: draft.entries.map((item, i) =>
                        i === index ? { ...item, note: e.target.value } : item,
                      ),
                    })
                  }
                />
              </label>
              <div className="flex flex-wrap gap-3 text-xs sm:col-span-2">
                <button
                  disabled={index === 0}
                  className="text-primary underline disabled:opacity-40"
                  onClick={() => move(index, -1)}
                >
                  Move up
                </button>
                <button
                  disabled={index === draft.entries.length - 1}
                  className="text-primary underline disabled:opacity-40"
                  onClick={() => move(index, 1)}
                >
                  Move down
                </button>
                <button
                  className="text-muted-foreground underline"
                  onClick={() => edit({ entries: draft.entries.filter((_, i) => i !== index) })}
                >
                  Remove from shop
                </button>
              </div>
            </li>
          );
        })}
      </ol>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="text-sm text-primary">
          {notice}
        </p>
      )}
      <div className="sticky bottom-0 flex flex-wrap gap-3 rounded border bg-background/95 p-4 backdrop-blur">
        <button disabled={busy} onClick={() => void save("save")} className={adminSecondary}>
          Save draft
        </button>
        <button disabled={busy} onClick={() => void save("preview")} className={adminSecondary}>
          Save & preview
        </button>
        <button
          disabled={busy || !draft.entries.length}
          onClick={() => void save("publish")}
          className={adminButton}
        >
          {busy ? "Saving…" : "Save & publish"}
        </button>
      </div>
    </section>
  );
}

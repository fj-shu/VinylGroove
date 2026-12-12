import {
  albumIdentity,
  idSchema,
  metadataSchema,
  shopDraftSchema,
  type ShopDraft,
} from "./catalog-model";
import { catalogSeed } from "./catalog-seed";
import { DRAGON_GROOVE_STORE_ID } from "./dragon-groove";

type Shop = { id: string; revisionId: string; draft: ShopDraft; archived: boolean };
type AlbumSeed = ReturnType<typeof catalogSeed>["albums"][number];
type Dependencies = {
  verifyAdmin(): Promise<void>;
  rpc<T>(action: string, payload: unknown): Promise<T>;
  upsertSeedAlbum(album: AlbumSeed): Promise<string>;
  assertRemovalAllowed(): Promise<void>;
  removeOldAlbum(): Promise<void>;
};

export const RETIRED_WIND_BLOWS_ON_ID = "dragongroove.feng-ji-xu-chui";
export const GREATEST_HEAT_ID = "dragongroove.greatest-heat";

// Server-side maintenance only; authenticate before private reads or writes.
// The user explicitly requested deleting the old album, without reusing its ID.
export async function replaceWithGreatestHeat(deps: Dependencies) {
  await deps.verifyAdmin();
  const [published, draft] = await Promise.all([
    deps.rpc<Shop | null>("public_shop", { id: DRAGON_GROOVE_STORE_ID }),
    deps.rpc<Shop | null>("admin_shop", { id: DRAGON_GROOVE_STORE_ID }),
  ]);
  if (!published || !draft || published.archived)
    throw new Error("DragonGroove must already be published and available.");
  if (draft.revisionId !== published.revisionId)
    throw new Error(
      "DragonGroove has an unpublished draft. Review it before replacing this album.",
    );
  await deps.assertRemovalAllowed();

  const seed = catalogSeed().albums.find((album) => album.id === GREATEST_HEAT_ID)!;
  const albumId = idSchema.parse(await deps.upsertSeedAlbum(seed));
  if (albumId === RETIRED_WIND_BLOWS_ON_ID)
    throw new Error("The replacement must have its own album ID.");
  const albums = await deps.rpc<{ id: string; cached_metadata: unknown }[]>("admin_albums", {});
  const imported = albums.find((album) => album.id === albumId);
  if (!imported || albumIdentity(metadataSchema.parse(imported.cached_metadata)) !== seed.identity)
    throw new Error(
      "The stored album does not match the verified 大熱 edition. Nothing was published or deleted.",
    );
  const oldIndex = published.draft.entries.findIndex(
    (entry) => entry.albumId === RETIRED_WIND_BLOWS_ON_ID,
  );
  const alreadyPublished =
    oldIndex < 0 &&
    published.draft.entries.some((entry) => entry.albumId === albumId && entry.genre === "Rock");

  if (!alreadyPublished) {
    const current = await deps.rpc<Shop>("admin_shop", { id: DRAGON_GROOVE_STORE_ID });
    if (current.revisionId !== draft.revisionId)
      throw new Error(
        "DragonGroove changed while preparing the replacement. Your draft was preserved.",
      );
    const entries = published.draft.entries.filter(
      (entry) => entry.albumId !== RETIRED_WIND_BLOWS_ON_ID && entry.albumId !== albumId,
    );
    const insertAt =
      oldIndex < 0
        ? entries.length
        : published.draft.entries.slice(0, oldIndex).filter((entry) => entry.albumId !== albumId)
            .length;
    entries.splice(insertAt, 0, { albumId, genre: "Rock", note: "" });
    const next = shopDraftSchema.parse({
      ...published.draft,
      genres: published.draft.genres.includes("Rock")
        ? published.draft.genres
        : [...published.draft.genres, "Rock"],
      entries,
    });
    const saved = await deps.rpc<Shop>("save_shop", next);
    const latest = await deps.rpc<Shop>("admin_shop", { id: DRAGON_GROOVE_STORE_ID });
    if (latest.revisionId !== saved.revisionId)
      throw new Error(
        "Another draft was saved. Nothing was published; review DragonGroove in the content manager.",
      );
    await deps.rpc("publish_shop", { id: DRAGON_GROOVE_STORE_ID });
  }

  // Delete the retired content only after its replacement is publicly available.
  const verified = await deps.rpc<Shop>("public_shop", { id: DRAGON_GROOVE_STORE_ID });
  if (
    !verified.draft.entries.some((entry) => entry.albumId === albumId && entry.genre === "Rock") ||
    verified.draft.entries.some((entry) => entry.albumId === RETIRED_WIND_BLOWS_ON_ID)
  )
    throw new Error("The public catalog did not confirm the replacement. Nothing was deleted.");
  await deps.removeOldAlbum();
  const retired = await deps.rpc<unknown[]>("public_albums", { ids: [RETIRED_WIND_BLOWS_ON_ID] });
  if (retired.length)
    throw new Error("The retired album is still available. Retry the catalog cleanup.");
  return { changed: !alreadyPublished, albumId, removedAlbumId: RETIRED_WIND_BLOWS_ON_ID };
}

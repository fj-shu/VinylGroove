import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { idSchema, shopDraftSchema } from "./catalog-model";

// RPC results are JSON records; the client adapters give each operation its domain type.
export const catalogQuery = createServerFn({ method: "GET", strict: false })
  .inputValidator(
    z.discriminatedUnion("kind", [
      z.object({ kind: z.literal("shops"), country: z.string().max(120) }),
      z.object({ kind: z.literal("shop"), id: idSchema }),
      z.object({ kind: z.literal("albums"), ids: z.array(idSchema).max(200) }),
    ]),
  )
  .handler(async ({ data }) => {
    const service = await import("./catalog.server");
    const { outcome } = await import("./catalog-auth.server");
    return outcome(async () => {
      if (data.kind === "shops") return service.publicShops(data.country);
      if (data.kind === "shop") return service.publicShop(data.id);
      return service.publicAlbums(data.ids);
    });
  });

export const adminSession = createServerFn({ method: "GET" }).handler(async () => {
  const { outcome, sessionStatus } = await import("./catalog-auth.server");
  return outcome(sessionStatus);
});
export const adminLogin = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({ email: z.string().email().max(320), password: z.string().min(1).max(1024) }),
  )
  .handler(async ({ data }) => {
    const { outcome, loginAdmin } = await import("./catalog-auth.server");
    return outcome(() => loginAdmin(data.email, data.password));
  });
export const adminLogout = createServerFn({ method: "POST" }).handler(async () => {
  const { outcome, logoutAdmin } = await import("./catalog-auth.server");
  return outcome(logoutAdmin);
});
export const adminQuery = createServerFn({ method: "GET", strict: false })
  .inputValidator(
    z.discriminatedUnion("kind", [
      z.object({ kind: z.literal("shops") }),
      z.object({ kind: z.literal("albums") }),
      z.object({ kind: z.literal("shop"), id: idSchema }),
      z.object({ kind: z.literal("discogs"), query: z.string().trim().min(1).max(500) }),
    ]),
  )
  .handler(async ({ data }) => {
    const service = await import("./catalog.server");
    const { outcome } = await import("./catalog-auth.server");
    return outcome(async () => {
      if (data.kind === "shops") return service.adminShops();
      if (data.kind === "albums") return service.adminAlbums();
      if (data.kind === "shop") return service.adminShop(data.id);
      return service.discogsSearch(data.query);
    });
  });
export const adminMutation = createServerFn({ method: "POST", strict: false })
  .inputValidator(
    z.discriminatedUnion("kind", [
      z.object({ kind: z.literal("initialize") }),
      z.object({ kind: z.literal("save"), draft: shopDraftSchema }),
      z.object({ kind: z.literal("publish"), id: idSchema }),
      z.object({ kind: z.literal("archive"), id: idSchema }),
      z.object({
        kind: z.literal("import"),
        sourceType: z.enum(["master", "release"]),
        sourceId: z.number().int().positive().safe(),
      }),
      z.object({
        kind: z.literal("spotify"),
        id: idSchema,
        spotifyId: z.string().regex(/^[a-zA-Z0-9]{22}$/),
        token: z.string().min(1).max(8192),
      }),
    ]),
  )
  .handler(async ({ data }) => {
    const service = await import("./catalog.server");
    const { outcome } = await import("./catalog-auth.server");
    return outcome(async () => {
      if (data.kind === "initialize") return service.initializeCatalog();
      if (data.kind === "save") return service.saveShop(data.draft);
      if (data.kind === "publish") return service.publishShop(data.id);
      if (data.kind === "archive") return service.archiveShop(data.id);
      if (data.kind === "import") return service.importAlbum(data.sourceType, data.sourceId);
      return service.confirmSpotify(data.id, data.spotifyId, data.token);
    });
  });

// Run in your own terminal. Credentials stay in this server-side process and
// are never written to disk, arguments, browser bundles or console output.
import { createServer, loadEnv } from "vite";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const env = loadEnv("development", root, "");
for (const key of ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "ADMIN_USER_ID"]) {
  if (!process.env[key] && env[key]) process.env[key] = env[key];
  if (!process.env[key]) throw new Error(`Configure ${key} in .env.local first.`);
}
const base = process.env.SUPABASE_URL.replace(/\/$/, "");
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const adminId = process.env.ADMIN_USER_ID;
let access = "";

async function request(path, init = {}) {
  const response = await fetch(`${base}${path}`, {
    ...init,
    signal: AbortSignal.timeout(20000),
    headers: { apikey: key, "Content-Type": "application/json", ...init.headers },
  });
  if (!response.ok)
    throw new Error(
      `Catalog/identity request failed (HTTP ${response.status}). No credentials are logged.`,
    );
  return response.status === 204 ? null : response.json();
}
const rpc = (action, payload) =>
  request("/rest/v1/rpc/vg_catalog", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}` },
    body: JSON.stringify({ action, payload }),
  });
const verifyAdmin = async () => {
  const user = await request("/auth/v1/user", { headers: { Authorization: `Bearer ${access}` } });
  if (user.id !== adminId)
    throw new Error(
      "This account is not the configured administrator. No catalog changes were made.",
    );
};
function passwordPrompt() {
  return new Promise((resolve, reject) => {
    process.stdout.write("Administrator password (hidden): ");
    let value = "";
    process.stdin.setRawMode(true);
    process.stdin.resume();
    process.stdin.setEncoding("utf8");
    const finish = () => {
      process.stdin.removeListener("data", read);
      process.stdin.setRawMode(false);
      process.stdin.pause();
      process.stdout.write("\n");
    };
    const read = (chunk) => {
      for (const character of chunk) {
        if (character === "\u0003") {
          finish();
          reject(new Error("Cancelled. No catalog changes were made."));
          return;
        }
        if (character === "\r" || character === "\n") {
          finish();
          resolve(value);
          return;
        }
        if (character === "\u007f" || character === "\b") value = value.slice(0, -1);
        else value += character;
      }
    };
    process.stdin.on("data", read);
  });
}

let server;
try {
  if (process.argv.includes("--check")) {
    const shop = await rpc("public_shop", { id: "tokyo~dragongroove" });
    const entries = shop?.draft?.entries ?? [];
    console.log(
      JSON.stringify(
        {
          shop: shop?.draft?.name,
          total: entries.length,
          present: entries.some((e) => e.albumId === "dragongroove.greatest-heat"),
          retiredPresent: entries.some((e) => e.albumId === "dragongroove.feng-ji-xu-chui"),
          rock: entries.filter((e) => e.genre === "Rock").map((e) => e.albumId),
        },
        null,
        2,
      ),
    );
  } else {
    if (!process.stdin.isTTY)
      throw new Error(
        "Run npm run catalog:replace-with-greatest-heat in an interactive terminal to sign in. Never send your password in chat.",
      );
    const prompt = createInterface({ input: process.stdin, output: process.stdout });
    const email = (await prompt.question("Administrator email: ")).trim();
    prompt.close();
    let password = await passwordPrompt();
    const login = await request("/auth/v1/token?grant_type=password", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    password = "";
    access = login.access_token ?? "";
    await verifyAdmin();
    server = await createServer({
      root,
      configFile: false,
      cacheDir: fileURLToPath(
        new URL("../node_modules/.vite-catalog-maintenance", import.meta.url),
      ),
      appType: "custom",
      server: { middlewareMode: true, watch: null },
    });
    const { replaceWithGreatestHeat, RETIRED_WIND_BLOWS_ON_ID } = await server.ssrLoadModule(
      "/src/lib/catalog-curation.server.ts",
    );
    const tableUrl = (table, filter, select) =>
      `/rest/v1/${table}?${new URLSearchParams({ ...filter, ...(select ? { select } : {}) })}`;
    const headers = { Authorization: `Bearer ${key}` };
    const assertRemovalAllowed = async () => {
      await verifyAdmin();
      const references = await request(
        tableUrl(
          "vg_shop_albums",
          { album_id: `eq.${RETIRED_WIND_BLOWS_ON_ID}` },
          "revision_id,vg_shop_revisions!inner(shop_id)",
        ),
        { headers },
      );
      if (references.some((row) => row.vg_shop_revisions.shop_id !== "tokyo~dragongroove"))
        throw new Error(
          "The old album is referenced by another shop. No cross-shop content will be deleted.",
        );
    };
    const removeOldAlbum = async () => {
      await assertRemovalAllowed();
      for (const action of ["public_shop", "admin_shop"]) {
        const current = await rpc(action, { id: "tokyo~dragongroove" });
        if (current?.draft.entries.some((e) => e.albumId === RETIRED_WIND_BLOWS_ON_ID))
          throw new Error(
            "A current shop revision still references the old album. Nothing was deleted.",
          );
      }
      const old = await request(
        tableUrl("vg_albums", { id: `eq.${RETIRED_WIND_BLOWS_ON_ID}` }, "id,cache_key"),
        { headers },
      );
      for (const table of ["vg_spotify_links", "vg_shop_albums", "vg_albums"])
        await request(
          tableUrl(table, {
            [table === "vg_albums" ? "id" : "album_id"]: `eq.${RETIRED_WIND_BLOWS_ON_ID}`,
          }),
          { method: "DELETE", headers },
        );
      const cacheKeys = new Set(
        [old[0]?.cache_key, `seed:${RETIRED_WIND_BLOWS_ON_ID}`, "discogs:release:12457835"].filter(
          Boolean,
        ),
      );
      for (const cacheKey of cacheKeys) {
        const remaining = await request(
          tableUrl("vg_albums", { cache_key: `eq.${cacheKey}` }, "id"),
          { headers },
        );
        if (!remaining.length)
          await request(tableUrl("vg_external_metadata_cache", { cache_key: `eq.${cacheKey}` }), {
            method: "DELETE",
            headers,
          });
      }
      const remaining = await request(
        tableUrl("vg_albums", { id: `eq.${RETIRED_WIND_BLOWS_ON_ID}` }, "id"),
        { headers },
      );
      if (remaining.length) throw new Error("The old album row could not be removed.");
    };
    const result = await replaceWithGreatestHeat({
      verifyAdmin,
      rpc,
      assertRemovalAllowed,
      removeOldAlbum,
      upsertSeedAlbum: (item) =>
        request("/rest/v1/rpc/vg_upsert_album", {
          method: "POST",
          headers,
          body: JSON.stringify({ item, seed: true }),
        }),
    });
    console.log(
      result.changed
        ? "Published 張國榮 — 大熱 in DragonGroove's Rock crate."
        : "大熱 is already published in DragonGroove's Rock crate.",
    );
    console.log(
      "Removed 風繼續吹, its old catalog references, Spotify link and unused metadata cache.",
    );
    console.log(`Album ID: ${result.albumId}`);
  }
} catch (error) {
  console.error(
    error instanceof Error
      ? error.message
      : "The update failed. Check the content manager before retrying.",
  );
  process.exitCode = 1;
} finally {
  access = "";
  await server?.close();
}

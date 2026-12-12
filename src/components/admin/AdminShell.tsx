import { useI18n } from "@/lib/language-context";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";
import { adminLogin, adminLogout, adminMutation, adminSession } from "@/lib/catalog.functions";
import { unwrap } from "@/lib/catalog-client";
import type { AdminSession } from "@/lib/catalog-model";

export const adminInput =
  "w-full min-w-0 rounded border border-input bg-background px-3 py-2 text-sm";
export const adminButton =
  "rounded bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50";
export const adminSecondary =
  "rounded border px-3 py-2 text-sm text-primary hover:bg-muted disabled:opacity-50";
function useAdminSession() {
  return useQuery({
    queryKey: ["admin", "session"],
    queryFn: async () => unwrap<AdminSession>(await adminSession()),
    retry: false,
    staleTime: 30000,
  });
}
export function AdminLoginPage() {
  const { t, te } = useI18n();

  const session = useAdminSession();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const [secureLogin, setSecureLogin] = useState(false);
  useEffect(
    () =>
      setSecureLogin(
        window.isSecureContext && ["https:", "http:"].includes(window.location.protocol),
      ),
    [],
  );
  return (
    <div className="mx-auto max-w-xl px-4 py-12">
      <p className="font-display text-xs uppercase text-primary">{t("Content manager")}</p>
      <h1 className="mt-2 text-3xl font-bold">{t("Administrator sign in")}</h1>
      <p className="mt-3 text-sm text-muted-foreground">
        {t("Your private content manager. This login is separate from Spotify playback.")}
      </p>
      {session.isLoading ? (
        <p role="status" className="mt-6">
          {t("Checking configuration…")}
        </p>
      ) : session.error ? (
        <p role="alert" className="mt-6 text-destructive">
          {te(session.error.message)}
        </p>
      ) : !session.data?.configured ? (
        <section className="mt-6 space-y-4 rounded border bg-card p-5">
          <h2 className="font-display text-lg">{t("Finish the server setup")}</h2>
          <p className="text-sm text-muted-foreground">
            {t(
              "The public demo remains available. Admin writes are disabled until the database and owner account are configured.",
            )}
          </p>
          <ol className="list-decimal space-y-3 pl-5 text-sm">
            <li>
              {t("Create a Supabase project and an email/password user. Disable public sign-ups.")}
            </li>
            <li>
              {t("Run ")}
              <code className="break-all">supabase/migrations/202611070001_catalog.sql</code>{" "}
              {t(" in its SQL editor.")}
            </li>
            <li>
              {t("Set the missing server variables in ")}
              <code>.env.local</code>:
              <ul className="mt-2 list-disc pl-5">
                {session.data?.missing.map((key) => (
                  <li key={key}>
                    <code>{key}</code>
                  </li>
                ))}
              </ul>
            </li>
            <li>
              {t("Set ")}
              <code>DISCOGS_TOKEN</code> {t(" for metadata import, then restart the app.")}
            </li>
          </ol>
          <p className="text-xs text-muted-foreground">
            {t(
              "Detailed setup: docs/admin-content-manager.md. Never put a service-role key or Discogs token in a VITE_ variable.",
            )}
          </p>
          <button className={adminSecondary} onClick={() => void session.refetch()}>
            {t("Check again")}
          </button>
        </section>
      ) : !secureLogin ? (
        <p role="alert" className="mt-6 rounded border p-5">
          {t(
            "Open this content manager directly using HTTPS, or use 127.0.0.1 on the computer running the app, before entering administrator credentials.",
          )}
        </p>
      ) : session.data.authenticated ? (
        <div className="mt-8">
          <p className="mb-4 text-sm">
            {t("Signed in as ")}
            {session.data.email}
          </p>
          <Link to="/admin/shops" className={adminButton}>
            {t("Open content manager")}
          </Link>
        </div>
      ) : (
        <form
          className="mt-8 space-y-5 rounded border bg-card p-6"
          onSubmit={async (event) => {
            event.preventDefault();
            setBusy(true);
            setError("");
            try {
              unwrap(await adminLogin({ data: { email, password } }));
              setPassword("");
              await queryClient.invalidateQueries({ queryKey: ["admin", "session"] });
              await navigate({ to: "/admin/shops" });
            } catch (e) {
              setError((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <label className="block space-y-2 text-sm">
            <span>{t("Email")}</span>
            <input
              required
              type="email"
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={adminInput}
            />
          </label>
          <label className="block space-y-2 text-sm">
            <span>{t("Password")}</span>
            <input
              required
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={adminInput}
            />
          </label>
          <button disabled={busy} className={adminButton}>
            {busy ? t("Signing in…") : t("Sign in")}
          </button>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {te(error)}
            </p>
          )}
        </form>
      )}
    </div>
  );
}
export function AdminShell({ children }: { children: ReactNode }) {
  const { t, te } = useI18n();

  const session = useAdminSession(),
    queryClient = useQueryClient(),
    navigate = useNavigate();
  const [error, setError] = useState("");
  useEffect(() => {
    const changed = () => {
      void queryClient.invalidateQueries({ queryKey: ["admin", "albums"] });
      void queryClient.invalidateQueries({ queryKey: ["admin", "shops"] });
    };
    window.addEventListener("storage", changed);
    return () => window.removeEventListener("storage", changed);
  }, [queryClient]);
  const initialized = useQuery({
    queryKey: ["admin", "initialized", session.data?.email],
    enabled: !!session.data?.authenticated,
    queryFn: async () => unwrap(await adminMutation({ data: { kind: "initialize" } })),
    staleTime: Infinity,
    retry: false,
  });
  if (session.isLoading)
    return (
      <p role="status" className="mx-auto max-w-6xl p-8">
        {t("Checking administrator session…")}
      </p>
    );
  if (session.error)
    return (
      <div className="p-8">
        <p role="alert">{te(session.error.message)}</p>
        <Link to="/admin/login">{t("Administrator sign in")}</Link>
      </div>
    );
  if (!session.data?.authenticated)
    return (
      <div className="mx-auto max-w-xl px-4 py-12">
        <h1 className="text-2xl font-bold">{t("Administrator access required")}</h1>
        <p className="my-5 text-muted-foreground">
          {t("Sign in to manage private drafts and published content.")}
        </p>
        <Link to="/admin/login" className={adminButton}>
          {t("Administrator sign in")}
        </Link>
      </div>
    );
  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b pb-5">
        <div>
          <p className="font-display text-xs uppercase text-primary">{t("Content manager")}</p>
          <nav className="mt-3 flex gap-5 text-sm">
            <Link to="/admin/shops" activeProps={{ className: "font-bold text-primary" }}>
              {t("Shops")}
            </Link>
            <Link to="/admin/albums" activeProps={{ className: "font-bold text-primary" }}>
              {t("Album library")}
            </Link>
          </nav>
        </div>
        <button
          className="text-xs text-muted-foreground underline"
          onClick={async () => {
            try {
              unwrap(await adminLogout());
              queryClient.removeQueries({ queryKey: ["admin"] });
              await navigate({ to: "/admin/login" });
            } catch (e) {
              setError((e as Error).message);
            }
          }}
        >
          {t("Sign out of admin")}
        </button>
      </div>
      {error && (
        <p role="alert" className="mb-4 text-destructive">
          {te(error)}
        </p>
      )}
      {!session.data.discogsConfigured && (
        <p role="status" className="mb-6 rounded border p-3 text-sm text-muted-foreground">
          {t(
            "Discogs imports are unavailable until DISCOGS_TOKEN is configured. You can still organize the existing album library.",
          )}
        </p>
      )}
      {initialized.error ? (
        <div className="rounded border p-5">
          <p role="alert">{te(initialized.error.message)}</p>
          <p className="mt-2 text-sm text-muted-foreground">
            {t(
              "Confirm the SQL migration was applied. Initialization is safe to retry and does not overwrite edited shops.",
            )}
          </p>
          <button onClick={() => void initialized.refetch()} className={`${adminSecondary} mt-4`}>
            {t("Retry initialization")}
          </button>
        </div>
      ) : !initialized.isSuccess ? (
        <p role="status">{t("Initializing the existing 19-album catalog…")}</p>
      ) : (
        children
      )}
    </div>
  );
}

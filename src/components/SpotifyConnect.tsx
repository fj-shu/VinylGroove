import { useI18n } from "@/lib/language-context";
import { useRef, useState, type FormEvent } from "react";
import { Copy, Headphones, LoaderCircle } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "./ui/dialog";

type SpotifyConnectProps = {
  clientId: string;
  onClientIdChange: (value: string) => void;
  redirect: string;
  environmentIssue: string | null;
  localAddress: string;
  recordId?: string | undefined;
  onConnect: () => Promise<void>;
};

export function SpotifyConnect({
  clientId,
  onClientIdChange,
  redirect,
  environmentIssue,
  localAddress,
  recordId,
  onConnect,
}: SpotifyConnectProps) {
  const { t, te } = useI18n();

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [premiumQuestionOpen, setPremiumQuestionOpen] = useState(false);
  const [error, setError] = useState("");
  const [touched, setTouched] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copyHint, setCopyHint] = useState("");
  const submitting = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  const connectButton = useRef<HTMLButtonElement>(null);
  const validClientId = /^[a-z0-9]{32}$/i.test(clientId.trim());
  const invalidClientId = touched && !validClientId;
  const Heading = recordId ? "h2" : "h1";
  const demoUrl = recordId
    ? `/play?${new URLSearchParams({ record: recordId, source: "demo" })}`
    : "/explore";

  const askAboutPremium = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (environmentIssue || submitting.current) return;
    setTouched(true);
    if (!validClientId) {
      setSettingsOpen(true);
      input.current?.closest("details")?.setAttribute("open", "");
      input.current?.focus();
      return;
    }
    setError("");
    setPremiumQuestionOpen(true);
  };

  const connect = async () => {
    if (environmentIssue || submitting.current || !validClientId) return;
    submitting.current = true;
    setPremiumQuestionOpen(false);
    setConnecting(true);
    setError("");
    try {
      await onConnect();
      // A successful request navigates to Spotify. Keep the action locked until then.
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't connect. Try again.");
      setConnecting(false);
      submitting.current = false;
    }
  };

  return (
    <div className="spotify-connect mx-auto max-w-md space-y-6 rounded-xl border bg-card p-6 shadow-record sm:p-8">
      <div className="space-y-2 text-center">
        <Headphones className="mx-auto mb-4 size-8 text-primary" aria-hidden="true" />
        <Heading className="text-2xl font-bold">{t("Play with Spotify")}</Heading>
      </div>
      <Dialog open={premiumQuestionOpen} onOpenChange={setPremiumQuestionOpen}>
        <DialogContent
          className="w-[calc(100%-2rem)] max-w-md rounded-2xl border-primary/20 bg-card p-6 shadow-deep sm:p-8"
          onCloseAutoFocus={(event) => {
            if (connectButton.current && !connectButton.current.disabled) {
              event.preventDefault();
              connectButton.current.focus();
            }
          }}
        >
          <DialogTitle className="pr-5 font-display text-xl leading-snug">
            {t("Do you have Spotify Premium?")}
          </DialogTitle>
          <DialogDescription className="leading-relaxed">
            {t("Choose Spotify playback or try simulated audio.")}
          </DialogDescription>
          <div className="mt-2 flex flex-col gap-3">
            <button
              type="button"
              disabled={connecting}
              onClick={() => void connect()}
              className="min-h-12 rounded-lg bg-primary px-4 py-3 text-sm font-medium text-primary-foreground transition hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary disabled:opacity-50"
            >
              {t("Yes, connect Spotify")}
            </button>
            <a
              href={demoUrl}
              className="flex min-h-12 items-center justify-center rounded-lg border px-4 py-3 text-sm text-muted-foreground transition hover:bg-muted hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
            >
              {t("No, try simulated audio")}
            </a>
          </div>
        </DialogContent>
      </Dialog>
      <form onSubmit={askAboutPremium} className="space-y-4" aria-busy={connecting}>
        {environmentIssue && (
          <div role="alert" className="space-y-2 rounded-lg border border-primary/40 p-3 text-sm">
            <p>{te(environmentIssue)}</p>
            <a
              href={localAddress}
              className="inline-flex min-h-10 items-center text-primary underline underline-offset-4"
            >
              {t("Open local version")}
            </a>
          </div>
        )}
        {error && (
          <p
            role="alert"
            className="rounded-md border border-destructive/40 p-3 text-sm text-destructive"
          >
            {te(error)}
          </p>
        )}
        <button
          ref={connectButton}
          disabled={connecting || !!environmentIssue || !clientId.trim()}
          className="flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[#1DB954] px-5 py-3 text-sm font-semibold text-black transition-colors hover:bg-[#1ed760] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1DB954] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {connecting && (
            <LoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden="true" />
          )}
          {connecting ? t("Connecting…") : error ? t("Try again") : t("Connect Spotify")}
        </button>
        {!environmentIssue && (
          <>
            {!validClientId && (
              <p className="text-center text-xs text-muted-foreground">
                {t("Ask the app owner for a Client ID.")}
              </p>
            )}
            <details
              open={settingsOpen}
              onToggle={(event) => setSettingsOpen(event.currentTarget.open)}
              className="text-sm"
            >
              <summary className="flex min-h-10 cursor-pointer items-center text-muted-foreground underline underline-offset-4 focus-visible:outline-primary">
                {validClientId ? t("Connection settings") : t("Set up Spotify")}
              </summary>
              <div className="mt-3 space-y-4 rounded-lg border p-4">
                <div className="space-y-2">
                  <label htmlFor="spotify-client-id" className="block font-medium">
                    {t("Spotify Client ID")}
                  </label>
                  <input
                    ref={input}
                    id="spotify-client-id"
                    value={clientId}
                    disabled={connecting}
                    onChange={(event) => {
                      onClientIdChange(event.target.value);
                      setError("");
                    }}
                    onBlur={() => setTouched(true)}
                    placeholder={t("Paste Client ID")}
                    autoComplete="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    aria-invalid={invalidClientId}
                    aria-describedby={
                      invalidClientId ? "spotify-client-id-error" : "spotify-client-id-help"
                    }
                    className="w-full min-w-0 rounded-md border border-input bg-background px-3 py-3 font-mono text-base focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-50 sm:text-xs"
                  />
                  {invalidClientId ? (
                    <p id="spotify-client-id-error" className="text-xs text-destructive">
                      {t("Enter the 32-character Client ID.")}
                    </p>
                  ) : (
                    <p id="spotify-client-id-help" className="text-xs text-muted-foreground">
                      {t("Use the Client ID, never a Client Secret.")}
                    </p>
                  )}
                </div>
                <details className="text-xs text-muted-foreground">
                  <summary className="flex min-h-10 cursor-pointer items-center text-primary">
                    {t("App owner setup")}
                  </summary>
                  <ol className="mt-2 list-decimal space-y-3 pl-5 leading-relaxed">
                    <li>
                      {t("Enable Web API and Web Playback SDK in the")}{" "}
                      <a
                        href="https://developer.spotify.com/dashboard"
                        target="_blank"
                        rel="noreferrer"
                        className="text-primary underline"
                      >
                        {t("Spotify Dashboard")}
                      </a>
                      .
                    </li>
                    <li>
                      {t("Add this Redirect URI:")}
                      <code className="mt-2 block select-all break-all rounded bg-background p-2 text-foreground">
                        {redirect}
                      </code>
                      <button
                        type="button"
                        className="mt-1 inline-flex min-h-10 items-center gap-2 text-primary underline underline-offset-4"
                        onClick={() => {
                          void (async () => {
                            try {
                              await navigator.clipboard.writeText(redirect);
                              setCopied(true);
                              setCopyHint("");
                            } catch {
                              setCopyHint("Select and copy the address above.");
                            }
                          })();
                        }}
                      >
                        <Copy className="size-3" aria-hidden="true" />
                        {copied ? t("Copied") : t("Copy redirect URI")}
                      </button>
                      {(copyHint || copied) && (
                        <p role="status">{copyHint || t("Redirect URI copied.")}</p>
                      )}
                    </li>
                    <li>{t("Add listeners in Users Management.")}</li>
                  </ol>
                </details>
              </div>
            </details>
          </>
        )}
      </form>
      <div className="border-t pt-4 text-center">
        <a
          href={demoUrl}
          className="inline-flex min-h-10 items-center text-sm text-muted-foreground underline underline-offset-4 hover:text-primary"
        >
          {t("Try simulated audio")}
        </a>
      </div>
    </div>
  );
}

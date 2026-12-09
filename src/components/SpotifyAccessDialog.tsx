import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Check, ChevronDown, Copy, Mail } from "lucide-react";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "./ui/dialog";

const recipient = "fj.shu@outlook.com";
const subject = "VinylGroove Spotify Access Request";
const body = [
  "Hi,",
  "",
  "I'd like to request Spotify playback access for VinylGroove.",
  "",
  "Spotify account email: [Enter the email linked to your Spotify account]",
  "",
  "Thank you!",
].join("\r\n");
const encodedSubject = encodeURIComponent(subject);
const encodedBody = encodeURIComponent(body);
const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(recipient)}&su=${encodedSubject}&body=${encodedBody}`;
const outlookUrl = `https://outlook.live.com/mail/0/deeplink/compose?prompt=select_account&to=${encodeURIComponent(recipient)}&subject=${encodedSubject}&body=${encodedBody}`;
const requestText = `To: ${recipient}\r\nSubject: ${subject}\r\n\r\n${body}`;

export function SpotifyAccessDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [emailOptionsOpen, setEmailOptionsOpen] = useState(false);
  const [copyState, setCopyState] = useState<"idle" | "copied" | "manual">("idle");
  const manualCopy = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!open) {
      setEmailOptionsOpen(false);
      setCopyState("idle");
    }
  }, [open]);

  useEffect(() => {
    if (copyState === "manual") {
      manualCopy.current?.focus();
      manualCopy.current?.select();
    }
  }, [copyState]);

  const copyRequest = async () => {
    try {
      await navigator.clipboard.writeText(requestText);
      setCopyState("copied");
    } catch {
      setCopyState("manual");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="block max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-2xl border-primary/20 bg-card p-6 shadow-deep sm:p-8"
        onCloseAutoFocus={(event) => {
          // This dialog opens from an async request, without a DialogTrigger.
          const search = document.getElementById("spotify-album-search");
          if (search) {
            event.preventDefault();
            search.focus();
          }
        }}
      >
        <div className="mb-5 flex items-center gap-3 text-primary">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 ring-1 ring-primary/20">
            <Mail className="size-5" aria-hidden="true" />
          </span>
          <p className="font-display text-[11px] uppercase tracking-[0.18em]">Spotify playback</p>
        </div>
        <DialogTitle className="pr-4 font-display text-[22px] leading-snug tracking-tight sm:text-2xl">
          Request Spotify access
        </DialogTitle>
        <DialogDescription className="mt-3 text-sm leading-6">
          Due to Spotify SDK limitation, you need to be invited to use this app.
        </DialogDescription>

        <ol className="my-6 space-y-5" aria-label="How to request access">
          <li className="flex gap-3">
            <span
              className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border border-primary/30 bg-primary/5 font-display text-xs text-primary"
              aria-hidden="true"
            >
              1
            </span>
            <div>
              <p className="text-sm font-medium">Send your Spotify Email to the Developer.</p>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                Use the email linked to your Spotify account.
              </p>
            </div>
          </li>
          <li className="flex gap-3">
            <span
              className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border border-primary/30 bg-primary/5 font-display text-xs text-primary"
              aria-hidden="true"
            >
              2
            </span>
            <div>
              <p className="text-sm font-medium">Wait for confirmation</p>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                We'll email you when access is ready.
              </p>
            </div>
          </li>
          <li className="flex gap-3">
            <span
              className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border border-primary/30 bg-primary/5 font-display text-xs text-primary"
              aria-hidden="true"
            >
              3
            </span>
            <p className="text-sm font-medium">Refresh this Page after receiving confirmation.</p>
          </li>
        </ol>

        <div className="rounded-xl border border-primary/15 bg-background/40 px-4 py-3">
          <p className="text-xs text-muted-foreground">Developer email</p>
          <p className="mt-1 select-all break-all text-sm font-medium">{recipient}</p>
        </div>

        <div className="mt-6 space-y-3 border-t border-border/70 pt-5">
          <div className="flex gap-3">
            <button
              type="button"
              aria-expanded={emailOptionsOpen}
              aria-controls="spotify-email-options"
              onClick={() => setEmailOptionsOpen((value) => !value)}
              className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-lg bg-primary px-3 py-3 text-sm font-medium text-primary-foreground shadow-sm transition hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"
            >
              <Mail className="hidden size-4 shrink-0 sm:block" aria-hidden="true" />
              Email developer
              <ChevronDown
                className={`size-4 shrink-0 transition-transform ${emailOptionsOpen ? "rotate-180" : ""}`}
                aria-hidden="true"
              />
            </button>
            <DialogClose asChild>
              <button className="min-h-12 rounded-lg border border-border px-4 py-3 text-sm text-muted-foreground transition hover:bg-muted hover:text-foreground">
                Close
              </button>
            </DialogClose>
          </div>

          {emailOptionsOpen && (
            <div
              id="spotify-email-options"
              role="region"
              aria-label="Choose email app"
              className="space-y-3 rounded-xl border bg-background/30 p-3"
            >
              <p className="text-xs font-medium text-muted-foreground">Choose your email app</p>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { label: "Gmail", url: gmailUrl },
                  { label: "Outlook", url: outlookUrl },
                ].map(({ label, url }) => (
                  <a
                    key={label}
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex min-h-11 items-center justify-between gap-2 rounded-lg border bg-card px-3 py-2 text-sm transition hover:border-primary/50 hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                  >
                    {label}
                    <ArrowUpRight className="size-4 shrink-0 text-primary" aria-hidden="true" />
                  </a>
                ))}
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => void copyRequest()}
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg text-xs text-muted-foreground transition hover:bg-muted hover:text-foreground"
          >
            {copyState === "copied" ? (
              <Check className="size-3.5 text-primary" aria-hidden="true" />
            ) : (
              <Copy className="size-3.5" aria-hidden="true" />
            )}
            {copyState === "copied" ? "Copied request" : "Copy request"}
          </button>
          {copyState !== "idle" && (
            <p role="status" className="text-xs leading-relaxed text-muted-foreground">
              {copyState === "copied"
                ? "Paste it into any email app, then add your Spotify email."
                : "Select and copy the message below."}
            </p>
          )}
          {copyState === "manual" && (
            <textarea
              ref={manualCopy}
              aria-label="Email request"
              readOnly
              value={requestText}
              rows={7}
              className="w-full rounded-lg border bg-background p-3 text-sm leading-relaxed"
            />
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

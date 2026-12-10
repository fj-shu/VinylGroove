import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  useRouterState,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";
import recordPagesCss from "../record-pages.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";

function NotFoundComponent() {
  return (
    <div className="flex min-h-[70vh] items-center justify-center px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">This crate is empty</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist.
        </p>
        <Link
          to="/"
          className="mt-6 inline-flex rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
        >
          Go home
        </Link>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);
  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold text-foreground">This page didn't load</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong. Try refreshing or head back home.
        </p>
        <div className="mt-6 flex justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground"
          >
            Try again
          </button>
          <a href="/" className="rounded-md border px-4 py-2 text-sm">
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "VinylGroove" },
      { name: "description", content: "Bringing the unique experience of vinyl to digital music." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "stylesheet", href: recordPagesCss },
      { rel: "icon", href: "/favicon.ico", type: "image/x-icon" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Fraunces:wght@500;700;800;900&family=Rubik:wght@400;500;600&family=Space+Mono:wght@400;700&display=swap",
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

const NAV = [
  { to: "/explore", label: "Explore" },
  { to: "/collection", label: "Collection" },
  { to: "/play", label: "Play" },
  { to: "/spotify", label: "Spotify" },
] as const;

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const isHome = pathname === "/";
  const isPublic =
    isHome ||
    ["/explore", "/collection", "/play", "/spotify"].some(
      (path) => pathname === path || pathname.startsWith(`${path}/`),
    );
  return (
    <QueryClientProvider client={queryClient}>
      <div className={isPublic ? `record-app${isHome ? " is-home" : ""}` : undefined}>
        <header
          className={
            isPublic ? "home-header" : "sticky top-0 z-40 border-b bg-background/85 backdrop-blur"
          }
        >
          <nav
            className={
              isPublic
                ? "home-container home-navigation"
                : "mx-auto flex max-w-6xl flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
            }
          >
            <Link
              to="/"
              className={
                isPublic ? "home-brand" : "flex items-center gap-2 font-display text-sm font-bold"
              }
            >
              {isPublic ? (
                <svg viewBox="0 0 48 48" aria-hidden="true" className="home-brand-mark">
                  <circle
                    cx="24"
                    cy="24"
                    r="22"
                    fill="#160c07"
                    stroke="currentColor"
                    strokeWidth="1.4"
                  />
                  {[18, 14, 10].map((radius) => (
                    <circle
                      key={radius}
                      cx="24"
                      cy="24"
                      r={radius}
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="0.8"
                    />
                  ))}
                  <circle cx="24" cy="24" r="6" fill="#c57b2b" />
                  <circle cx="24" cy="24" r="1.2" fill="currentColor" />
                </svg>
              ) : (
                <span className="inline-block h-5 w-5 rounded-full vinyl-disc ring-2 ring-copper" />
              )}
              VinylGroove
            </Link>
            <div
              className={isPublic ? "home-links" : "flex w-full justify-between gap-1 sm:w-auto"}
            >
              {NAV.map((n) => (
                <Link
                  key={n.to}
                  to={n.to}
                  className={
                    isPublic
                      ? "home-navigation-link"
                      : "rounded px-2 py-1.5 font-display text-xs uppercase text-muted-foreground transition hover:text-foreground sm:px-3"
                  }
                  activeProps={{ className: isPublic ? "is-active" : "bg-muted text-accent" }}
                >
                  {n.label}
                </Link>
              ))}
            </div>
          </nav>
        </header>
        <main className={isHome ? "home-main" : isPublic ? "record-main" : undefined}>
          <Outlet />
        </main>
        {!isHome && (
          <footer
            className={
              isPublic
                ? "record-utility-footer home-container"
                : "mx-auto flex max-w-6xl flex-wrap justify-between gap-3 border-t px-4 py-6 text-xs text-muted-foreground"
            }
          >
            {!isPublic && <span>VinylGroove · Explore, collect, play.</span>}
            <Link to="/admin/login" className="underline">
              Content manager
            </Link>
          </footer>
        )}
      </div>
    </QueryClientProvider>
  );
}

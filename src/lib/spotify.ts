// Spotify PKCE auth + Web API helpers (browser only; call from effects/handlers).
const SCOPES =
  "streaming user-read-email user-read-private user-modify-playback-state user-read-playback-state";
// Keep legacy storage keys to preserve Spotify connections when the app is renamed.
const K = {
  client: "wax.spotify.clientId",
  verifier: "wax.spotify.verifier",
  token: "wax.spotify.token",
  oauth: "vinylgroove.spotify.oauth",
};

export type PlaybackState = {
  paused: boolean;
  position: number;
  duration: number;
  track_window: { current_track: { id: string; uri: string; name: string } };
};
export type PlayerEvents = {
  ready: { device_id: string };
  not_ready: { device_id: string };
  player_state_changed: PlaybackState | null;
  account_error: { message: string };
  authentication_error: { message: string };
  initialization_error: { message: string };
  playback_error: { message: string };
  autoplay_failed: undefined;
};
export type SpotifyPlayer = {
  connect(): Promise<boolean>;
  disconnect(): void;
  pause(): Promise<void>;
  resume(): Promise<void>;
  seek(ms: number): Promise<void>;
  activateElement(): Promise<void>;
  getCurrentState(): Promise<PlaybackState | null>;
  addListener<E extends keyof PlayerEvents>(
    event: E,
    callback: (value: PlayerEvents[E]) => void,
  ): boolean;
  removeListener<E extends keyof PlayerEvents>(
    event: E,
    callback: (value: PlayerEvents[E]) => void,
  ): boolean;
};

export const redirectUri = () => `${window.location.origin}/spotify`;
export const localSpotifyUrl = () => {
  const url = new URL("/spotify", window.location.href);
  url.protocol = "http:";
  url.hostname = "127.0.0.1";
  return url.href;
};

export function spotifyEnvironmentIssue(): string | null {
  const { protocol, hostname } = window.location;
  if (hostname === "localhost" || hostname.endsWith(".localhost"))
    return "Spotify does not accept localhost callback addresses. Use 127.0.0.1 on this computer, or an HTTPS address for other devices.";
  const localHttp = protocol === "http:" && ["127.0.0.1", "[::1]"].includes(hostname);
  if (protocol !== "https:" && !localHttp)
    return "Spotify login requires HTTPS when accessed over a network. Plain HTTP network addresses cannot use the browser's secure login features.";
  if (
    window.isSecureContext === false ||
    typeof globalThis.crypto?.getRandomValues !== "function" ||
    typeof globalThis.crypto?.subtle?.digest !== "function"
  )
    return "Secure browser cryptography is unavailable. Open VinylGroove directly in an up-to-date browser using HTTPS or a local 127.0.0.1 address.";
  return null;
}

// Public app identifier; PKCE does not use a browser-side Client Secret.
export const DEFAULT_SPOTIFY_CLIENT_ID = "abe73c7d1c8340c8a666f9e8ed3740f9";
export const getClientId = () => {
  const candidates = [localStorage.getItem(K.client), import.meta.env["VITE_SPOTIFY_CLIENT_ID"]];
  return (
    candidates.map((id) => id?.trim()).find((id) => id && /^[a-z0-9]{32}$/i.test(id)) ??
    DEFAULT_SPOTIFY_CLIENT_ID
  );
};
let authVersion = 0;
export const getAuthVersion = () => authVersion;
export const setClientId = (id: string) => {
  if (id.trim() !== getClientId()) logout();
  localStorage.setItem(K.client, id.trim());
};

function b64url(bytes: ArrayBuffer | Uint8Array) {
  return btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export function safeReturnTo(path: unknown) {
  if (typeof path !== "string" || !path.startsWith("/") || path.startsWith("//")) return "/spotify";
  try {
    const url = new URL(path, window.location.origin);
    return url.origin === window.location.origin &&
      ["/play", "/spotify", "/admin/albums"].includes(url.pathname)
      ? `${url.pathname}${url.search}`
      : "/spotify";
  } catch {
    return "/spotify";
  }
}

export async function authorizationUrl(returnTo = "/spotify") {
  const environmentIssue = spotifyEnvironmentIssue();
  if (environmentIssue) throw new Error(environmentIssue);
  if (!/^[a-z0-9]{32}$/i.test(getClientId()))
    throw new Error("Enter your Spotify app's Client ID.");
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(48)));
  const state = b64url(crypto.getRandomValues(new Uint8Array(24)));
  const challenge = b64url(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)),
  );
  localStorage.setItem(K.verifier, verifier);
  sessionStorage.setItem(
    K.oauth,
    JSON.stringify({
      state,
      verifier,
      clientId: getClientId(),
      returnTo: safeReturnTo(returnTo),
      createdAt: Date.now(),
    }),
  );
  const p = new URLSearchParams({
    client_id: getClientId(),
    response_type: "code",
    redirect_uri: redirectUri(),
    code_challenge_method: "S256",
    code_challenge: challenge,
    scope: SCOPES,
    state,
  });
  return `https://accounts.spotify.com/authorize?${p}`;
}

export async function login(returnTo = "/spotify") {
  window.location.assign(await authorizationUrl(returnTo));
}

// Only consume callbacks initiated in this tab; never exchange an unverified code.
export async function completeLogin(search: string) {
  const params = new URLSearchParams(search);
  let transaction;
  try {
    transaction = JSON.parse(sessionStorage.getItem(K.oauth) || "null");
  } catch {
    /* invalid session */
  }
  sessionStorage.removeItem(K.oauth);
  if (
    !transaction ||
    !params.get("state") ||
    params.get("state") !== transaction.state ||
    transaction.clientId !== getClientId() ||
    typeof transaction.verifier !== "string" ||
    typeof transaction.createdAt !== "number" ||
    Date.now() - transaction.createdAt > 600000 ||
    transaction.createdAt > Date.now()
  ) {
    localStorage.removeItem(K.verifier);
    throw new Error("Spotify login expired or could not be verified. Connect Spotify again.");
  }
  try {
    if (params.get("error"))
      throw new Error("Spotify access was declined. You can connect again when ready.");
    const code = params.get("code");
    if (!code)
      throw new Error("Spotify did not return an authorization code. Connect Spotify again.");
    await tokenRequest({
      grant_type: "authorization_code",
      code,
      redirect_uri: redirectUri(),
      code_verifier: transaction.verifier,
    });
    return safeReturnTo(transaction.returnTo);
  } finally {
    localStorage.removeItem(K.verifier);
  }
}

type Tok = { access_token: string; refresh_token?: string; expires_at: number };

export class SpotifyApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "SpotifyApiError";
  }
}

async function readResponse<T>(
  response: Response,
  operation: string,
  responseType: "json" | "empty" = "json",
): Promise<T> {
  // Player commands can acknowledge success with an opaque text body (200/202),
  // as well as the documented empty 204. Their bodies carry no application data.
  if (response.ok && (responseType === "empty" || response.status === 204)) return undefined as T;
  const text = await response.text();
  let payload: unknown;
  let validJson = false;
  try {
    payload = JSON.parse(text);
    validJson = true;
  } catch {
    // Preserve the HTTP failure below instead of masking it with a SyntaxError.
  }
  if (!response.ok) {
    const data = payload && typeof payload === "object" ? (payload as Record<string, unknown>) : {};
    const error = data["error"];
    const detail =
      typeof data["error_description"] === "string"
        ? data["error_description"]
        : typeof error === "string"
          ? error
          : error &&
              typeof error === "object" &&
              "message" in error &&
              typeof error.message === "string"
            ? error.message
            : "";
    const hint =
      response.status === 401
        ? "Reconnect Spotify and try again."
        : response.status === 403
          ? "Use Spotify Premium and ask the app owner to add your Spotify email to the app's user allowlist."
          : response.status === 429
            ? "Too many requests. Wait a moment and try again."
            : "Please try again.";
    throw new SpotifyApiError(
      response.status,
      `${operation} failed (HTTP ${response.status}). ${detail || hint}`,
    );
  }
  if (!validJson)
    throw new Error(
      `${operation} returned an invalid JSON response (HTTP ${response.status}). Please try again.`,
    );
  return payload as T;
}

async function spotifyRequest<T>(
  url: string,
  init: RequestInit,
  operation: string,
  responseType: "json" | "empty" = "json",
): Promise<T> {
  const controller = new AbortController();
  const cancel = () => controller.abort();
  if (init.signal?.aborted) throw new DOMException("Spotify request cancelled.", "AbortError");
  init.signal?.addEventListener("abort", cancel, { once: true });
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, 15000);
  try {
    const response = await fetch(url, { ...init, signal: controller.signal });
    return await readResponse<T>(response, operation, responseType);
  } catch (error) {
    if (timedOut)
      throw new Error(`${operation} timed out. Check your network or VPN connection and retry.`);
    if (init.signal?.aborted) throw new DOMException("Spotify request cancelled.", "AbortError");
    if (error instanceof TypeError)
      throw new Error(
        `${operation} could not reach Spotify. Check your network or browser blocking settings and retry.`,
      );
    throw error;
  } finally {
    clearTimeout(timer);
    init.signal?.removeEventListener("abort", cancel);
  }
}

async function tokenRequest(body: Record<string, string>) {
  const version = authVersion;
  const j = await spotifyRequest<{
    access_token: string;
    refresh_token?: string;
    expires_in: number;
  }>(
    "https://accounts.spotify.com/api/token",
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ client_id: getClientId(), ...body }),
    },
    "Spotify authorization",
  );
  if (
    !j ||
    typeof j.access_token !== "string" ||
    !j.access_token ||
    typeof j.expires_in !== "number" ||
    !Number.isFinite(j.expires_in) ||
    j.expires_in <= 0
  ) {
    throw new Error(
      "Spotify authorization returned incomplete token data. Reconnect Spotify and try again.",
    );
  }
  const prev = readTok();
  const refreshToken = typeof j.refresh_token === "string" ? j.refresh_token : prev?.refresh_token;
  const t: Tok = {
    access_token: j.access_token,
    ...(refreshToken ? { refresh_token: refreshToken } : {}),
    expires_at: Date.now() + j.expires_in * 1000 - 60000,
  };
  if (version !== authVersion)
    throw new Error("Spotify was disconnected. Connect again to continue.");
  localStorage.setItem(K.token, JSON.stringify(t));
  return t;
}

const readTok = (): Tok | null => {
  try {
    return JSON.parse(localStorage.getItem(K.token) || "null");
  } catch {
    return null;
  }
};

export async function exchangeCode(code: string) {
  return tokenRequest({
    grant_type: "authorization_code",
    code,
    redirect_uri: redirectUri(),
    code_verifier: localStorage.getItem(K.verifier) ?? "",
  });
}

let refreshRequest: { version: number; promise: Promise<Tok> } | null = null;
// A rejected token forces renewal unless another request has already replaced it.
export async function getToken(rejectedToken?: string): Promise<string | null> {
  const t = readTok();
  if (!t) return null;
  // The SDK must also wait for a rejected token's replacement, even before its
  // locally recorded expiry, instead of receiving the same invalid credential.
  if (refreshRequest?.version === authVersion) return (await refreshRequest.promise).access_token;
  if (Date.now() < t.expires_at && t.access_token !== rejectedToken) return t.access_token;
  if (!t.refresh_token) return null;
  if (!refreshRequest || refreshRequest.version !== authVersion) {
    const version = authVersion;
    const promise = tokenRequest({
      grant_type: "refresh_token",
      refresh_token: t.refresh_token,
    }).finally(() => {
      // An old session must not clear a newer session's in-flight refresh.
      if (refreshRequest?.promise === promise) refreshRequest = null;
    });
    refreshRequest = { version, promise };
  }
  return (await refreshRequest.promise).access_token;
}

export const logout = () => {
  authVersion++;
  localStorage.removeItem(K.token);
  localStorage.removeItem(K.verifier);
  sessionStorage.removeItem(K.oauth);
};

type SpotifyRequestInit = RequestInit & { responseType?: "json" | "empty" };

export async function api<T = unknown>(path: string, options: SpotifyRequestInit = {}): Promise<T> {
  const { responseType = "json", ...init } = options;
  const version = authVersion;
  const assertCurrentRequest = () => {
    if (init.signal?.aborted) throw new DOMException("Spotify request cancelled.", "AbortError");
    if (version !== authVersion)
      throw new Error("Spotify was disconnected. Connect again to continue.");
  };
  const request = (accessToken: string) => {
    assertCurrentRequest();
    const headers = new Headers(init.headers);
    headers.set("Authorization", `Bearer ${accessToken}`);
    if (!headers.has("Content-Type")) headers.set("Content-Type", "application/json");
    return spotifyRequest<T>(
      `https://api.spotify.com/v1${path}`,
      { ...init, headers },
      `Spotify ${(init.method ?? "GET").toUpperCase()} ${path.split("?")[0]}`,
      responseType,
    );
  };
  const reconnectError = (error: SpotifyApiError) =>
    new SpotifyApiError(401, `${error.message} Reconnect Spotify and try again.`);

  assertCurrentRequest();
  const token = await getToken();
  if (!token) throw new Error("Connect Spotify to continue.");
  try {
    return await request(token);
  } catch (error) {
    if (!(error instanceof SpotifyApiError) || error.status !== 401) throw error;
    assertCurrentRequest();
    let renewedToken: string | null;
    try {
      renewedToken = await getToken(token);
    } catch (refreshError) {
      // A rejected refresh grant needs authorization again. Temporary failures
      // retain the saved session and their original status for later recovery.
      if (
        refreshError instanceof SpotifyApiError &&
        (refreshError.status === 400 || refreshError.status === 401)
      )
        throw reconnectError(error);
      throw refreshError;
    }
    if (!renewedToken) throw reconnectError(error);
    try {
      return await request(renewedToken);
    } catch (retryError) {
      // Retry only once, even if Spotify rejects the renewed token too.
      if (retryError instanceof SpotifyApiError && retryError.status === 401)
        throw reconnectError(retryError);
      throw retryError;
    }
  }
}

let sdkPromise: Promise<void> | null = null;
export function loadSdk(): Promise<void> {
  const w = window as unknown as { Spotify?: unknown; onSpotifyWebPlaybackSDKReady?: () => void };
  if (w.Spotify) return Promise.resolve();
  if (sdkPromise) return sdkPromise;
  sdkPromise = new Promise<void>((resolve, reject) => {
    const s = document.createElement("script");
    const timeout = window.setTimeout(() => fail(), 20000);
    const fail = () => {
      window.clearTimeout(timeout);
      s.remove();
      sdkPromise = null;
      reject(new Error("Spotify player could not load. Please refresh and try again."));
    };
    w.onSpotifyWebPlaybackSDKReady = () => {
      window.clearTimeout(timeout);
      resolve();
    };
    s.onerror = fail;
    s.src = "https://sdk.scdn.co/spotify-player.js";
    document.body.appendChild(s);
  });
  return sdkPromise;
}

// Spotify PKCE auth + Web API helpers (browser only; call from effects/handlers).
const SCOPES = "streaming user-read-email user-read-private user-modify-playback-state user-read-playback-state";
const K = { client: "vinylgroove.spotify.clientId", verifier: "vinylgroove.spotify.verifier", token: "vinylgroove.spotify.token" };

// One-time copy from the pre-rename "wax." keys so an existing setup keeps working.
function migrateKeys() {
  const legacy: Record<string, string> = {
    client: "wax.spotify.clientId",
    verifier: "wax.spotify.verifier",
    token: "wax.spotify.token",
  };
  for (const [k, old] of Object.entries(legacy)) {
    const key = k as keyof typeof K;
    try {
      if (!localStorage.getItem(K[key]) && localStorage.getItem(old)) {
        localStorage.setItem(K[key], localStorage.getItem(old) as string);
      }
    } catch {}
  }
}
migrateKeys();

export const redirectUri = () => `${window.location.origin}/spotify`;
export const getClientId = () => localStorage.getItem(K.client) ?? "";
export const setClientId = (id: string) => localStorage.setItem(K.client, id.trim());

function b64url(bytes: ArrayBuffer | Uint8Array) {
  return btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function login() {
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(48)));
  localStorage.setItem(K.verifier, verifier);
  const challenge = b64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
  const p = new URLSearchParams({
    client_id: getClientId(), response_type: "code", redirect_uri: redirectUri(),
    code_challenge_method: "S256", code_challenge: challenge, scope: SCOPES,
  });
  window.location.href = `https://accounts.spotify.com/authorize?${p}`;
}

type Tok = { access_token: string; refresh_token?: string; expires_at: number };

async function tokenRequest(body: Record<string, string>) {
  const r = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: getClientId(), ...body }),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error_description || j.error || "Token error");
  const prev = readTok();
  const t: Tok = { access_token: j.access_token, refresh_token: j.refresh_token ?? prev?.refresh_token, expires_at: Date.now() + j.expires_in * 1000 - 60000 };
  localStorage.setItem(K.token, JSON.stringify(t));
  return t;
}

const readTok = (): Tok | null => { try { return JSON.parse(localStorage.getItem(K.token) || "null"); } catch { return null; } };

export async function exchangeCode(code: string) {
  return tokenRequest({ grant_type: "authorization_code", code, redirect_uri: redirectUri(), code_verifier: localStorage.getItem(K.verifier) ?? "" });
}

export async function getToken(): Promise<string | null> {
  const t = readTok();
  if (!t) return null;
  if (Date.now() < t.expires_at) return t.access_token;
  if (!t.refresh_token) return null;
  return (await tokenRequest({ grant_type: "refresh_token", refresh_token: t.refresh_token })).access_token;
}

export const logout = () => localStorage.removeItem(K.token);

export async function api<T = unknown>(path: string, init: RequestInit = {}): Promise<T> {
  const token = await getToken();
  const r = await fetch(`https://api.spotify.com/v1${path}`, {
    ...init, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(init.headers || {}) },
  });
  if (r.status === 204) return undefined as T;
  const text = await r.text();
  const j = text ? JSON.parse(text) : undefined;
  if (!r.ok) throw new Error(j?.error?.message || `Spotify error ${r.status}`);
  return j as T;
}

export function loadSdk(): Promise<void> {
  const w = window as unknown as { Spotify?: unknown; onSpotifyWebPlaybackSDKReady?: () => void };
  if (w.Spotify) return Promise.resolve();
  return new Promise((res) => {
    w.onSpotifyWebPlaybackSDKReady = () => res();
    const s = document.createElement("script");
    s.src = "https://sdk.scdn.co/spotify-player.js";
    document.body.appendChild(s);
  });
}

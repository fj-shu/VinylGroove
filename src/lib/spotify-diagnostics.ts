import { api } from "./spotify";
import { spotifyDeadline } from "./spotify-async";
import type { SpotifyActivationFailure } from "./spotify-playback";

type Policy = { allowsFeature: (feature: string) => boolean };
type Check = "ok" | "unauthorized" | "forbidden" | "rate-limited" | "unreachable";
export type SpotifyConnectionSnapshot = {
  stage: "sdk" | "device" | "ready" | "failed";
  lastEvent: string;
  connectResolved: boolean | null;
  readyReceived: boolean;
  deviceId: string;
  elapsedMs: number;
  activation?: SpotifyActivationFailure | null;
  automaticReconnects?: number;
};

function failedCheck(error: unknown): Check {
  const status = error && typeof error === "object" && "status" in error ? error.status : null;
  return status === 401
    ? "unauthorized"
    : status === 403
      ? "forbidden"
      : status === 429
        ? "rate-limited"
        : "unreachable";
}

async function mediaSupport() {
  const doc = document as Document & { permissionsPolicy?: Policy; featurePolicy?: Policy };
  const policy = doc.permissionsPolicy ?? doc.featurePolicy;
  const chromium = /Chrome|Chromium|Edg\//.test(navigator.userAgent);
  const result = {
    browser: chromium ? "chromium" : "other",
    secureContext: window.isSecureContext,
    embedded: window.self !== window.top,
    encryptedMediaAPI: typeof navigator.requestMediaKeySystemAccess === "function",
    encryptedMediaAllowed: policy?.allowsFeature("encrypted-media") ?? null,
    drm: "not-tested" as "not-tested" | "available" | "unavailable" | "blocked" | "timed-out",
  };
  if (!result.encryptedMediaAPI) return { ...result, drm: "unavailable" as const };
  if (result.encryptedMediaAllowed === false) return { ...result, drm: "blocked" as const };
  if (!chromium) return result;
  try {
    await spotifyDeadline(
      navigator.requestMediaKeySystemAccess("com.widevine.alpha", [
        {
          initDataTypes: ["cenc"],
          audioCapabilities: [{ contentType: 'audio/mp4; codecs="mp4a.40.2"' }],
        },
      ]),
      4000,
      "Protected media check timed out.",
    );
    return { ...result, drm: "available" as const };
  } catch (error) {
    return {
      ...result,
      drm:
        error instanceof Error && error.name === "SpotifyTimeoutError"
          ? ("timed-out" as const)
          : error instanceof Error && error.name === "NotAllowedError"
            ? ("blocked" as const)
            : ("unavailable" as const),
    };
  }
}

// This report deliberately excludes tokens, emails, account IDs and device IDs/names.
export async function checkSpotifyConnection(snapshot: SpotifyConnectionSnapshot) {
  const [media, account, devices] = await Promise.all([
    mediaSupport(),
    api<{ product?: string }>("/me")
      .then((profile) => ({
        check: "ok" as Check,
        subscription: ["premium", "free", "open"].includes(profile.product ?? "")
          ? profile.product!
          : "unreported",
      }))
      .catch((error: unknown) => ({ check: failedCheck(error), subscription: "unreported" })),
    api<{ devices: { id: string; name: string; is_active?: boolean; is_restricted?: boolean }[] }>(
      "/me/player/devices",
    )
      .then((response) => ({
        check: "ok" as Check,
        available: response.devices.length,
        vinylGrooveDevices: response.devices.filter(
          (device) => device.name === "VinylGroove Turntable",
        ).length,
        currentDeviceListed:
          !!snapshot.deviceId && response.devices.some((device) => device.id === snapshot.deviceId),
        currentDeviceActive:
          response.devices.find((device) => device.id === snapshot.deviceId)?.is_active ?? null,
        currentDeviceRestricted:
          response.devices.find((device) => device.id === snapshot.deviceId)?.is_restricted ?? null,
      }))
      .catch((error: unknown) => ({
        check: failedCheck(error),
        available: null,
        vinylGrooveDevices: null,
        currentDeviceListed: false,
        currentDeviceActive: null,
        currentDeviceRestricted: null,
      })),
  ]);
  const recommendation =
    media.drm === "unavailable" || media.drm === "blocked"
      ? "Chrome cannot use protected audio here. Allow protected content in Chrome, update/restart Chrome and retry."
      : account.subscription === "free" || account.subscription === "open"
        ? "Spotify reports a non-Premium subscription. Web playback requires Premium."
        : account.check === "unauthorized" || devices.check === "unauthorized"
          ? "Disconnect Spotify and authorize again; the current session was rejected."
          : account.check === "forbidden" || devices.check === "forbidden"
            ? "Spotify rejected a playback check. Reauthorize and verify this account has access to the test app."
            : devices.check !== "ok"
              ? "The playback-device API could not be reached. Check the browser network, VPN and blocking extensions."
              : !snapshot.readyReceived
                ? "The Spotify SDK has not reported a ready browser device. Check blocking extensions and network access to Spotify, then reconnect."
                : snapshot.activation?.reason === "restricted" ||
                    devices.currentDeviceRestricted === true
                  ? "Spotify marks this browser device as restricted; playback commands cannot control it. Reconnect the turntable."
                  : snapshot.activation?.reason === "command-404"
                    ? "Spotify rejected playback commands after device activation. Reconnect the turntable."
                    : !devices.currentDeviceListed
                      ? "The last ready browser device is no longer listed by Spotify. Reconnect the turntable."
                      : devices.currentDeviceActive === false
                        ? "This browser is listed but is not the active Spotify device. Select VinylGroove Turntable in Spotify's device picker, then retry."
                        : "The SDK has reported ready. Reconnect if this device is no longer available, then drop the needle again.";
  return {
    media,
    sdk: {
      stage: snapshot.stage,
      lastEvent: snapshot.lastEvent,
      connectResolved: snapshot.connectResolved,
      readyReceived: snapshot.readyReceived,
      elapsedMs: Math.round(snapshot.elapsedMs),
      automaticReconnects: snapshot.automaticReconnects ?? 0,
    },
    account,
    devices,
    activation: snapshot.activation ?? null,
    recommendation,
  };
}
export type SpotifyConnectionReport = Awaited<ReturnType<typeof checkSpotifyConnection>>;

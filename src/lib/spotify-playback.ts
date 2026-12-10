import { api, SpotifyApiError } from "./spotify";

export type SpotifyActivationFailure = {
  reason: "restricted" | "not-listed" | "not-active" | "command-404";
  attempts: number;
  transferAccepted: boolean;
  targetListed: boolean;
  targetActive: boolean | null;
  lastHttpStatus: 404 | null;
};

export class SpotifyDeviceUnavailableError extends Error {
  constructor(
    public readonly activation: SpotifyActivationFailure = {
      reason: "command-404",
      attempts: 0,
      transferAccepted: false,
      targetListed: false,
      targetActive: null,
      lastHttpStatus: 404,
    },
  ) {
    super(
      "Spotify could not activate this browser's device. Click Reconnect turntable, then drop the needle again.",
    );
    this.name = "SpotifyDeviceUnavailableError";
  }
}

function checkConnection(signal: AbortSignal) {
  if (signal.aborted) throw new DOMException("Spotify connection changed.", "AbortError");
}

function waitForDevice(signal: AbortSignal, milliseconds: number) {
  checkConnection(signal);
  return new Promise<void>((resolve, reject) => {
    const abort = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", abort);
      reject(new DOMException("Spotify connection changed.", "AbortError"));
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", abort);
      resolve();
    }, milliseconds);
    signal.addEventListener("abort", abort, { once: true });
  });
}

const deviceNotFound = (error: unknown) => error instanceof SpotifyApiError && error.status === 404;
const temporaryServerError = (error: unknown) =>
  error instanceof SpotifyApiError && [500, 502, 503, 504].includes(error.status);
const SERVER_RETRY_DELAYS = [1000, 2000];
// SDK ready can precede Web API registration. Back off rather than exhausting
// the registration window within two seconds or continuously hammering transfer.
const REGISTRATION_DELAYS = [400, 800, 1600, 2000, 2000, 2000, 2000];

// SDK ready is not a confirmation that the Web API sees this as the active device.
async function activateDevice(id: string, signal: AbortSignal, forceTransfer = false) {
  let transferred = false;
  let serverFailures = 0;
  let registrationAttempt = 0;
  const trace: SpotifyActivationFailure = {
    reason: "not-listed",
    attempts: 0,
    transferAccepted: false,
    targetListed: false,
    targetActive: null,
    lastHttpStatus: null,
  };
  while (registrationAttempt <= REGISTRATION_DELAYS.length) {
    trace.attempts++;
    checkConnection(signal);
    try {
      const { devices } = await api<{
        devices: { id: string; is_active: boolean; is_restricted?: boolean }[];
      }>("/me/player/devices", { signal });
      checkConnection(signal);
      const target = devices.find((device) => device.id === id);
      trace.targetListed = !!target;
      trace.targetActive = target?.is_active ?? null;
      trace.reason = target ? "not-active" : "not-listed";
      if (target?.is_restricted)
        throw new SpotifyDeviceUnavailableError({ ...trace, reason: "restricted" });
      if (target?.is_active && (!forceTransfer || transferred)) return;
      if (!transferred) {
        await api("/me/player", {
          method: "PUT",
          responseType: "empty",
          signal,
          body: JSON.stringify({ device_ids: [id], play: false }),
        });
        transferred = true;
        trace.transferAccepted = true;
      }
    } catch (error) {
      if (temporaryServerError(error)) {
        const delay = SERVER_RETRY_DELAYS[serverFailures++];
        if (delay === undefined) throw error;
        await waitForDevice(signal, delay);
        // A failed response can still have applied the transfer. Read the exact
        // device again before deciding whether another transfer is necessary.
        continue;
      }
      if (!deviceNotFound(error)) throw error;
      trace.lastHttpStatus = 404;
    }
    const delay = REGISTRATION_DELAYS[registrationAttempt++];
    if (delay !== undefined) await waitForDevice(signal, delay);
  }
  throw new SpotifyDeviceUnavailableError(trace);
}

export async function withSpotifyDevice(
  id: string,
  signal: AbortSignal,
  action: (recovered: boolean) => Promise<void>,
) {
  await activateDevice(id, signal);
  checkConnection(signal);
  try {
    await action(false);
  } catch (error) {
    if (!deviceNotFound(error)) throw error;
    // Recover only device 404s. Auth, Premium and rate-limit failures are not retried.
    await activateDevice(id, signal, true);
    checkConnection(signal);
    try {
      await action(true);
    } catch (retryError) {
      if (deviceNotFound(retryError)) throw new SpotifyDeviceUnavailableError();
      throw retryError;
    }
  }
}

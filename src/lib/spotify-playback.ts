import { api, SpotifyApiError } from "./spotify";

export class SpotifyDeviceUnavailableError extends Error {
  constructor() {
    super(
      "Spotify could not activate this browser's device. Click Reconnect turntable, then drop the needle again.",
    );
    this.name = "SpotifyDeviceUnavailableError";
  }
}

function checkConnection(signal: AbortSignal) {
  if (signal.aborted) throw new DOMException("Spotify connection changed.", "AbortError");
}

function waitForDevice(signal: AbortSignal) {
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
    }, 400);
    signal.addEventListener("abort", abort, { once: true });
  });
}

const deviceNotFound = (error: unknown) => error instanceof SpotifyApiError && error.status === 404;

// SDK ready is not a confirmation that the Web API sees this as the active device.
async function activateDevice(id: string, signal: AbortSignal, forceTransfer = false) {
  let transferred = false;
  for (let attempt = 0; attempt < 6; attempt++) {
    checkConnection(signal);
    try {
      const { devices } = await api<{
        devices: { id: string; is_active: boolean; is_restricted?: boolean }[];
      }>("/me/player/devices", { signal });
      checkConnection(signal);
      const target = devices.find((device) => device.id === id);
      if (target?.is_restricted) throw new SpotifyDeviceUnavailableError();
      if (target?.is_active && (!forceTransfer || transferred)) return;
      if (!transferred) {
        await api("/me/player", {
          method: "PUT",
          responseType: "empty",
          signal,
          body: JSON.stringify({ device_ids: [id], play: false }),
        });
        transferred = true;
      }
    } catch (error) {
      if (!deviceNotFound(error)) throw error;
    }
    if (attempt < 5) await waitForDevice(signal);
  }
  throw new SpotifyDeviceUnavailableError();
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

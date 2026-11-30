// SDK commands can remain pending after a device goes offline.
export class SpotifyTimeoutError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SpotifyTimeoutError";
  }
}

export async function spotifyDeadline<T>(
  promise: Promise<T>,
  milliseconds: number,
  message: string,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new SpotifyTimeoutError(message)), milliseconds);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

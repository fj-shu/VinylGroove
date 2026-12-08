import * as sp from "./spotify";
import { spotifyDeadline } from "./spotify-async";

type Session = {
  key: string;
  native: sp.SpotifyPlayer;
  readyId: string;
  connection: Promise<boolean> | null;
  pause: Promise<boolean>;
  owners: number;
  closed: boolean;
  idleTimer?: ReturnType<typeof setTimeout>;
};

export type SpotifyPlayerLease = {
  player: sp.SpotifyPlayer;
  release(): void;
  invalidate(): void;
};

// Browser-only lazy state. No SDK, token or user data is created during SSR.
let current: Session | null = null;

function close(session: Session) {
  if (session.closed) return;
  session.closed = true;
  clearTimeout(session.idleTimer);
  if (current === session) current = null;
  session.native.disconnect();
}

export function resetSpotifySession() {
  if (current) close(current);
}

function createSession(key: string): Session {
  const sdk = (
    window as unknown as {
      Spotify: { Player: new (options: object) => sp.SpotifyPlayer };
    }
  ).Spotify;
  const native = new sdk.Player({
    name: "VinylGroove Turntable",
    volume: 0.8,
    // The token callback belongs to the session, not to a route that may unmount.
    getOAuthToken: (callback: (token: string) => void) => {
      void sp.getToken().then(
        (token) => {
          if (!session.closed) callback(token ?? "");
        },
        () => {
          if (!session.closed) callback("");
        },
      );
    },
  });
  const session: Session = {
    key,
    native,
    readyId: "",
    connection: null,
    pause: Promise.resolve(true),
    owners: 0,
    closed: false,
  };
  native.addListener("ready", ({ device_id }) => {
    if (!session.closed) session.readyId = device_id;
  });
  native.addListener("not_ready", () => {
    session.readyId = "";
    if (!session.owners) close(session);
  });
  return session;
}

export async function acquireSpotifyPlayer(): Promise<SpotifyPlayerLease> {
  await sp.loadSdk();
  const key = `${sp.getClientId()}:${sp.getAuthVersion()}`;
  if (current && current.key !== key) close(current);
  const session = current ?? (current = createSession(key));
  clearTimeout(session.idleTimer);
  // A late pause from the outgoing page must finish before the next page plays.
  // A device that never acknowledges pause is discarded rather than reused.
  if (!(await session.pause) || session.closed) return acquireSpotifyPlayer();
  session.owners++;
  let released = false;
  const subscriptions = new Set<() => boolean>();
  const removals = new Map<unknown, Map<string, () => boolean>>();
  const assertOpen = () => {
    if (released || session.closed)
      throw new Error("Spotify session changed. Reconnect the turntable.");
  };
  const release = () => {
    if (released) return;
    released = true;
    subscriptions.forEach((remove) => remove());
    session.owners--;
    if (session.closed || session.owners) return;
    if (session.readyId) {
      session.pause = spotifyDeadline(
        session.native.pause(),
        3000,
        "Previous Spotify session pause timed out.",
      ).then(
        () => true,
        () => {
          close(session);
          return false;
        },
      );
    }
    // Keep the paused device across route transitions, then release idle sessions.
    session.idleTimer = setTimeout(() => close(session), 30000);
  };
  const player: sp.SpotifyPlayer = {
    connect: () => {
      assertOpen();
      session.connection ??= session.native.connect();
      return session.connection;
    },
    disconnect: () => {
      release();
      close(session);
    },
    pause: async () => {
      assertOpen();
      await session.native.pause();
    },
    resume: async () => {
      assertOpen();
      await session.native.resume();
    },
    seek: async (position) => {
      assertOpen();
      await session.native.seek(position);
    },
    activateElement: async () => {
      assertOpen();
      await session.native.activateElement();
    },
    getCurrentState: async () => {
      assertOpen();
      return session.native.getCurrentState();
    },
    addListener: <E extends keyof sp.PlayerEvents>(
      event: E,
      callback: (value: sp.PlayerEvents[E]) => void,
    ) => {
      assertOpen();
      // Replacing a callback must also cancel any queued ready-event replay.
      removals.get(callback)?.get(event)?.();
      let subscribed = true;
      const listener = (value: sp.PlayerEvents[E]) => {
        if (subscribed && !released && !session.closed) callback(value);
      };
      const registered = session.native.addListener(event, listener);
      if (!registered) return false;
      const events = removals.get(callback) ?? new Map<string, () => boolean>();
      const remove = () => {
        subscribed = false;
        subscriptions.delete(remove);
        events.delete(event);
        if (!events.size) removals.delete(callback);
        return session.native.removeListener(event, listener);
      };
      events.set(event, remove);
      removals.set(callback, events);
      subscriptions.add(remove);
      if (event === "ready" && session.readyId) {
        const id = session.readyId;
        queueMicrotask(() => {
          if (session.readyId === id) listener({ device_id: id } as sp.PlayerEvents[E]);
        });
      }
      return registered;
    },
    removeListener: (event, callback) => {
      // Each lease owns its subscriptions. Removal must use the wrapper registered
      // above, not the caller's original function.
      return removals.get(callback)?.get(event)?.() ?? false;
    },
  };
  return {
    player,
    release,
    invalidate: () => {
      release();
      close(session);
    },
  };
}

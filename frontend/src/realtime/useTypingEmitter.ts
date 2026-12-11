import { useCallback, useEffect, useRef } from 'react';
import { socketClient } from '../app/store';

/** Re-send "start" at most this often while the user keeps typing (receiver TTL is 6s). */
const START_THROTTLE_MS = 2_000;
/** Send "stop" after this much inactivity. */
const IDLE_STOP_MS = 3_000;

/**
 * Sender side of the typing indicator. Call `onInput(value)` on every change and `stop()` on send.
 * Switching rooms or unmounting also sends "stop" (effect cleanup).
 * `roomId` is null for a draft dialog: no room on the server yet, nobody to notify.
 */
export function useTypingEmitter(roomId: string | null) {
  const lastStartAt = useRef(0);
  const idleTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const stop = useCallback(() => {
    clearTimeout(idleTimer.current);
    if (roomId && lastStartAt.current !== 0) socketClient.typing(roomId, false);
    lastStartAt.current = 0;
  }, [roomId]);

  const onInput = useCallback(
    (value: string) => {
      if (!roomId) return;
      if (value.trim() === '') {
        stop();
        return;
      }
      const now = Date.now();
      if (now - lastStartAt.current > START_THROTTLE_MS) {
        socketClient.typing(roomId, true);
        lastStartAt.current = now;
      }
      clearTimeout(idleTimer.current);
      idleTimer.current = setTimeout(stop, IDLE_STOP_MS);
    },
    [roomId, stop],
  );

  useEffect(() => stop, [stop]);

  return { onInput, stop };
}

import { ServerEvents, WsErrorCode } from '@contracts';
import { messageReceived } from '../app/actions';
import type { AppStore } from '../app/store';
import { logout } from '../features/auth/authSlice';
import { fetchHistory } from '../features/messages/messageThunks';
import { presenceSnapshot, userOffline, userOnline } from '../features/presence/presenceSlice';
import { fetchRooms } from '../features/rooms/roomsSlice';
import { selectActiveRoomId } from '../features/ui/conversationSelectors';
import { typingChanged } from '../features/ui/uiSlice';
import { connectionChanged } from './connectionSlice';
import type { ChatSocket } from './socketClient';

/** Receiver-side safety net: hide "typing…" if no refresh arrives (sender refreshes every 2s). */
const TYPING_TTL_MS = 6_000;
/** Back-off before re-trying a handshake the server refused for a non-auth reason. */
const RETRY_REFUSED_HANDSHAKE_MS = 3_000;

/**
 * The single place where socket events become Redux actions. Returns an unbind function.
 *
 * Lifecycle:
 *  - `connect` fires on the first connect AND on every reconnect → resync rooms + open dialog,
 *    because any broadcast sent while we were offline is gone.
 *  - `connect_error` "UNAUTHORIZED" → token is invalid/expired → log out instead of retrying forever.
 *  - `disconnect` by the server (e.g. token expiry) → Socket.IO won't auto-reconnect, so try once
 *    ourselves: the handshake then either succeeds or fails with UNAUTHORIZED.
 */
export function bindRealtime(socket: ChatSocket, { dispatch, getState }: Pick<AppStore, 'dispatch' | 'getState'>) {
  const typingTimers = new Map<string, ReturnType<typeof setTimeout>>();
  let retryTimer: ReturnType<typeof setTimeout> | undefined;

  const resync = () => {
    void dispatch(fetchRooms());
    const roomId = selectActiveRoomId(getState());
    if (roomId) void dispatch(fetchHistory({ roomId, mode: 'latest' }));
  };

  socket.on('connect', () => {
    dispatch(connectionChanged('connected'));
    resync();
  });

  socket.on('disconnect', (reason) => {
    if (reason === 'io client disconnect') return; // we closed it ourselves (logout)
    dispatch(connectionChanged('reconnecting'));
    if (reason === 'io server disconnect') socket.connect();
  });

  socket.on('connect_error', (error) => {
    if (error.message === WsErrorCode.Unauthorized) {
      void dispatch(logout());
      return;
    }
    dispatch(connectionChanged('reconnecting'));
    // `active` is false when the server middleware refused us (e.g. DB down): Socket.IO won't retry by itself.
    if (!socket.active) {
      clearTimeout(retryTimer);
      retryTimer = setTimeout(() => socket.connect(), RETRY_REFUSED_HANDSHAKE_MS);
    }
  });

  socket.on(ServerEvents.PresenceSnapshot, ({ users }) => dispatch(presenceSnapshot(users)));
  socket.on(ServerEvents.PresenceOnline, ({ user }) => dispatch(userOnline(user)));
  socket.on(ServerEvents.PresenceOffline, ({ userId }) => dispatch(userOffline(userId)));

  socket.on(ServerEvents.MessageNew, ({ message, room }) => {
    const state = getState();
    const meId = state.auth.user?.id;
    const active = state.ui.active;
    // Open = this room is shown, or we're in a draft with this peer that this message turns into a room.
    const isOpen =
      selectActiveRoomId(state) === room.id ||
      (active?.kind === 'draft' && room.participants.some((p) => p.id === active.peer.id));
    clearTypingTimer(room.id);
    dispatch(messageReceived({ message, room, countAsUnread: message.senderId !== meId && !isOpen }));
  });

  socket.on(ServerEvents.TypingUpdate, ({ roomId, userId, isTyping }) => {
    if (userId === getState().auth.user?.id) return; // my own other tab
    clearTypingTimer(roomId);
    dispatch(typingChanged({ roomId, userId, isTyping }));
    if (isTyping) {
      typingTimers.set(
        roomId,
        setTimeout(() => {
          typingTimers.delete(roomId);
          dispatch(typingChanged({ roomId, userId, isTyping: false }));
        }, TYPING_TTL_MS),
      );
    }
  });

  function clearTypingTimer(roomId: string) {
    clearTimeout(typingTimers.get(roomId));
    typingTimers.delete(roomId);
  }

  return () => {
    clearTimeout(retryTimer);
    for (const t of typingTimers.values()) clearTimeout(t);
    socket.removeAllListeners();
  };
}

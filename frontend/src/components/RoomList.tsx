import { memo } from 'react';
import { useAppDispatch, useAppSelector } from '../app/hooks';
import { selectMeId } from '../features/auth/authSlice';
import { selectIsOnline } from '../features/presence/presenceSlice';
import { peerOf, selectRoomById, selectRoomIds, selectRoomsStatus, selectUnread } from '../features/rooms/roomsSlice';
import { selectActiveRoomId, selectTypingUserId } from '../features/ui/conversationSelectors';
import { conversationOpened } from '../features/ui/uiSlice';
import { formatShortTime } from '../lib/format';
import { Avatar } from './Avatar';

export function RoomList() {
  // Already sorted by the entity adapter; the array only changes when order/membership changes.
  const ids = useAppSelector(selectRoomIds);
  const status = useAppSelector(selectRoomsStatus);

  return (
    <section className="flex min-h-0 flex-1 flex-col">
      <h2 className="px-4 pt-3 pb-1 text-xs font-semibold tracking-wide text-zinc-500 uppercase">Chats</h2>
      <ul className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
        {status === 'loading' && <li className="px-2 py-2 text-xs text-zinc-400">Loading…</li>}
        {status === 'error' && <li className="px-2 py-2 text-xs text-rose-500">Could not load chats</li>}
        {status === 'ready' && ids.length === 0 && (
          <li className="px-2 py-2 text-xs text-zinc-400">No chats yet. Pick someone from the online list.</li>
        )}
        {ids.map((id) => (
          <RoomListItem key={id} roomId={id} />
        ))}
      </ul>
    </section>
  );
}

/**
 * Each row selects only its own data. When a message arrives in one room, only that row
 * (and the list order) updates.
 */
const RoomListItem = memo(function RoomListItem({ roomId }: { roomId: string }) {
  const dispatch = useAppDispatch();
  const room = useAppSelector((s) => selectRoomById(s, roomId));
  const meId = useAppSelector(selectMeId);
  const unread = useAppSelector((s) => selectUnread(s, roomId));
  const isActive = useAppSelector((s) => selectActiveRoomId(s) === roomId);
  const isTyping = useAppSelector((s) => selectTypingUserId(s, roomId) !== null);
  const peer = room ? peerOf(room, meId) : undefined;
  const peerOnline = useAppSelector((s) => (peer ? selectIsOnline(s, peer.id) : false));
  if (!room || !peer) return null;

  const last = room.lastMessage;
  const preview = isTyping ? 'typing…' : last ? `${last.senderId === meId ? 'You: ' : ''}${last.body}` : 'No messages yet';

  return (
    <li>
      <button
        type="button"
        onClick={() => dispatch(conversationOpened({ kind: 'room', roomId }))}
        className={`flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left transition ${
          isActive ? 'bg-zinc-200' : 'hover:bg-zinc-100'
        }`}
      >
        <Avatar name={peer.username} online={peerOnline} />
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <span className="truncate text-sm font-medium">{peer.username}</span>
            {last && <span className="shrink-0 text-[11px] text-zinc-400">{formatShortTime(last.createdAt)}</span>}
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className={`truncate text-xs ${isTyping ? 'text-emerald-600 italic' : 'text-zinc-500'}`}>{preview}</span>
            {unread > 0 && (
              <span className="shrink-0 rounded-full bg-sky-500 px-1.5 text-[11px] leading-[18px] font-semibold text-white">
                {unread}
              </span>
            )}
          </div>
        </div>
      </button>
    </li>
  );
});

import { memo } from 'react';
import { useAppDispatch, useAppSelector } from '../app/hooks';
import { selectOnlineOtherIds, selectOnlineUserById } from '../features/presence/presenceSlice';
import { openDialogWith } from '../features/ui/uiThunks';
import { Avatar } from './Avatar';

export function OnlineUsers() {
  const ids = useAppSelector(selectOnlineOtherIds);
  return (
    <section className="border-b border-zinc-200 px-2 py-3">
      <h2 className="px-2 text-xs font-semibold tracking-wide text-zinc-500 uppercase">Online · {ids.length}</h2>
      {ids.length === 0 ? (
        <p className="px-2 pt-2 text-xs text-zinc-400">Nobody else is online. Open another browser to try it out.</p>
      ) : (
        <ul className="mt-2 flex gap-1 overflow-x-auto pb-1">
          {ids.map((id) => (
            <OnlineUser key={id} userId={id} />
          ))}
        </ul>
      )}
    </section>
  );
}

/** Subscribes to its own user only: a presence change elsewhere doesn't re-render it. */
const OnlineUser = memo(function OnlineUser({ userId }: { userId: string }) {
  const user = useAppSelector((s) => selectOnlineUserById(s, userId));
  const dispatch = useAppDispatch();
  if (!user) return null;
  return (
    <li>
      <button
        type="button"
        title={`Message ${user.username}`}
        onClick={() => void dispatch(openDialogWith(user))}
        className="flex w-16 flex-col items-center gap-1 rounded-lg p-1.5 hover:bg-zinc-200"
      >
        <Avatar name={user.username} online />
        <span className="w-full truncate text-center text-xs">{user.username}</span>
      </button>
    </li>
  );
});

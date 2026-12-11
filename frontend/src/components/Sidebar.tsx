import { useAppDispatch, useAppSelector } from '../app/hooks';
import { logout, selectMe } from '../features/auth/authSlice';
import { Avatar } from './Avatar';
import { ConnectionBadge } from './ConnectionBadge';
import { OnlineUsers } from './OnlineUsers';
import { RoomList } from './RoomList';

export function Sidebar({ className = '' }: { className?: string }) {
  const me = useAppSelector(selectMe);
  const dispatch = useAppDispatch();

  return (
    <aside className={`${className} w-full shrink-0 flex-col border-zinc-200 bg-zinc-50 md:w-80 md:border-r`}>
      <header className="flex items-center gap-3 border-b border-zinc-200 px-4 py-3">
        <Avatar name={me?.username ?? '?'} size="sm" />
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold">{me?.username}</div>
          <ConnectionBadge />
        </div>
        <button
          type="button"
          onClick={() => void dispatch(logout())}
          className="rounded-md px-2 py-1 text-xs text-zinc-500 hover:bg-zinc-200 hover:text-zinc-900"
        >
          Log out
        </button>
      </header>
      <OnlineUsers />
      <RoomList />
    </aside>
  );
}

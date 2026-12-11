import { shallowEqual } from 'react-redux';
import { useAppDispatch, useAppSelector } from '../app/hooks';
import { selectIsOnline } from '../features/presence/presenceSlice';
import { selectActiveView } from '../features/ui/conversationSelectors';
import { conversationOpened } from '../features/ui/uiSlice';
import { Avatar } from './Avatar';
import { Composer } from './Composer';
import { MessageList } from './MessageList';
import { TypingIndicator } from './TypingIndicator';

export function ConversationPane() {
  // Primitive fields + shallowEqual: no re-render when unrelated rooms change.
  const view = useAppSelector(selectActiveView, shallowEqual);
  const peerOnline = useAppSelector((s) => (view ? selectIsOnline(s, view.peerId) : false));
  const dispatch = useAppDispatch();

  if (!view) {
    return (
      <div className="flex flex-1 items-center justify-center text-sm text-zinc-400">
        Select a chat or click someone who is online
      </div>
    );
  }

  return (
    <>
      <header className="flex items-center gap-3 border-b border-zinc-200 px-3 py-3 md:px-5">
        {/* Mobile only: back to the chats list */}
        <button
          type="button"
          aria-label="Back to chats"
          onClick={() => dispatch(conversationOpened(null))}
          className="-ml-1 rounded-md p-1.5 text-zinc-600 hover:bg-zinc-100 md:hidden"
        >
          <svg viewBox="0 0 20 20" fill="currentColor" className="h-5 w-5" aria-hidden="true">
            <path fillRule="evenodd" d="M12.79 5.23a.75.75 0 0 1-.02 1.06L8.83 10l3.94 3.71a.75.75 0 1 1-1.04 1.08l-4.5-4.25a.75.75 0 0 1 0-1.08l4.5-4.25a.75.75 0 0 1 1.06.02Z" clipRule="evenodd" />
          </svg>
        </button>
        <Avatar name={view.peerName} online={peerOnline} size="sm" />
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold">{view.peerName}</div>
          <div className="text-xs text-zinc-500">{peerOnline ? 'online' : 'offline'}</div>
        </div>
      </header>
      {/* key: reset scroll position and local state when switching dialogs */}
      <MessageList key={view.conversationKey} conversationKey={view.conversationKey} roomId={view.roomId} />
      <TypingIndicator roomId={view.roomId} peerName={view.peerName} />
      <Composer key={`c-${view.conversationKey}`} conversationKey={view.conversationKey} roomId={view.roomId} recipientId={view.peerId} />
    </>
  );
}

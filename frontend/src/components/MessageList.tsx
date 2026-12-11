import { memo, useEffect, useLayoutEffect, useRef } from 'react';
import { useAppDispatch, useAppSelector } from '../app/hooks';
import { selectMeId } from '../features/auth/authSlice';
import type { ConversationKey } from '../features/messages/conversationKey';
import { fetchHistory, retryMessage } from '../features/messages/messageThunks';
import { selectConversationKeys, selectHistoryState, selectMessageByKey } from '../features/messages/messagesSlice';
import { formatTime } from '../lib/format';

interface Props {
  conversationKey: ConversationKey;
  roomId: string | null;
}

/** Pixels from the bottom within which we consider the user "following" the conversation. */
const STICKY_BOTTOM_PX = 80;

export function MessageList({ conversationKey, roomId }: Props) {
  const dispatch = useAppDispatch();
  const keys = useAppSelector((s) => selectConversationKeys(s, conversationKey));
  const history = useAppSelector((s) => selectHistoryState(s, roomId));
  const scrollRef = useRef<HTMLDivElement>(null);
  const wasAtBottom = useRef(true);
  const prevFirstKey = useRef<string | undefined>(undefined);
  const prevScrollHeight = useRef(0);

  // First open of a room: load the latest page. (Reconnect resync is handled in bindRealtime.)
  useEffect(() => {
    if (roomId && !history) void dispatch(fetchHistory({ roomId, mode: 'latest' }));
  }, [roomId, history, dispatch]);

  // Keep the view pinned: follow new messages if we were at the bottom, keep position when older ones are prepended.
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const prepended = prevFirstKey.current !== undefined && keys[0] !== prevFirstKey.current && prevScrollHeight.current > 0;
    if (prepended && !wasAtBottom.current) el.scrollTop += el.scrollHeight - prevScrollHeight.current;
    else if (wasAtBottom.current) el.scrollTop = el.scrollHeight;
    prevFirstKey.current = keys[0];
    prevScrollHeight.current = el.scrollHeight;
  }, [keys]);

  const onScroll = () => {
    const el = scrollRef.current;
    if (el) wasAtBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < STICKY_BOTTOM_PX;
  };

  return (
    <div ref={scrollRef} onScroll={onScroll} className="min-h-0 flex-1 overflow-y-auto px-3 py-4 md:px-5">
      {roomId && history?.hasMore && (
        <div className="mb-3 text-center">
          <button
            type="button"
            disabled={history.status === 'loading'}
            onClick={() => void dispatch(fetchHistory({ roomId, mode: 'older' }))}
            className="rounded-full bg-zinc-100 px-3 py-1 text-xs text-zinc-600 hover:bg-zinc-200 disabled:opacity-50"
          >
            {history.status === 'loading' ? 'Loading…' : 'Load earlier messages'}
          </button>
        </div>
      )}
      {history?.status === 'error' && <p className="text-center text-xs text-rose-500">Could not load messages</p>}
      {keys.length === 0 && history?.status !== 'loading' && (
        <p className="mt-10 text-center text-sm text-zinc-400">No messages yet. Say hi 👋</p>
      )}
      <ul className="flex flex-col gap-1.5">
        {keys.map((key) => (
          <MessageItem key={key} messageKey={key} />
        ))}
      </ul>
    </div>
  );
}

const MessageItem = memo(function MessageItem({ messageKey }: { messageKey: string }) {
  const dispatch = useAppDispatch();
  const message = useAppSelector((s) => selectMessageByKey(s, messageKey));
  const mine = useAppSelector(selectMeId) === message?.senderId;
  if (!message) return null;

  return (
    <li className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
      <div
        className={`max-w-[85%] rounded-2xl md:max-w-[75%] px-3.5 py-2 text-sm ${
          mine ? 'bg-sky-500 text-white' : 'bg-zinc-100 text-zinc-900'
        } ${message.status === 'sending' ? 'opacity-60' : ''} ${message.status === 'failed' ? 'bg-rose-500' : ''}`}
      >
        <p className="break-words whitespace-pre-wrap">{message.body}</p>
        <div className={`mt-0.5 text-right text-[10px] ${mine ? 'text-white/70' : 'text-zinc-400'}`}>
          {message.status === 'sending' && 'sending…'}
          {message.status === 'sent' && formatTime(message.createdAt)}
          {message.status === 'failed' && (
            <button
              type="button"
              title={message.error}
              onClick={() => void dispatch(retryMessage(message.key))}
              className="font-semibold underline"
            >
              Failed. Retry
            </button>
          )}
        </div>
      </div>
    </li>
  );
});

import { MESSAGE_MAX_LENGTH } from '@contracts';
import { useState, type FormEvent, type KeyboardEvent } from 'react';
import { useAppDispatch, useAppSelector } from '../app/hooks';
import type { ConversationKey } from '../features/messages/conversationKey';
import { sendNewMessage } from '../features/messages/messageThunks';
import { selectConnectionStatus } from '../realtime/connectionSlice';
import { useTypingEmitter } from '../realtime/useTypingEmitter';

interface Props {
  conversationKey: ConversationKey;
  roomId: string | null;
  recipientId: string;
}

export function Composer({ conversationKey, roomId, recipientId }: Props) {
  const dispatch = useAppDispatch();
  const connected = useAppSelector(selectConnectionStatus) === 'connected';
  const [text, setText] = useState('');
  const typing = useTypingEmitter(roomId);

  const trimmed = text.trim();
  const tooLong = trimmed.length > MESSAGE_MAX_LENGTH;
  const canSend = trimmed.length > 0 && !tooLong;

  const submit = (event?: FormEvent) => {
    event?.preventDefault();
    if (!canSend) return;
    typing.stop();
    void dispatch(sendNewMessage({ conversationKey, recipientId, body: trimmed }));
    setText('');
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    // Enter sends, Shift+Enter inserts a newline. Ignore Enter while an IME composition is in progress.
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) submit(event);
  };

  return (
    <form onSubmit={submit} className="border-t border-zinc-200 px-3 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:px-4">
      <div className="flex items-end gap-2">
        <textarea
          value={text}
          rows={1}
          placeholder={connected ? 'Write a message…' : 'Write a message… (will be sent when reconnected)'}
          onChange={(e) => {
            setText(e.target.value);
            typing.onInput(e.target.value);
          }}
          onKeyDown={onKeyDown}
          onBlur={typing.stop}
          className="max-h-40 min-h-10 flex-1 resize-none rounded-xl border border-zinc-300 px-3 py-2 text-base outline-none md:text-sm focus:border-zinc-400 focus:ring-2 focus:ring-zinc-200"
        />
        <button
          type="submit"
          disabled={!canSend}
          className="h-10 rounded-xl bg-zinc-900 px-4 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:opacity-40"
        >
          Send
        </button>
      </div>
      {trimmed.length > MESSAGE_MAX_LENGTH * 0.9 && (
        <p className={`mt-1 text-right text-xs ${tooLong ? 'text-rose-600' : 'text-zinc-400'}`}>
          {trimmed.length}/{MESSAGE_MAX_LENGTH}
        </p>
      )}
    </form>
  );
}

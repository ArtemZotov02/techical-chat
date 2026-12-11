import { useAppSelector } from '../app/hooks';
import { selectTypingUserId } from '../features/ui/conversationSelectors';

export function TypingIndicator({ roomId, peerName }: { roomId: string | null; peerName: string }) {
  const typing = useAppSelector((s) => selectTypingUserId(s, roomId) !== null);
  return (
    <div className="h-5 px-3 text-xs md:px-5 text-zinc-500 italic" aria-live="polite">
      {typing && `${peerName} is typing…`}
    </div>
  );
}

import { useAppSelector } from '../app/hooks';
import { selectHasActiveConversation } from '../features/ui/conversationSelectors';
import { useRealtimeConnection } from '../realtime/useRealtimeConnection';
import { ConversationPane } from './ConversationPane';
import { Sidebar } from './Sidebar';

/**
 * Desktop (md+): sidebar and conversation side by side.
 * Mobile: one screen at a time, the list or the open dialog (with a back button), like most messengers.
 */
export function ChatPage() {
  useRealtimeConnection();
  const hasActive = useAppSelector(selectHasActiveConversation);

  return (
    <div className="flex h-dvh">
      <Sidebar className={hasActive ? 'hidden md:flex' : 'flex'} />
      <main className={`${hasActive ? 'flex' : 'hidden md:flex'} min-w-0 flex-1 flex-col bg-white`}>
        <ConversationPane />
      </main>
    </div>
  );
}

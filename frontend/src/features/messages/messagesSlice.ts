import { createEntityAdapter, createSlice, type EntityState } from '@reduxjs/toolkit';
import type { MessageDto, RoomDto } from '@contracts';
import { messageReceived } from '../../app/actions';
import type { RootState } from '../../app/store';
import { draftKey, messageKey, type ConversationKey } from './conversationKey';
import { fetchHistory, sendMessage } from './messageThunks';

export type MessageStatus = 'sending' | 'sent' | 'failed';

export interface ChatMessage {
  key: string;
  /** Server id; null until acknowledged. */
  id: string | null;
  conversationKey: ConversationKey;
  senderId: string;
  /** Only set for messages we send (needed to retry). */
  recipientId?: string;
  body: string;
  clientMessageId: string;
  createdAt: string;
  status: MessageStatus;
  error?: string;
}

interface HistoryState {
  status: 'loading' | 'loaded' | 'error';
  hasMore: boolean;
  /** At least one page arrived. A later `latest` refetch (resync) must not reset `hasMore`. */
  loadedOnce: boolean;
}

export interface MessagesState extends EntityState<ChatMessage, string> {
  /** Ordered message keys per conversation (oldest → newest). Components subscribe to one list. */
  byConversation: Record<ConversationKey, string[]>;
  history: Record<string, HistoryState>;
}

const adapter = createEntityAdapter<ChatMessage, string>({ selectId: (m) => m.key });
const initialState: MessagesState = adapter.getInitialState({ byConversation: {}, history: {} });

const fromServer = (m: MessageDto): ChatMessage => ({
  key: messageKey(m.senderId, m.clientMessageId),
  id: m.id,
  conversationKey: m.roomId,
  senderId: m.senderId,
  body: m.body,
  clientMessageId: m.clientMessageId,
  createdAt: m.createdAt,
  status: 'sent',
});

/**
 * Confirmed messages ordered by server time (ties by id); unconfirmed ones always at the end,
 * because their local timestamps come from a different clock.
 */
function sortKeys(state: MessagesState, keys: string[]): void {
  keys.sort((ka, kb) => {
    const a = state.entities[ka];
    const b = state.entities[kb];
    if (!a || !b) return 0;
    const aPending = a.id === null;
    const bPending = b.id === null;
    if (aPending !== bPending) return aPending ? 1 : -1;
    return a.createdAt.localeCompare(b.createdAt) || (a.id ?? a.key).localeCompare(b.id ?? b.key);
  });
}

/** Add keys to a conversation without duplicates, keeping order. */
function addToConversation(state: MessagesState, conversationKey: ConversationKey, keys: string[]): void {
  const list = (state.byConversation[conversationKey] ??= []);
  const present = new Set(list);
  for (const key of keys) if (!present.has(key)) list.push(key);
  sortKeys(state, list);
}

/** Store a server message: upsert (keeping e.g. recipientId) and mark it sent. Idempotent. */
function upsertServerMessage(state: MessagesState, dto: MessageDto): string {
  const incoming = fromServer(dto);
  const existing = state.entities[incoming.key];
  adapter.upsertOne(state, existing ? { ...existing, ...incoming, error: undefined } : incoming);
  return incoming.key;
}

/** Once a room exists, fold the draft conversation with its participant into it. */
function absorbDrafts(state: MessagesState, room: RoomDto): void {
  for (const participant of room.participants) {
    const draft = draftKey(participant.id);
    const keys = state.byConversation[draft];
    if (!keys) continue;
    for (const key of keys) {
      const m = state.entities[key];
      if (m) m.conversationKey = room.id;
    }
    delete state.byConversation[draft];
    addToConversation(state, room.id, keys);
  }
}

const messagesSlice = createSlice({
  name: 'messages',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      // Optimistic insert (or re-send of a failed message).
      .addCase(sendMessage.pending, (state, { meta: { arg } }) => {
        const key = messageKey(arg.senderId, arg.clientMessageId);
        const existing = state.entities[key];
        if (existing) {
          if (existing.status === 'failed') {
            existing.status = 'sending';
            existing.error = undefined;
          }
          return;
        }
        adapter.addOne(state, {
          key,
          id: null,
          conversationKey: arg.conversationKey,
          senderId: arg.senderId,
          recipientId: arg.recipientId,
          body: arg.body,
          clientMessageId: arg.clientMessageId,
          createdAt: arg.createdAt,
          status: 'sending',
        });
        addToConversation(state, arg.conversationKey, [key]);
      })
      .addCase(sendMessage.fulfilled, (state, { payload: { message, room } }) => {
        const key = upsertServerMessage(state, message);
        absorbDrafts(state, room);
        addToConversation(state, room.id, [key]);
      })
      .addCase(sendMessage.rejected, (state, { meta: { arg }, error }) => {
        const message = state.entities[messageKey(arg.senderId, arg.clientMessageId)];
        // The broadcast may already have confirmed it even though the ack was lost: keep "sent".
        if (message && message.status === 'sending') {
          message.status = 'failed';
          message.error = error.message ?? 'Failed to send';
        }
      })
      // Real-time delivery (also echoes our own messages to our other tabs and to this one).
      .addCase(messageReceived, (state, { payload: { message, room } }) => {
        const key = upsertServerMessage(state, message);
        absorbDrafts(state, room);
        addToConversation(state, room.id, [key]);
      })
      .addCase(fetchHistory.pending, (state, { meta: { arg } }) => {
        const current = state.history[arg.roomId];
        state.history[arg.roomId] = { hasMore: current?.hasMore ?? false, loadedOnce: current?.loadedOnce ?? false, status: 'loading' };
      })
      .addCase(fetchHistory.fulfilled, (state, { meta: { arg }, payload }) => {
        const current = state.history[arg.roomId];
        const keys = payload.messages.map((m) => upsertServerMessage(state, m));
        addToConversation(state, arg.roomId, keys);
        // `hasMore` describes what is *older than the oldest loaded message*: only the first page
        // and "older" pages know that. A resync of the latest page keeps the existing value.
        const keepExisting = arg.mode === 'latest' && current?.loadedOnce;
        state.history[arg.roomId] = {
          status: 'loaded',
          loadedOnce: true,
          hasMore: keepExisting ? current.hasMore : payload.hasMore,
        };
      })
      .addCase(fetchHistory.rejected, (state, { meta: { arg } }) => {
        const current = state.history[arg.roomId];
        state.history[arg.roomId] = { hasMore: current?.hasMore ?? false, loadedOnce: current?.loadedOnce ?? false, status: 'error' };
      });
  },
});

export const messagesReducer = messagesSlice.reducer;

const EMPTY: string[] = [];
export const selectConversationKeys = (state: RootState, key: ConversationKey | null): string[] =>
  (key && state.messages.byConversation[key]) || EMPTY;
export const selectMessageByKey = (state: RootState, key: string): ChatMessage | undefined =>
  state.messages.entities[key];
export const selectHistoryState = (state: RootState, roomId: string | null): HistoryState | undefined =>
  roomId ? state.messages.history[roomId] : undefined;

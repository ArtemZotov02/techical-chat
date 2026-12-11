import { HISTORY_PAGE_SIZE, MESSAGE_MAX_LENGTH, type HistoryResult, type SendMessageResult } from '@contracts';
import { createAppAsyncThunk } from '../../app/hooks';
import { newClientMessageId } from '../../lib/id';
import type { ConversationKey } from './conversationKey';

export interface SendMessageArg {
  conversationKey: ConversationKey;
  recipientId: string;
  senderId: string;
  body: string;
  clientMessageId: string;
  /** Local time, only used to order pending messages. Replaced by the server time on ack. */
  createdAt: string;
}

/**
 * Low-level send. The `pending` action inserts the optimistic message; `fulfilled` swaps in the
 * server's copy; `rejected` (validation error or ack timeout) marks it failed. Retrying dispatches
 * this again with the same `clientMessageId`, which the server deduplicates.
 */
export const sendMessage = createAppAsyncThunk(
  'messages/send',
  (arg: SendMessageArg, { extra }): Promise<SendMessageResult> =>
    extra.socketClient.sendMessage({
      recipientId: arg.recipientId,
      body: arg.body,
      clientMessageId: arg.clientMessageId,
    }),
);

/** Composer entry point: builds the optimistic message metadata from the current state. */
export const sendNewMessage = createAppAsyncThunk(
  'messages/sendNew',
  async ({ conversationKey, recipientId, body }: { conversationKey: ConversationKey; recipientId: string; body: string }, { getState, dispatch }) => {
    const senderId = getState().auth.user?.id;
    const text = body.trim();
    if (!senderId || !text || text.length > MESSAGE_MAX_LENGTH) return;
    await dispatch(
      sendMessage({
        conversationKey,
        recipientId,
        senderId,
        body: text,
        clientMessageId: newClientMessageId(),
        createdAt: new Date().toISOString(),
      }),
    );
  },
);

export const retryMessage = createAppAsyncThunk('messages/retry', async (key: string, { getState, dispatch }) => {
  const message = getState().messages.entities[key];
  if (!message || message.status !== 'failed' || !message.recipientId) return;
  await dispatch(
    sendMessage({
      conversationKey: message.conversationKey,
      recipientId: message.recipientId,
      senderId: message.senderId,
      body: message.body,
      clientMessageId: message.clientMessageId,
      createdAt: message.createdAt,
    }),
  );
});

export interface FetchHistoryArg {
  roomId: string;
  /** `latest`: newest page (initial load and resync after reconnect). `older`: the page before the oldest loaded message. */
  mode: 'latest' | 'older';
}

export const fetchHistory = createAppAsyncThunk(
  'messages/fetchHistory',
  ({ roomId, mode }: FetchHistoryArg, { getState, extra }): Promise<HistoryResult> => {
    const { messages } = getState();
    const oldestId =
      mode === 'older'
        ? (messages.byConversation[roomId] ?? []).map((k) => messages.entities[k]).find((m) => m?.id)?.id
        : undefined;
    return extra.socketClient.history({ roomId, limit: HISTORY_PAGE_SIZE, ...(oldestId ? { beforeId: oldestId } : {}) });
  },
  {
    // Don't stack identical requests (e.g. scroll spam or a reconnect during the initial load).
    condition: ({ roomId }, { getState }) => getState().messages.history[roomId]?.status !== 'loading',
  },
);

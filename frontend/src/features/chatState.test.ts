import type { MessageDto, RoomDto, UserDto } from '@contracts';
import { describe, expect, it } from 'vitest';
import { messageReceived } from '../app/actions';
import { createAppStore, type ThunkExtra } from '../app/store';
import { draftKey, messageKey } from './messages/conversationKey';
import { sendMessage } from './messages/messageThunks';
import { presenceSnapshot, userOffline, userOnline } from './presence/presenceSlice';
import { conversationOpened, typingChanged } from './ui/uiSlice';

const me: UserDto = { id: 'me', username: 'me' };
const bob: UserDto = { id: 'bob', username: 'bob' };
const carol: UserDto = { id: 'carol', username: 'carol' };

const msg = (over: Partial<MessageDto>): MessageDto => ({
  id: 'm1',
  roomId: 'r-bob',
  senderId: 'bob',
  body: 'hi',
  clientMessageId: 'c1',
  createdAt: '2026-01-01T10:00:00.000Z',
  ...over,
});

const room = (id: string, peer: UserDto, last: MessageDto | null): RoomDto => ({
  id,
  type: 'DIRECT',
  participants: [me, peer],
  lastMessage: last,
  lastActivityAt: last?.createdAt ?? '2026-01-01T00:00:00.000Z',
});

/** Reducers are exercised through a real store; the socket client is never touched by plain actions. */
const makeStore = () => createAppStore({ socketClient: {} as ThunkExtra['socketClient'] });

describe('rooms list', () => {
  it('moves the room with the newest message to the top and counts unread', () => {
    const store = makeStore();
    const older = msg({ id: 'a', roomId: 'r-carol', senderId: 'carol', createdAt: '2026-01-01T09:00:00.000Z' });
    store.dispatch(messageReceived({ message: older, room: room('r-carol', carol, older), countAsUnread: true }));
    const newer = msg({ createdAt: '2026-01-01T11:00:00.000Z' });
    store.dispatch(messageReceived({ message: newer, room: room('r-bob', bob, newer), countAsUnread: true }));

    const state = store.getState();
    expect(state.rooms.ids).toEqual(['r-bob', 'r-carol']);
    expect(state.rooms.unread).toEqual({ 'r-bob': 1, 'r-carol': 1 });

    store.dispatch(conversationOpened({ kind: 'room', roomId: 'r-bob' }));
    expect(store.getState().rooms.unread['r-bob']).toBeUndefined();
  });

  it('ignores an out-of-order older summary', () => {
    const store = makeStore();
    const newer = msg({ id: 'n', clientMessageId: 'n', body: 'newer', createdAt: '2026-01-01T12:00:00.000Z' });
    const older = msg({ id: 'o', clientMessageId: 'o', body: 'older', createdAt: '2026-01-01T11:00:00.000Z' });
    store.dispatch(messageReceived({ message: newer, room: room('r-bob', bob, newer), countAsUnread: false }));
    store.dispatch(messageReceived({ message: older, room: room('r-bob', bob, older), countAsUnread: false }));
    expect(store.getState().rooms.entities['r-bob']?.lastMessage?.body).toBe('newer');
  });
});

describe('messages', () => {
  const arg = {
    conversationKey: draftKey('bob'),
    recipientId: 'bob',
    senderId: 'me',
    body: 'hello',
    clientMessageId: 'cm-1',
    createdAt: '2026-01-01T10:00:00.000Z',
  };
  const key = messageKey('me', 'cm-1');
  const serverCopy = msg({ id: 's1', senderId: 'me', clientMessageId: 'cm-1', body: 'hello' });

  it('optimistic draft message becomes sent and moves into the new room on ack', () => {
    const store = makeStore();
    store.dispatch(sendMessage.pending('req', arg));
    expect(store.getState().messages.entities[key]?.status).toBe('sending');
    expect(store.getState().messages.byConversation[draftKey('bob')]).toEqual([key]);

    store.dispatch(sendMessage.fulfilled({ message: serverCopy, room: room('r-bob', bob, serverCopy) }, 'req', arg));
    const state = store.getState().messages;
    expect(state.entities[key]).toMatchObject({ status: 'sent', id: 's1' });
    expect(state.byConversation['r-bob']).toEqual([key]);
    expect(state.byConversation[draftKey('bob')]).toBeUndefined();
  });

  it('does not duplicate when the broadcast arrives before the ack, and a late timeout keeps it sent', () => {
    const store = makeStore();
    store.dispatch(sendMessage.pending('req', arg));
    store.dispatch(messageReceived({ message: serverCopy, room: room('r-bob', bob, serverCopy), countAsUnread: false }));
    store.dispatch(sendMessage.rejected(new Error('timeout'), 'req', arg));

    const state = store.getState().messages;
    expect(state.byConversation['r-bob']).toEqual([key]);
    expect(state.entities[key]?.status).toBe('sent');
  });

  it('marks a message failed when the send is rejected', () => {
    const store = makeStore();
    store.dispatch(sendMessage.pending('req', arg));
    store.dispatch(sendMessage.rejected(new Error('The server did not respond in time'), 'req', arg));
    expect(store.getState().messages.entities[key]).toMatchObject({ status: 'failed', error: 'The server did not respond in time' });
  });
});

describe('presence & typing', () => {
  it('handles snapshot / online / offline idempotently', () => {
    const store = makeStore();
    store.dispatch(presenceSnapshot([bob]));
    store.dispatch(userOnline(carol));
    store.dispatch(userOnline(carol)); // second tab
    store.dispatch(userOffline('bob'));
    expect(store.getState().presence.ids).toEqual(['carol']);
  });

  it('clears the typing indicator when the typist’s message arrives', () => {
    const store = makeStore();
    store.dispatch(typingChanged({ roomId: 'r-bob', userId: 'bob', isTyping: true }));
    const m = msg({});
    store.dispatch(messageReceived({ message: m, room: room('r-bob', bob, m), countAsUnread: false }));
    expect(store.getState().ui.typing['r-bob']).toBeUndefined();
  });
});

import { randomUUID } from 'node:crypto';
import {
  ClientEvents,
  ServerEvents,
  WsErrorCode,
  type AuthResponseDto,
  type AckResponse,
} from '../src/contracts';
import {
  closeAllSockets,
  connect,
  expectNoEvent,
  nextEvent,
  registerUser,
  sleep,
  startApp,
  type ClientSocket,
  type TestApp,
} from './helpers';

/** openspec/specs/presence, direct-messaging, typing-indicator */
describe('Chat over Socket.IO', () => {
  let t: TestApp;
  let alice: AuthResponseDto;
  let bob: AuthResponseDto;

  beforeAll(async () => {
    t = await startApp();
  });
  beforeEach(async () => {
    [alice, bob] = await Promise.all([registerUser(t.app, 'alice'), registerUser(t.app, 'bob')]);
  });
  afterEach(async () => {
    closeAllSockets();
    await sleep(250); // let presence grace timers (150ms in tests) settle between tests
  });
  afterAll(async () => {
    await t.app.close();
  });

  const send = (socket: ClientSocket, recipientId: string, body: string, clientMessageId: string = randomUUID()) =>
    socket.emitWithAck(ClientEvents.MessageSend, { recipientId, body, clientMessageId });

  const ok = <T>(res: AckResponse<T>): T => {
    if (!res.ok) throw new Error(`Expected ok ack, got ${res.error.code}: ${res.error.message}`);
    return res.data;
  };

  describe('presence', () => {
    it('sends a snapshot on connect and broadcasts online/offline', async () => {
      const a = await connect(t.url, alice.accessToken);
      const onlineSeen = nextEvent(a, ServerEvents.PresenceOnline, 3000, (p) => p.user.id === bob.user.id);
      const b = await connect(t.url, bob.accessToken);
      await onlineSeen;

      const snapshot = await nextEvent(b, ServerEvents.PresenceSnapshot);
      expect(snapshot.users.map((u) => u.id)).toEqual(expect.arrayContaining([alice.user.id, bob.user.id]));

      const offlineSeen = nextEvent(a, ServerEvents.PresenceOffline, 3000, (p) => p.userId === bob.user.id);
      b.disconnect();
      await offlineSeen;
    });

    it('keeps a user online while one of their tabs is still open', async () => {
      const a = await connect(t.url, alice.accessToken);
      const b1 = await connect(t.url, bob.accessToken);
      await connect(t.url, bob.accessToken); // second tab
      b1.disconnect();
      await expectNoEvent(a, ServerEvents.PresenceOffline, 500);
    });

    it('does not flicker offline on a quick reconnect (grace period)', async () => {
      const a = await connect(t.url, alice.accessToken);
      const b = await connect(t.url, bob.accessToken);
      b.disconnect();
      await connect(t.url, bob.accessToken);
      await expectNoEvent(a, ServerEvents.PresenceOffline, 500);
    });
  });

  describe('direct messaging', () => {
    it('creates the dialog on the first message and delivers it to every tab of both users', async () => {
      const a = await connect(t.url, alice.accessToken);
      const b1 = await connect(t.url, bob.accessToken);
      const b2 = await connect(t.url, bob.accessToken);

      const [ack, onB1, onB2, echoA] = await Promise.all([
        send(a, bob.user.id, '  hello bob  '),
        nextEvent(b1, ServerEvents.MessageNew),
        nextEvent(b2, ServerEvents.MessageNew),
        nextEvent(a, ServerEvents.MessageNew),
      ]);
      const { message, room } = ok(ack);

      expect(message.body).toBe('hello bob'); // trimmed by validation
      expect(onB1.message.id).toBe(message.id);
      expect(onB2.message.id).toBe(message.id);
      expect(echoA.room.id).toBe(room.id);
      expect(room.participants.map((p) => p.id).sort()).toEqual([alice.user.id, bob.user.id].sort());

      // The new room is in both users' lists, and later messages flow through the room channel.
      const bobRooms = ok(await b1.emitWithAck(ClientEvents.RoomsList));
      expect(bobRooms[0]?.id).toBe(room.id);
      expect(bobRooms[0]?.lastMessage?.id).toBe(message.id);

      const [reply, onA] = await Promise.all([send(b2, alice.user.id, 'hi alice'), nextEvent(a, ServerEvents.MessageNew)]);
      expect(ok(reply).room.id).toBe(room.id);
      expect(onA.message.body).toBe('hi alice');
    });

    it('is idempotent: a retry with the same clientMessageId is stored and broadcast once', async () => {
      const a = await connect(t.url, alice.accessToken);
      const b = await connect(t.url, bob.accessToken);
      const clientMessageId = randomUUID();

      const first = ok(await send(a, bob.user.id, 'once', clientMessageId));
      await nextEvent(b, ServerEvents.MessageNew);
      const secondReceived = expectNoEvent(b, ServerEvents.MessageNew, 500);
      const retry = ok(await send(a, bob.user.id, 'once', clientMessageId));
      await secondReceived;

      expect(retry.message.id).toBe(first.message.id);
      const history = ok(await a.emitWithAck(ClientEvents.MessagesHistory, { roomId: first.room.id }));
      expect(history.messages).toHaveLength(1);
    });

    it('keeps a single dialog when both users send their first message at the same time', async () => {
      const a = await connect(t.url, alice.accessToken);
      const b = await connect(t.url, bob.accessToken);
      const [ra, rb] = await Promise.all([send(a, bob.user.id, 'hey'), send(b, alice.user.id, 'hey!')]);
      expect(ok(ra).room.id).toBe(ok(rb).room.id);
    });

    it('rejects invalid messages with a typed error ack', async () => {
      const a = await connect(t.url, alice.accessToken);

      const empty = await send(a, bob.user.id, '   ');
      expect(empty).toMatchObject({ ok: false, error: { code: WsErrorCode.ValidationError } });

      const self = await send(a, alice.user.id, 'me');
      expect(self).toMatchObject({ ok: false, error: { code: WsErrorCode.ValidationError } });

      const ghost = await send(a, randomUUID(), 'anyone?');
      expect(ghost).toMatchObject({ ok: false, error: { code: WsErrorCode.NotFound } });

      const tooLong = await send(a, bob.user.id, 'x'.repeat(2001));
      expect(tooLong).toMatchObject({ ok: false, error: { code: WsErrorCode.ValidationError } });
    });

    it('pages history and forbids non-participants', async () => {
      const a = await connect(t.url, alice.accessToken);
      let roomId = '';
      for (let i = 0; i < 5; i++) roomId = ok(await send(a, bob.user.id, `m${i}`)).room.id;

      const latest = ok(await a.emitWithAck(ClientEvents.MessagesHistory, { roomId, limit: 3 }));
      expect(latest.messages.map((m) => m.body)).toEqual(['m2', 'm3', 'm4']);
      expect(latest.hasMore).toBe(true);

      const older = ok(
        await a.emitWithAck(ClientEvents.MessagesHistory, { roomId, limit: 3, beforeId: latest.messages[0]!.id }),
      );
      expect(older.messages.map((m) => m.body)).toEqual(['m0', 'm1']);
      expect(older.hasMore).toBe(false);

      const carol = await registerUser(t.app, 'carol');
      const c = await connect(t.url, carol.accessToken);
      const forbidden = await c.emitWithAck(ClientEvents.MessagesHistory, { roomId });
      expect(forbidden).toMatchObject({ ok: false, error: { code: WsErrorCode.Forbidden } });
    });

    it('joins existing rooms on (re)connect so new messages reach a reconnected client', async () => {
      const a = await connect(t.url, alice.accessToken);
      const { room } = ok(await send(a, bob.user.id, 'first'));
      const b = await connect(t.url, bob.accessToken); // connects after the room exists
      const [, received] = await Promise.all([send(a, bob.user.id, 'second'), nextEvent(b, ServerEvents.MessageNew)]);
      expect(received.room.id).toBe(room.id);
    });
  });

  describe('typing indicator', () => {
    it('forwards typing to the other participant only', async () => {
      const a = await connect(t.url, alice.accessToken);
      const b = await connect(t.url, bob.accessToken);
      const { room } = ok(await send(a, bob.user.id, 'hi'));
      await sleep(50);

      const typing = nextEvent(b, ServerEvents.TypingUpdate);
      const notToSelf = expectNoEvent(a, ServerEvents.TypingUpdate);
      a.emit(ClientEvents.TypingStart, { roomId: room.id });
      expect(await typing).toEqual({ roomId: room.id, userId: alice.user.id, isTyping: true });
      await notToSelf;

      const stopped = nextEvent(b, ServerEvents.TypingUpdate);
      a.emit(ClientEvents.TypingStop, { roomId: room.id });
      expect((await stopped).isTyping).toBe(false);
    });

    it('ignores typing for rooms the sender is not part of', async () => {
      const a = await connect(t.url, alice.accessToken);
      const b = await connect(t.url, bob.accessToken);
      const { room } = ok(await send(a, bob.user.id, 'private'));

      const carol = await registerUser(t.app, 'carol');
      const c = await connect(t.url, carol.accessToken);
      const nothing = expectNoEvent(b, ServerEvents.TypingUpdate);
      c.emit(ClientEvents.TypingStart, { roomId: room.id });
      await nothing;
    });
  });
});

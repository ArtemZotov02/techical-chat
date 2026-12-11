import { ConfigService } from '@nestjs/config';
import { ServerEvents, type UserDto } from '../contracts';
import type { ChatServer, ChatSocket } from '../realtime/socket.types';
import { PresenceService } from './presence.service';

const alice: UserDto = { id: 'a', username: 'alice' };

/** Minimal fake of the Socket.IO server: tracks which users have sockets in `user:` rooms. */
function fakeServer(online: Set<string>) {
  const emit = jest.fn();
  const server = {
    emit,
    fetchSockets: jest.fn(async () => [...online].map((id) => ({ data: { user: { id, username: id } } }))),
    in: jest.fn((room: string) => ({
      fetchSockets: jest.fn(async () => (online.has(room.replace('user:', '')) ? [{}] : [])),
    })),
  };
  return { server: server as unknown as ChatServer, emit };
}

describe('PresenceService', () => {
  const GRACE = 1000;
  let online: Set<string>;
  let service: PresenceService;
  let emit: jest.Mock;

  beforeEach(() => {
    jest.useFakeTimers();
    online = new Set();
    const fake = fakeServer(online);
    emit = fake.emit;
    service = new PresenceService({ get: () => GRACE } as unknown as ConfigService<never, true>);
    service.attach(fake.server);
  });

  afterEach(() => {
    service.onModuleDestroy();
    jest.useRealTimers();
  });

  it('announces offline after the grace period when the user has no sockets left', async () => {
    service.onDisconnected(alice);
    await jest.advanceTimersByTimeAsync(GRACE);
    expect(emit).toHaveBeenCalledWith(ServerEvents.PresenceOffline, { userId: 'a' });
  });

  it('does not announce offline while another tab is still connected', async () => {
    online.add('a');
    service.onDisconnected(alice);
    await jest.advanceTimersByTimeAsync(GRACE);
    expect(emit).not.toHaveBeenCalled();
  });

  it('cancels the offline check when the user reconnects within the grace period (page reload)', async () => {
    service.onDisconnected(alice);
    await jest.advanceTimersByTimeAsync(GRACE / 2);
    const socket = { data: { user: alice }, broadcast: { emit: jest.fn() }, emit: jest.fn() };
    await service.onConnected(socket as unknown as ChatSocket);
    await jest.advanceTimersByTimeAsync(GRACE);
    expect(emit).not.toHaveBeenCalledWith(ServerEvents.PresenceOffline, expect.anything());
    expect(socket.broadcast.emit).toHaveBeenCalledWith(ServerEvents.PresenceOnline, { user: alice });
  });

  it('lists each online user once, however many sockets they have', async () => {
    online.add('a').add('b');
    await expect(service.listOnlineUsers()).resolves.toHaveLength(2);
  });
});

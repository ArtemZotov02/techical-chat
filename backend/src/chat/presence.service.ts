import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ServerEvents, userChannel, type UserDto } from '../contracts';
import type { Env } from '../config/env.validation';
import type { ChatServer, ChatSocket } from '../realtime/socket.types';

/**
 * Online presence derived from Socket.IO itself: a user is online while their `user:{id}`
 * room contains at least one socket. No separate in-memory registry means:
 *  - multiple tabs are handled naturally (the room holds one socket per tab);
 *  - with the Redis adapter `fetchSockets()` sees sockets on every node, so presence stays
 *    correct when the backend is scaled out;
 *  - nothing can drift out of sync after a crash, since the connections are the source of truth.
 *
 * `presence:online` is emitted on every connection and is idempotent on the client, so there is
 * no "first connection" bookkeeping to race on. Going offline is delayed by a grace period and
 * then re-checked against the real state, so a page reload doesn't make the user flicker offline.
 */
@Injectable()
export class PresenceService implements OnModuleDestroy {
  private readonly logger = new Logger(PresenceService.name);
  private readonly graceMs: number;
  private readonly offlineTimers = new Map<string, NodeJS.Timeout>();
  private server?: ChatServer;

  constructor(config: ConfigService<Env, true>) {
    this.graceMs = config.get('PRESENCE_GRACE_MS', { infer: true });
  }

  attach(server: ChatServer): void {
    this.server = server;
  }

  /** Call after the socket joined its `user:` room. */
  async onConnected(socket: ChatSocket): Promise<void> {
    const { user } = socket.data;
    this.cancelOfflineCheck(user.id);
    // Everyone else (including the user's other tabs, who ignore themselves) learns the user is online.
    socket.broadcast.emit(ServerEvents.PresenceOnline, { user });
    // The new socket gets the full picture; the client replaces its list with it (resync on reconnect).
    socket.emit(ServerEvents.PresenceSnapshot, { users: await this.listOnlineUsers() });
  }

  onDisconnected(user: UserDto): void {
    this.cancelOfflineCheck(user.id);
    const timer = setTimeout(() => {
      this.offlineTimers.delete(user.id);
      this.announceIfOffline(user.id).catch((err: unknown) =>
        this.logger.error(`Presence check failed for ${user.id}: ${String(err)}`),
      );
    }, this.graceMs);
    this.offlineTimers.set(user.id, timer);
  }

  async listOnlineUsers(): Promise<UserDto[]> {
    const sockets = await this.requireServer().fetchSockets();
    const unique = new Map<string, UserDto>();
    for (const s of sockets) unique.set(s.data.user.id, s.data.user);
    return [...unique.values()];
  }

  async isOnline(userId: string): Promise<boolean> {
    const sockets = await this.requireServer().in(userChannel(userId)).fetchSockets();
    return sockets.length > 0;
  }

  onModuleDestroy(): void {
    for (const timer of this.offlineTimers.values()) clearTimeout(timer);
    this.offlineTimers.clear();
  }

  private async announceIfOffline(userId: string): Promise<void> {
    if (await this.isOnline(userId)) return; // reconnected (any tab, any node) during the grace period
    this.requireServer().emit(ServerEvents.PresenceOffline, { userId });
  }

  private cancelOfflineCheck(userId: string): void {
    const timer = this.offlineTimers.get(userId);
    if (timer) clearTimeout(timer);
    this.offlineTimers.delete(userId);
  }

  private requireServer(): ChatServer {
    if (!this.server) throw new Error('PresenceService used before the gateway was initialized');
    return this.server;
  }
}

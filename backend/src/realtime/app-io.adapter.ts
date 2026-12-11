import type { INestApplicationContext } from '@nestjs/common';
import { Logger } from '@nestjs/common';
import { IoAdapter } from '@nestjs/platform-socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import { createClient } from 'redis';
import type { Server, ServerOptions } from 'socket.io';

type RedisClient = ReturnType<typeof createClient>;

/**
 * Creates the Socket.IO server with our CORS settings and, when `REDIS_URL` is configured,
 * plugs in the Redis adapter.
 *
 * Why Redis: by default every Socket.IO node only knows its own sockets. With several backend
 * instances, `io.to('room:x').emit()` on node A would miss clients connected to node B.
 * The Redis adapter publishes every broadcast over Redis pub/sub so all nodes deliver it, and
 * makes `fetchSockets()` / `socketsJoin()` work across the cluster (presence relies on that).
 */
export class AppIoAdapter extends IoAdapter {
  private readonly log = new Logger(AppIoAdapter.name);
  private adapterConstructor?: ReturnType<typeof createAdapter>;
  private redisClients: RedisClient[] = [];

  constructor(
    app: INestApplicationContext,
    private readonly corsOrigins: string[],
  ) {
    super(app);
  }

  async connectToRedis(url: string): Promise<void> {
    const pubClient: RedisClient = createClient({ url });
    const subClient: RedisClient = pubClient.duplicate();
    for (const client of [pubClient, subClient]) {
      client.on('error', (err: unknown) => this.log.error(`Redis error: ${String(err)}`));
    }
    await Promise.all([pubClient.connect(), subClient.connect()]);
    this.redisClients = [pubClient, subClient];
    this.adapterConstructor = createAdapter(pubClient, subClient);
    this.log.log('Socket.IO Redis adapter enabled');
  }

  override createIOServer(port: number, options?: ServerOptions): Server {
    const server = super.createIOServer(port, {
      ...options,
      cors: { origin: this.corsOrigins, credentials: true },
    }) as Server;
    if (this.adapterConstructor) server.adapter(this.adapterConstructor);
    return server;
  }

  override async close(server: Server): Promise<void> {
    await super.close(server);
    await Promise.all(this.redisClients.map((c) => c.quit().catch(() => undefined)));
    this.redisClients = [];
  }
}

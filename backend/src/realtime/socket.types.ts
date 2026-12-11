import type {
  ClientToServerEvents,
  InterServerEvents,
  ServerToClientEvents,
  SocketData,
} from '../contracts';
import type { Server, Socket } from 'socket.io';

/**
 * Fully typed Socket.IO server/socket: `emit`, `on` and `socket.data` are all checked against the
 * shared contract, so a typo in an event name or payload is a compile error on both sides.
 *
 * These are `type` aliases imported with `import type`, so decorator metadata sees `Object`
 * and Nest pipes never try to validate the socket instance.
 */
export type ChatServer = Server<ClientToServerEvents, ServerToClientEvents, InterServerEvents, SocketData>;
export type ChatSocket = Socket<ClientToServerEvents, ServerToClientEvents, InterServerEvents, SocketData>;

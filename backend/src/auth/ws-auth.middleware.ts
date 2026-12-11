import { Logger, UnauthorizedException } from '@nestjs/common';
import { WsErrorCode, type HandshakeAuth } from '../contracts';
import type { ChatSocket } from '../realtime/socket.types';
import type { AuthService } from './auth.service';

const logger = new Logger('WsAuth');

/**
 * Socket.IO handshake middleware (`io.use`). Runs before the `connection` event, so a rejected
 * client never joins a room and never receives a single event. The client gets
 * `connect_error` with `err.message === 'UNAUTHORIZED'`.
 */
export function createWsAuthMiddleware(auth: AuthService) {
  return (socket: ChatSocket, next: (err?: Error) => void): void => {
    const { token } = (socket.handshake.auth ?? {}) as Partial<HandshakeAuth>;
    if (typeof token !== 'string' || token.length === 0) {
      next(new Error(WsErrorCode.Unauthorized));
      return;
    }
    auth
      .verifyToken(token)
      .then(({ user, exp }) => {
        socket.data.user = user;
        socket.data.tokenExp = exp;
        next();
      })
      .catch((error: unknown) => {
        if (error instanceof UnauthorizedException) {
          next(new Error(WsErrorCode.Unauthorized));
          return;
        }
        // Infrastructure failure (e.g. DB down): not the client's fault, so don't log them out. They will retry.
        logger.error('Handshake verification failed', error instanceof Error ? error.stack : String(error));
        next(new Error(WsErrorCode.Internal));
      });
  };
}

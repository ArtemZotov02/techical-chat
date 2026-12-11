import { WsErrorCode } from '../contracts';

/**
 * Expected business error in the chat domain (bad recipient, not a member...).
 * `WsAckInterceptor` turns it into `{ ok: false, error: { code, message } }` for the client.
 */
export class ChatError extends Error {
  constructor(
    readonly code: WsErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'ChatError';
  }
}

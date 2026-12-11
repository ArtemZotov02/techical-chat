import {
  ClientEvents,
  type AckResponse,
  type ClientToServerEvents,
  type HandshakeAuth,
  type HistoryPayload,
  type HistoryResult,
  type RoomDto,
  type SendMessagePayload,
  type SendMessageResult,
  type ServerToClientEvents,
  type WsErrorCode,
} from '@contracts';
import { io, type Socket } from 'socket.io-client';

/** Typed client socket: note the generic order is reversed compared to the server. */
export type ChatSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

export const ACK_TIMEOUT_MS = 10_000;

/** Rejection of a request/ack call. `code` survives Redux Toolkit's error serialization. */
export class AckError extends Error {
  constructor(
    readonly code: WsErrorCode | 'TIMEOUT' | 'NOT_CONNECTED',
    message: string,
  ) {
    super(message);
    this.name = 'AckError';
  }
}

/**
 * Owns the single Socket.IO connection and exposes the client→server API as promises.
 * It is not stored in Redux (sockets aren't serializable); thunks get it via `extraArgument`.
 */
export class SocketClient {
  private socket: ChatSocket | null = null;

  /** Creates (but does not open) a socket for this token, replacing any previous one. */
  create(token: string): ChatSocket {
    this.disconnect();
    const auth: HandshakeAuth = { token };
    this.socket = io({
      auth,
      autoConnect: false,
      // Try WebSocket first, fall back to long-polling (polling across several nodes needs sticky sessions).
      transports: ['websocket', 'polling'],
    });
    return this.socket;
  }

  disconnect(): void {
    this.socket?.removeAllListeners();
    this.socket?.io.removeAllListeners();
    this.socket?.disconnect();
    this.socket = null;
  }

  listRooms(): Promise<RoomDto[]> {
    return this.request((s) => s.emitWithAck(ClientEvents.RoomsList));
  }

  history(payload: HistoryPayload): Promise<HistoryResult> {
    return this.request((s) => s.emitWithAck(ClientEvents.MessagesHistory, payload));
  }

  /**
   * While disconnected, Socket.IO buffers the emit and sends it on reconnect. If that takes longer than
   * the timeout we report failure; a retry with the same clientMessageId is safe (server dedupes).
   */
  sendMessage(payload: SendMessagePayload): Promise<SendMessageResult> {
    return this.request((s) => s.emitWithAck(ClientEvents.MessageSend, payload));
  }

  /** Typing is fire-and-forget and only meaningful right now: `volatile` drops it instead of buffering when offline. */
  typing(roomId: string, isTyping: boolean): void {
    if (!this.socket?.connected) return;
    this.socket.volatile.emit(isTyping ? ClientEvents.TypingStart : ClientEvents.TypingStop, { roomId });
  }

  private async request<T>(send: (socket: ReturnType<ChatSocket['timeout']>) => Promise<AckResponse<T>>): Promise<T> {
    if (!this.socket) throw new AckError('NOT_CONNECTED', 'Not connected');
    let response: AckResponse<T>;
    try {
      response = await send(this.socket.timeout(ACK_TIMEOUT_MS));
    } catch {
      throw new AckError('TIMEOUT', 'The server did not respond in time');
    }
    if (!response.ok) throw new AckError(response.error.code, response.error.message);
    return response.data;
  }
}

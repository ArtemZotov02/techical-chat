import type { MessageDto, RoomDto, UserDto } from './dto';

/* ------------------------------------------------------------------ */
/* Acknowledgement envelope                                            */
/* ------------------------------------------------------------------ */

export const WsErrorCode = {
  /** Handshake rejected: missing / invalid / expired token. Sent as the `connect_error` message. */
  Unauthorized: 'UNAUTHORIZED',
  ValidationError: 'VALIDATION_ERROR',
  NotFound: 'NOT_FOUND',
  Forbidden: 'FORBIDDEN',
  Internal: 'INTERNAL',
} as const;
export type WsErrorCode = (typeof WsErrorCode)[keyof typeof WsErrorCode];

export interface WsError {
  code: WsErrorCode;
  message: string;
}

/** Every acknowledged client→server event resolves with this envelope instead of throwing. */
export type AckResponse<T> = { ok: true; data: T } | { ok: false; error: WsError };
export type AckCallback<T> = (response: AckResponse<T>) => void;

/* ------------------------------------------------------------------ */
/* Client → server payloads                                            */
/* ------------------------------------------------------------------ */

export interface SendMessagePayload {
  recipientId: string;
  body: string;
  clientMessageId: string;
}

export interface SendMessageResult {
  message: MessageDto;
  room: RoomDto;
}

export interface HistoryPayload {
  roomId: string;
  /** Return messages strictly older than this message id. Omit for the newest page. */
  beforeId?: string;
  limit?: number;
}

export interface HistoryResult {
  /** Oldest first. */
  messages: MessageDto[];
  hasMore: boolean;
}

export interface TypingPayload {
  roomId: string;
}

/* ------------------------------------------------------------------ */
/* Server → client payloads                                            */
/* ------------------------------------------------------------------ */

export interface PresenceSnapshotPayload {
  users: UserDto[];
}
export interface PresenceOnlinePayload {
  user: UserDto;
}
export interface PresenceOfflinePayload {
  userId: string;
}
export interface MessageNewPayload {
  message: MessageDto;
  /** Updated room summary, so the rooms list can upsert and re-sort without another request. */
  room: RoomDto;
}
export interface TypingUpdatePayload {
  roomId: string;
  userId: string;
  isTyping: boolean;
}

/* ------------------------------------------------------------------ */
/* Event names                                                          */
/* ------------------------------------------------------------------ */

export const ClientEvents = {
  RoomsList: 'rooms:list',
  MessagesHistory: 'messages:history',
  MessageSend: 'message:send',
  TypingStart: 'typing:start',
  TypingStop: 'typing:stop',
} as const;

export const ServerEvents = {
  PresenceSnapshot: 'presence:snapshot',
  PresenceOnline: 'presence:online',
  PresenceOffline: 'presence:offline',
  MessageNew: 'message:new',
  TypingUpdate: 'typing:update',
} as const;

/* ------------------------------------------------------------------ */
/* Typed event maps (Socket.IO generics)                               */
/* ------------------------------------------------------------------ */

export interface ClientToServerEvents {
  [ClientEvents.RoomsList]: (ack: AckCallback<RoomDto[]>) => void;
  [ClientEvents.MessagesHistory]: (payload: HistoryPayload, ack: AckCallback<HistoryResult>) => void;
  [ClientEvents.MessageSend]: (payload: SendMessagePayload, ack: AckCallback<SendMessageResult>) => void;
  [ClientEvents.TypingStart]: (payload: TypingPayload) => void;
  [ClientEvents.TypingStop]: (payload: TypingPayload) => void;
}

export interface ServerToClientEvents {
  [ServerEvents.PresenceSnapshot]: (payload: PresenceSnapshotPayload) => void;
  [ServerEvents.PresenceOnline]: (payload: PresenceOnlinePayload) => void;
  [ServerEvents.PresenceOffline]: (payload: PresenceOfflinePayload) => void;
  [ServerEvents.MessageNew]: (payload: MessageNewPayload) => void;
  [ServerEvents.TypingUpdate]: (payload: TypingUpdatePayload) => void;
}

/** Events between server nodes (Redis adapter `serverSideEmit`). None are needed yet. */
export type InterServerEvents = Record<string, never>;

/** Per-socket data attached by the auth middleware. Serializable, so `fetchSockets()` returns it from remote nodes too. */
export interface SocketData {
  user: UserDto;
  /** Token expiry, seconds since epoch. */
  tokenExp: number;
}

/** Handshake `auth` object the client must send. */
export interface HandshakeAuth {
  token: string;
}

/* ------------------------------------------------------------------ */
/* Socket.IO room naming                                               */
/* ------------------------------------------------------------------ */

export const userChannel = (userId: string): string => `user:${userId}`;
export const roomChannel = (roomId: string): string => `room:${roomId}`;

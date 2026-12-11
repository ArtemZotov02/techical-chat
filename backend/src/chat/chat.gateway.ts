import { Logger, UseInterceptors, ValidationPipe } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import {
  ClientEvents,
  roomChannel,
  ServerEvents,
  userChannel,
  type HistoryResult,
  type RoomDto,
  type SendMessageResult,
} from '../contracts';
import { AuthService } from '../auth/auth.service';
import { createWsAuthMiddleware } from '../auth/ws-auth.middleware';
import type { ChatServer, ChatSocket } from '../realtime/socket.types';
import { toRoomDto } from './chat.mappers';
import { HistoryDto, SendMessageDto, TypingDto } from './dto/chat.dto';
import { MessagesService } from './messages.service';
import { PresenceService } from './presence.service';
import { RoomsService } from './rooms.service';
import { WsAckInterceptor } from './ws-ack.interceptor';

/** setTimeout's max delay (~24.8 days); longer delays overflow and fire immediately. */
const MAX_TIMER_MS = 2 ** 31 - 1;

/** Validation for socket payloads. Errors become `VALIDATION_ERROR` acks via WsAckInterceptor. */
const wsValidation = new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true });

/**
 * Transport layer for the chat: connection lifecycle and event routing.
 * Business rules live in the services; this class only decides *who receives what*.
 *
 * Socket.IO rooms used:
 *   user:{userId}  – all sockets (tabs) of one user. Used for presence and per-user delivery.
 *   room:{roomId}  – all sockets of all participants of a dialog. Used for messages and typing.
 */
@WebSocketGateway()
@UseInterceptors(WsAckInterceptor)
export class ChatGateway implements OnGatewayInit<ChatServer>, OnGatewayConnection<ChatSocket>, OnGatewayDisconnect<ChatSocket> {
  @WebSocketServer()
  private readonly server!: ChatServer;

  private readonly logger = new Logger(ChatGateway.name);
  /** Per-socket timers that disconnect the socket when its JWT expires. */
  private readonly expiryTimers = new Map<string, NodeJS.Timeout>();

  constructor(
    private readonly auth: AuthService,
    private readonly rooms: RoomsService,
    private readonly messages: MessagesService,
    private readonly presence: PresenceService,
  ) {}

  afterInit(server: ChatServer): void {
    // Authenticate during the handshake: unauthenticated clients never reach `handleConnection`.
    server.use(createWsAuthMiddleware(this.auth));
    this.presence.attach(server);
  }

  async handleConnection(socket: ChatSocket): Promise<void> {
    const { user } = socket.data;
    try {
      this.scheduleExpiryDisconnect(socket);
      await socket.join(userChannel(user.id));
      const roomIds = await this.rooms.listRoomIdsForUser(user.id);
      // The client may have left while we were querying the DB. Don't announce a ghost.
      if (socket.disconnected) return;
      await socket.join(roomIds.map(roomChannel));
      await this.presence.onConnected(socket);
      this.logger.debug(`connected ${user.username} (${socket.id}), rooms: ${roomIds.length}`);
    } catch (error) {
      this.logger.error(`Connection setup failed for ${user.id}`, error instanceof Error ? error.stack : String(error));
      socket.disconnect(true);
    }
  }

  handleDisconnect(socket: ChatSocket): void {
    const timer = this.expiryTimers.get(socket.id);
    if (timer) clearTimeout(timer);
    this.expiryTimers.delete(socket.id);
    // socket.data.user is always set: the auth middleware rejects sockets without it before `connection`.
    this.presence.onDisconnected(socket.data.user);
    this.logger.debug(`disconnected ${socket.data.user.username} (${socket.id})`);
  }

  @SubscribeMessage(ClientEvents.RoomsList)
  async listRooms(@ConnectedSocket() socket: ChatSocket): Promise<RoomDto[]> {
    const rooms = await this.rooms.listForUser(socket.data.user.id);
    return rooms.map((room) => toRoomDto(room));
  }

  @SubscribeMessage(ClientEvents.MessagesHistory)
  history(
    @ConnectedSocket() socket: ChatSocket,
    @MessageBody(wsValidation) { roomId, beforeId, limit }: HistoryDto,
  ): Promise<HistoryResult> {
    return this.messages.history(socket.data.user.id, roomId, beforeId, limit);
  }

  @SubscribeMessage(ClientEvents.MessageSend)
  async sendMessage(
    @ConnectedSocket() socket: ChatSocket,
    @MessageBody(wsValidation) dto: SendMessageDto,
  ): Promise<SendMessageResult> {
    const { message, room, roomCreated, duplicate } = await this.messages.send(socket.data.user.id, dto);

    // A retry of an already-stored message was broadcast the first time; only re-ack it.
    if (!duplicate) {
      const channel = roomChannel(room.id);
      if (roomCreated) {
        const participantChannels = room.participants.map((p) => userChannel(p.id));
        // Subscribe every open tab of both users to the new dialog (works across nodes with the Redis adapter)...
        this.server.in(participantChannels).socketsJoin(channel);
        // ...and also target the user rooms directly. Socket.IO de-duplicates sockets across rooms, and with
        // several nodes this makes delivery independent of when a remote node applies the join.
        this.server.to([channel, ...participantChannels]).emit(ServerEvents.MessageNew, { message, room });
      } else {
        this.server.to(channel).emit(ServerEvents.MessageNew, { message, room });
      }
    }
    // The ack is the delivery confirmation for the sender: the message is persisted.
    return { message, room };
  }

  @SubscribeMessage(ClientEvents.TypingStart)
  typingStart(@ConnectedSocket() socket: ChatSocket, @MessageBody(wsValidation) { roomId }: TypingDto): void {
    this.forwardTyping(socket, roomId, true);
  }

  @SubscribeMessage(ClientEvents.TypingStop)
  typingStop(@ConnectedSocket() socket: ChatSocket, @MessageBody(wsValidation) { roomId }: TypingDto): void {
    this.forwardTyping(socket, roomId, false);
  }

  /**
   * Typing is hot (fires while typing), so the membership check uses the socket's own room set
   * (in memory, O(1)) instead of the database: a socket is in `room:{id}` exactly when its user is a participant.
   */
  private forwardTyping(socket: ChatSocket, roomId: string, isTyping: boolean): void {
    const channel = roomChannel(roomId);
    if (!socket.rooms.has(channel)) return;
    // `socket.to()` excludes only this socket. The sender's other tabs filter out their own user id.
    socket.to(channel).emit(ServerEvents.TypingUpdate, { roomId, userId: socket.data.user.id, isTyping });
  }

  private scheduleExpiryDisconnect(socket: ChatSocket): void {
    const msLeft = socket.data.tokenExp * 1000 - Date.now();
    const timer = setTimeout(() => {
      this.logger.debug(`token expired, disconnecting ${socket.id}`);
      socket.disconnect(true);
    }, Math.min(Math.max(msLeft, 0), MAX_TIMER_MS));
    this.expiryTimers.set(socket.id, timer);
  }
}

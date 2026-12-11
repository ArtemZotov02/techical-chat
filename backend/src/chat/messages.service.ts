import { Injectable } from '@nestjs/common';
import type { Message } from '@prisma/client';
import { HISTORY_PAGE_SIZE, WsErrorCode, type HistoryResult, type MessageDto, type RoomDto } from '../contracts';
import { isUniqueViolation } from '../prisma/prisma-errors';
import { PrismaService } from '../prisma/prisma.service';
import { UsersService } from '../users/users.service';
import { ChatError } from './chat-error';
import { toMessageDto, toRoomDto } from './chat.mappers';
import { RoomsService } from './rooms.service';

export interface SendInput {
  recipientId: string;
  body: string;
  clientMessageId: string;
}

export interface SendOutcome {
  message: MessageDto;
  room: RoomDto;
  /** The dialog did not exist before this message. The gateway must add participants' sockets to it. */
  roomCreated: boolean;
  /** Same `clientMessageId` was already stored (a retry). Nothing new was written, so nothing should be broadcast. */
  duplicate: boolean;
}

@Injectable()
export class MessagesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly rooms: RoomsService,
    private readonly users: UsersService,
  ) {}

  async send(senderId: string, { recipientId, body, clientMessageId }: SendInput): Promise<SendOutcome> {
    if (recipientId === senderId) {
      throw new ChatError(WsErrorCode.ValidationError, 'You cannot send a message to yourself');
    }

    // Idempotency fast path: a retry of a message we already stored.
    const previous = await this.findByClientId(senderId, clientMessageId);
    if (previous) return this.duplicateOutcome(previous);

    const recipient = await this.users.findById(recipientId);
    if (!recipient) throw new ChatError(WsErrorCode.NotFound, 'Recipient not found');

    const { room, created } = await this.rooms.findOrCreateDirect(senderId, recipientId);

    let message: Message;
    try {
      // Insert + bump room activity atomically, so the rooms list order always matches the last message.
      message = await this.prisma.$transaction(async (tx) => {
        const inserted = await tx.message.create({ data: { roomId: room.id, senderId, body, clientMessageId } });
        await tx.room.update({ where: { id: room.id }, data: { lastMessageAt: inserted.createdAt } });
        return inserted;
      });
    } catch (error) {
      // Two concurrent sends of the same message (e.g. retry racing the original): the unique index decides.
      if (!isUniqueViolation(error)) throw error;
      const winner = await this.findByClientId(senderId, clientMessageId);
      if (!winner) throw error;
      return this.duplicateOutcome(winner);
    }

    return {
      message: toMessageDto(message),
      room: toRoomDto(room, message),
      roomCreated: created,
      duplicate: false,
    };
  }

  /**
   * A page of history, newest page first, returned oldest→newest for display.
   * Keyset pagination on (createdAt, id) via Prisma's cursor: stable while new messages arrive,
   * unlike OFFSET which would shift and duplicate rows.
   */
  async history(userId: string, roomId: string, beforeId?: string, limit = HISTORY_PAGE_SIZE): Promise<HistoryResult> {
    if (!(await this.rooms.isMember(roomId, userId))) {
      throw new ChatError(WsErrorCode.Forbidden, 'You are not a participant of this room');
    }
    const rows = await this.prisma.message.findMany({
      where: { roomId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1, // one extra row tells us whether an older page exists
      ...(beforeId ? { cursor: { id: beforeId }, skip: 1 } : {}),
    });
    const hasMore = rows.length > limit;
    return { messages: rows.slice(0, limit).reverse().map(toMessageDto), hasMore };
  }

  private findByClientId(senderId: string, clientMessageId: string): Promise<Message | null> {
    return this.prisma.message.findUnique({ where: { senderId_clientMessageId: { senderId, clientMessageId } } });
  }

  private async duplicateOutcome(message: Message): Promise<SendOutcome> {
    const room = await this.rooms.findById(message.roomId);
    return { message: toMessageDto(message), room: toRoomDto(room), roomCreated: false, duplicate: true };
  }
}

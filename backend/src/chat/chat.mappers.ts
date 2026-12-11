import type { Message, Room, RoomMember, User } from '@prisma/client';
import type { MessageDto, RoomDto } from '../contracts';
import { toUserDto } from '../users/users.service';

/** Prisma `include` used wherever we need a full room summary. */
export const roomSummaryInclude = {
  members: { include: { user: { select: { id: true, username: true } } } },
  messages: { orderBy: [{ createdAt: 'desc' as const }, { id: 'desc' as const }], take: 1 },
};

export type RoomWithSummary = Room & {
  members: (RoomMember & { user: Pick<User, 'id' | 'username'> })[];
  messages: Message[];
};

export const toMessageDto = (m: Message): MessageDto => ({
  id: m.id,
  roomId: m.roomId,
  senderId: m.senderId,
  body: m.body,
  clientMessageId: m.clientMessageId,
  createdAt: m.createdAt.toISOString(),
});

/** @param lastMessage overrides the loaded last message (e.g. the one just inserted). */
export function toRoomDto(room: RoomWithSummary, lastMessage: Message | null = room.messages[0] ?? null): RoomDto {
  return {
    id: room.id,
    type: room.type,
    participants: room.members.map((m) => toUserDto(m.user)),
    lastMessage: lastMessage ? toMessageDto(lastMessage) : null,
    lastActivityAt: (lastMessage?.createdAt ?? room.lastMessageAt).toISOString(),
  };
}

import { Injectable } from '@nestjs/common';
import { isUniqueViolation } from '../prisma/prisma-errors';
import { PrismaService } from '../prisma/prisma.service';
import { roomSummaryInclude, type RoomWithSummary } from './chat.mappers';

/** Deterministic key for a pair of users: same value whoever starts the dialog. */
export const directKeyFor = (a: string, b: string): string => [a, b].sort().join(':');

@Injectable()
export class RoomsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Returns the direct room for the pair, creating it if needed.
   *
   * Race-safe without locks: the unique index on `directKey` lets only one concurrent
   * create succeed. The loser gets P2002 and reads the winner's room.
   */
  async findOrCreateDirect(userA: string, userB: string): Promise<{ room: RoomWithSummary; created: boolean }> {
    const directKey = directKeyFor(userA, userB);
    const existing = await this.prisma.room.findUnique({ where: { directKey }, include: roomSummaryInclude });
    if (existing) return { room: existing, created: false };

    try {
      const room = await this.prisma.room.create({
        data: {
          type: 'DIRECT',
          directKey,
          members: { create: [{ userId: userA }, { userId: userB }] },
        },
        include: roomSummaryInclude,
      });
      return { room, created: true };
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      const room = await this.prisma.room.findUniqueOrThrow({ where: { directKey }, include: roomSummaryInclude });
      return { room, created: false };
    }
  }

  /** All rooms of a user, most recent activity first, each with participants and last message. */
  listForUser(userId: string): Promise<RoomWithSummary[]> {
    return this.prisma.room.findMany({
      where: { members: { some: { userId } } },
      include: roomSummaryInclude,
      orderBy: [{ lastMessageAt: 'desc' }, { id: 'desc' }],
    });
  }

  async listRoomIdsForUser(userId: string): Promise<string[]> {
    const rows = await this.prisma.roomMember.findMany({ where: { userId }, select: { roomId: true } });
    return rows.map((r) => r.roomId);
  }

  async isMember(roomId: string, userId: string): Promise<boolean> {
    const row = await this.prisma.roomMember.findUnique({
      where: { roomId_userId: { roomId, userId } },
      select: { roomId: true },
    });
    return row !== null;
  }

  findById(roomId: string): Promise<RoomWithSummary> {
    return this.prisma.room.findUniqueOrThrow({ where: { id: roomId }, include: roomSummaryInclude });
  }
}

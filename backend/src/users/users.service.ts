import { Injectable } from '@nestjs/common';
import type { User } from '@prisma/client';
import type { UserDto } from '../contracts';
import { PrismaService } from '../prisma/prisma.service';

/** Case-insensitive lookup key for usernames. */
export const toUsernameKey = (username: string): string => username.toLowerCase();

export const toUserDto = (user: Pick<User, 'id' | 'username'>): UserDto => ({
  id: user.id,
  username: user.username,
});

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  /** Throws Prisma P2002 if the username (case-insensitive) is taken. The caller maps it. */
  create(username: string, passwordHash: string): Promise<User> {
    return this.prisma.user.create({
      data: { username, usernameKey: toUsernameKey(username), passwordHash },
    });
  }

  findByUsername(username: string): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { usernameKey: toUsernameKey(username) } });
  }

  findById(id: string): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { id } });
  }
}

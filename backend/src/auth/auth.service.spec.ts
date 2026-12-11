import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Prisma, type User } from '@prisma/client';
import bcrypt from 'bcryptjs';
import type { UsersService } from '../users/users.service';
import { AuthService } from './auth.service';

const jwt = new JwtService({ secret: 'unit-test-secret-unit-test', signOptions: { expiresIn: '1h' } });

function makeUser(password: string): User {
  return {
    id: '11111111-1111-1111-1111-111111111111',
    username: 'Alice',
    usernameKey: 'alice',
    passwordHash: bcrypt.hashSync(password, 4),
    createdAt: new Date(),
  };
}

describe('AuthService', () => {
  it('registers, never returns the hash, and issues a verifiable token', async () => {
    const user = makeUser('password1');
    const users = { create: jest.fn(async () => user), findById: jest.fn(async () => user) };
    const service = new AuthService(users as unknown as UsersService, jwt);

    const result = await service.register({ username: 'Alice', password: 'password1' });

    expect(result.user).toEqual({ id: user.id, username: 'Alice' });
    expect(JSON.stringify(result)).not.toContain(user.passwordHash);
    const storedHash = (users.create.mock.calls[0] as unknown as [string, string])[1];
    expect(storedHash).not.toBe('password1');
    await expect(service.verifyToken(result.accessToken)).resolves.toMatchObject({ user: { id: user.id } });
  });

  it('maps a unique violation to 409 Conflict', async () => {
    const p2002 = new Prisma.PrismaClientKnownRequestError('dup', { code: 'P2002', clientVersion: 'test' });
    const users = { create: jest.fn(async () => Promise.reject(p2002)) };
    const service = new AuthService(users as unknown as UsersService, jwt);
    await expect(service.register({ username: 'alice', password: 'password1' })).rejects.toBeInstanceOf(ConflictException);
  });

  it('gives the same error for an unknown user and a wrong password', async () => {
    const user = makeUser('right-password');
    const users = {
      findByUsername: jest.fn(async (name: string) => (name === 'alice' ? user : null)),
    };
    const service = new AuthService(users as unknown as UsersService, jwt);

    const wrongPassword = service.login({ username: 'alice', password: 'wrong-password' }).catch((e: Error) => e);
    const unknownUser = service.login({ username: 'bob', password: 'whatever1' }).catch((e: Error) => e);
    const [a, b] = await Promise.all([wrongPassword, unknownUser]);

    expect(a).toBeInstanceOf(UnauthorizedException);
    expect(b).toBeInstanceOf(UnauthorizedException);
    expect((a as Error).message).toBe((b as Error).message);
  });

  it('rejects tokens of users that no longer exist', async () => {
    const users = { findById: jest.fn(async () => null) };
    const service = new AuthService(users as unknown as UsersService, jwt);
    const token = await jwt.signAsync({ sub: 'gone', username: 'ghost' });
    await expect(service.verifyToken(token)).rejects.toBeInstanceOf(UnauthorizedException);
  });
});

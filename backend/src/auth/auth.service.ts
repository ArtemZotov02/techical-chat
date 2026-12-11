import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { AuthResponseDto, UserDto } from '../contracts';
import bcrypt from 'bcryptjs';
import { isUniqueViolation } from '../prisma/prisma-errors';
import { toUserDto, UsersService } from '../users/users.service';
import type { LoginDto, RegisterDto } from './dto/credentials.dto';
import type { JwtPayload } from './jwt-payload';

const BCRYPT_ROUNDS = 10;
/**
 * Compared against when the username does not exist, so "unknown user" takes as long as
 * "wrong password" and response timing doesn't reveal which usernames are registered.
 */
const DUMMY_HASH = bcrypt.hashSync('timing-equalizer', BCRYPT_ROUNDS);

export interface VerifiedToken {
  user: UserDto;
  /** Expiry, seconds since epoch. */
  exp: number;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly users: UsersService,
    private readonly jwt: JwtService,
  ) {}

  async register({ username, password }: RegisterDto): Promise<AuthResponseDto> {
    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    try {
      const user = await this.users.create(username, passwordHash);
      return this.issueToken(toUserDto(user));
    } catch (error) {
      // Rely on the unique index rather than "check then insert": no race between two registrations.
      if (isUniqueViolation(error)) throw new ConflictException('Username is already taken');
      throw error;
    }
  }

  async login({ username, password }: LoginDto): Promise<AuthResponseDto> {
    const user = await this.users.findByUsername(username);
    const passwordMatches = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !passwordMatches) {
      // Same message for both cases: don't confirm which usernames exist.
      throw new UnauthorizedException('Invalid username or password');
    }
    return this.issueToken(toUserDto(user));
  }

  /**
   * Single verification path for HTTP (guard) and Socket.IO (handshake middleware).
   * Also checks that the user still exists, so tokens of deleted users stop working.
   */
  async verifyToken(token: string): Promise<VerifiedToken> {
    let payload: JwtPayload;
    try {
      payload = await this.jwt.verifyAsync<JwtPayload>(token);
    } catch {
      throw new UnauthorizedException('Invalid or expired token');
    }
    const user = await this.users.findById(payload.sub);
    if (!user || payload.exp === undefined) throw new UnauthorizedException('Invalid or expired token');
    return { user: toUserDto(user), exp: payload.exp };
  }

  private async issueToken(user: UserDto): Promise<AuthResponseDto> {
    const payload: JwtPayload = { sub: user.id, username: user.username };
    return { accessToken: await this.jwt.signAsync(payload), user };
  }
}

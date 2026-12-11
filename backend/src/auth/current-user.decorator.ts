import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { UserDto } from '../contracts';
import type { AuthenticatedRequest } from './jwt-auth.guard';

/** Injects the user set by `JwtAuthGuard`. */
export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): UserDto => ctx.switchToHttp().getRequest<AuthenticatedRequest>().user,
);

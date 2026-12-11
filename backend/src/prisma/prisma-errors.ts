import { Prisma } from '@prisma/client';

/** Postgres unique constraint violation surfaced by Prisma. */
export function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

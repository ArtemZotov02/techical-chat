import { plainToInstance } from 'class-transformer';
import { IsIn, IsInt, IsNotEmpty, IsOptional, IsString, Max, Min, MinLength, validateSync } from 'class-validator';

/**
 * Typed, validated environment. The app refuses to start with a clear message
 * instead of failing later with `undefined` somewhere deep inside.
 */
/**
 * Explicit type annotations matter: `enableImplicitConversion` uses the emitted design:type metadata
 * to turn env strings into numbers, and an inferred type (`PORT = 3000`) emits no usable metadata.
 */
export class EnvironmentVariables {
  @IsIn(['development', 'production', 'test'])
  NODE_ENV: 'development' | 'production' | 'test' = 'development';

  @IsInt()
  @Min(1)
  @Max(65535)
  PORT: number = 3000;

  @IsString()
  @IsNotEmpty()
  DATABASE_URL!: string;

  /** HS256 secret. 32+ chars recommended; 16 is the hard floor. */
  @IsString()
  @MinLength(16)
  JWT_SECRET!: string;

  /** A duration in `ms` format with a unit: `12h`, `30m`, `7d` (a bare number string would mean milliseconds). */
  @IsString()
  @IsNotEmpty()
  JWT_EXPIRES_IN: string = '12h';

  /** Comma-separated allowed origins for CORS (HTTP + Socket.IO). */
  @IsString()
  CORS_ORIGINS: string = 'http://localhost:5173';

  @IsInt()
  @Min(0)
  PRESENCE_GRACE_MS: number = 2000;

  /** Max auth requests (login + register) per IP per minute. */
  @IsInt()
  @Min(1)
  AUTH_RATE_LIMIT: number = 10;

  /** When set, Socket.IO uses the Redis adapter so several backend instances share rooms and broadcasts. */
  @IsOptional()
  @IsString()
  REDIS_URL?: string;
}

export function validateEnv(raw: Record<string, unknown>): EnvironmentVariables {
  const env = plainToInstance(EnvironmentVariables, raw, {
    enableImplicitConversion: true,
    exposeDefaultValues: true,
  });
  const errors = validateSync(env, { skipMissingProperties: false });
  if (errors.length > 0) {
    const details = errors.map((e) => `  - ${e.property}: ${Object.values(e.constraints ?? {}).join(', ')}`).join('\n');
    throw new Error(`Invalid environment configuration:\n${details}`);
  }
  return env;
}

/** Use as `ConfigService<Env, true>` so `config.get('PORT', { infer: true })` is typed and non-undefined. */
export type Env = EnvironmentVariables;

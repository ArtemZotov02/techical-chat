import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import type { Env } from './config/env.validation';
import { AppIoAdapter } from './realtime/app-io.adapter';

/**
 * Everything that configures the app instance, shared by `main.ts` and the e2e tests,
 * so the tests run against exactly the production setup.
 */
export async function configureApp(app: NestExpressApplication): Promise<void> {
  const config = app.get<ConfigService<Env, true>>(ConfigService);
  const corsOrigins = config
    .get('CORS_ORIGINS', { infer: true })
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  // Behind nginx / docker networking: take the client IP from X-Forwarded-For only for private-network proxies,
  // so the auth rate limit counts real clients instead of the proxy.
  app.set('trust proxy', 'loopback, linklocal, uniquelocal');
  app.use(helmet());
  app.setGlobalPrefix('api');
  app.enableCors({ origin: corsOrigins, credentials: true });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
  app.enableShutdownHooks();

  const ioAdapter = new AppIoAdapter(app, corsOrigins);
  const redisUrl = config.get('REDIS_URL', { infer: true });
  if (redisUrl) await ioAdapter.connectToRedis(redisUrl);
  app.useWebSocketAdapter(ioAdapter);
}

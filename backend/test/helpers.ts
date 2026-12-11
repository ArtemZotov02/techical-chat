import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { randomUUID } from 'node:crypto';
import { io, type Socket } from 'socket.io-client';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import type { AuthResponseDto, ClientToServerEvents, ServerToClientEvents } from '../src/contracts';

export type ClientSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

export interface TestApp {
  app: NestExpressApplication;
  url: string;
}

/** Boots the real app (same `configureApp` as main.ts) on a random port. */
export async function startApp(): Promise<TestApp> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>({ logger: ['error', 'warn'] });
  await configureApp(app);
  await app.listen(0);
  const address = app.getHttpServer().address() as { port: number };
  return { app, url: `http://127.0.0.1:${address.port}` };
}

/** Unique per run, so tests can share the dev database without cleanup. */
export const uniqueName = (prefix: string): string => `${prefix}_${randomUUID().slice(0, 8)}`;

export async function registerUser(app: INestApplication, prefix = 'user'): Promise<AuthResponseDto> {
  const res = await request(app.getHttpServer())
    .post('/api/auth/register')
    .send({ username: uniqueName(prefix), password: 'password123' })
    .expect(201);
  return res.body as AuthResponseDto;
}

const openSockets: ClientSocket[] = [];

/** Connects and waits for `connect`; rejects with the `connect_error` message otherwise. */
export function connect(url: string, token?: string): Promise<ClientSocket> {
  const socket: ClientSocket = io(url, {
    auth: token ? { token } : {},
    transports: ['websocket'],
    reconnection: false,
    forceNew: true,
  });
  openSockets.push(socket);
  return new Promise((resolve, reject) => {
    socket.once('connect', () => resolve(socket));
    socket.once('connect_error', (err) => reject(err));
  });
}

export function closeAllSockets(): void {
  for (const s of openSockets.splice(0)) s.disconnect();
}

/** Resolves with the first payload of `event`, or rejects after `ms`. */
export function nextEvent<E extends keyof ServerToClientEvents>(
  socket: ClientSocket,
  event: E,
  ms = 3000,
  predicate: (payload: Parameters<ServerToClientEvents[E]>[0]) => boolean = () => true,
): Promise<Parameters<ServerToClientEvents[E]>[0]> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, handler as never);
      reject(new Error(`Timed out waiting for "${event}"`));
    }, ms);
    const handler = (payload: Parameters<ServerToClientEvents[E]>[0]) => {
      if (!predicate(payload)) return;
      clearTimeout(timer);
      socket.off(event, handler as never);
      resolve(payload);
    };
    socket.on(event, handler as never);
  });
}

/** Asserts that `event` does NOT arrive within `ms`. */
export async function expectNoEvent<E extends keyof ServerToClientEvents>(
  socket: ClientSocket,
  event: E,
  ms = 400,
): Promise<void> {
  await expect(nextEvent(socket, event, ms)).rejects.toThrow('Timed out');
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

# Backend: NestJS + Socket.IO + Prisma

REST auth API and the Socket.IO gateway for the chat. See the [root README](../README.md) for the overall
architecture, event table and decisions.

## Run

```bash
npm install
npm run setup     # .env from .env.example, Postgres via ../docker-compose.yml (host port 55432), migrations
npm run dev       # http://localhost:3000 (REST under /api, Socket.IO at /socket.io)
```

| Script | What it does |
|---|---|
| `npm run dev` | watch mode (`nest start --watch`) |
| `npm run build` / `npm start` | compile to `dist/` / run it |
| `npm test` | unit tests (`src/**/*.spec.ts`) |
| `npm run test:e2e` | e2e tests (`test/*.e2e-spec.ts`), real app + Postgres + socket.io-client |
| `npm run prisma:migrate` | create/apply a migration in development |
| `npm run typecheck` | `tsc --noEmit` |

## Configuration

All variables are validated at startup (`src/config/env.validation.ts`); see `.env.example`.

| Variable | Default | Purpose |
|---|---|---|
| `DATABASE_URL` | – | Postgres connection string |
| `JWT_SECRET` | – | HS256 secret, ≥ 16 chars |
| `JWT_EXPIRES_IN` | `12h` | token lifetime (`ms` format) |
| `CORS_ORIGINS` | `http://localhost:5173` | comma-separated allow-list (HTTP + Socket.IO) |
| `PRESENCE_GRACE_MS` | `2000` | delay before announcing a user offline |
| `AUTH_RATE_LIMIT` | `10` | login/register requests per IP per minute |
| `REDIS_URL` | empty | enables the Socket.IO Redis adapter (multi-instance) |

## Structure

```
src/
├── main.ts / app.setup.ts     bootstrap; app.setup is shared with e2e tests (helmet, CORS, pipes, WS adapter)
├── app.module.ts
├── contracts/                 client/server contract: DTO types, socket event maps & names, limits (no framework code)
├── config/                    typed + validated environment
├── prisma/                    PrismaService, unique-violation helper
├── users/                     UsersService (case-insensitive username lookup)
├── auth/
│   ├── auth.controller.ts     POST /auth/register, POST /auth/login, GET /auth/me
│   ├── auth.service.ts        bcrypt, JWT issue/verify (single path for HTTP and WS)
│   ├── jwt-auth.guard.ts      Bearer guard for HTTP
│   └── ws-auth.middleware.ts  Socket.IO handshake auth (io.use)
├── realtime/
│   ├── app-io.adapter.ts      creates the io server: CORS + optional Redis adapter
│   └── socket.types.ts        ChatServer / ChatSocket typed with the contract
├── chat/
│   ├── chat.gateway.ts        connection lifecycle + event handlers (routing only)
│   ├── rooms.service.ts       find-or-create direct room (race-safe), listing, membership
│   ├── messages.service.ts    idempotent send, keyset-paginated history
│   ├── presence.service.ts    presence from Socket.IO rooms, grace period
│   ├── ws-ack.interceptor.ts  results/errors → { ok, data | error } ack envelope
│   └── dto/                   class-validator DTOs implementing the contract payloads
└── health/                    GET /api/health (DB ping) for the Docker healthcheck
prisma/schema.prisma           User, Room, RoomMember, Message
```

## Data model

- `User(id, username, usernameKey UNIQUE, passwordHash)`: `usernameKey` = lower-cased username.
- `Room(id, type, directKey UNIQUE, lastMessageAt)`: `directKey` = sorted user ids, so there is one dialog per pair.
- `RoomMember(roomId, userId)` PK, index on `userId`.
- `Message(id, roomId, senderId, body, clientMessageId, createdAt)`, `UNIQUE(senderId, clientMessageId)` for idempotency,
  index `(roomId, createdAt desc, id desc)` for history pages.

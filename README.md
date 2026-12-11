# Real-Time Chat

One-to-one chat built with **NestJS + Socket.IO** on the backend and **React + Redux Toolkit** on the frontend,
backed by **PostgreSQL**. It covers registration/login, a live online-users list, dialogs created on the first
message, a rooms list that re-orders in real time, typing indicators, message history, delivery acknowledgements
with retry, and correct behavior with several tabs and reconnects.

```
.
├── backend/              NestJS API + Socket.IO gateway + Prisma (PostgreSQL)    → backend/README.md
│   └── src/contracts/    Typed client/server contract (DTOs, socket events), also compiled by the frontend
├── frontend/             React 19 + Redux Toolkit + Tailwind, served by nginx in Docker  → frontend/README.md
├── openspec/             Spec-driven development artifacts (specs, designs, task lists)
└── docker-compose.yml    Postgres + backend + frontend (and an optional 2-node + Redis "scale" profile)
```

---

## Quick start

**Requirements:** Docker (with Compose v2).

```bash
docker compose up --build
```

Open **http://localhost:8080** in two different browsers (or one normal + one private window), register two
users and start chatting. The first build takes a couple of minutes.

### Demo script (all five required features)

1. **Online list:** sign in as `alice` in window A and `bob` in window B. Each sees the other under *Online*.
   Close window B: after ~2 s bob disappears from A's list. Reload B: bob does **not** flicker offline (grace period).
2. **Open a dialog:** in A click `bob` in the online list. An empty dialog opens. Nothing is created on the server yet.
3. **Dialog on first message:** send "hi". The dialog appears in *Chats* for **both** A and B (and in every other tab of bob).
4. **Dynamic rooms list:** register `carol` in a third window and message alice. In A, carol's dialog jumps to the top
   with a preview and an unread badge. Then a message from bob puts bob back on top.
5. **Typing indicator:** with the dialog open on both sides, type in A: B shows "alice is typing…" above the input
   and in the rooms-list preview. It disappears after 3 s of inactivity, on send, or on clearing the input.

Extra things worth trying: stop the backend (`docker compose stop backend`) to see "Reconnecting…", send a message
(it stays *sending…*, then *Failed. Retry*), start the backend again: the app resyncs and Retry delivers the message exactly once.

### Local development (without Docker for the apps)

**Requirements:** Node.js **20.19+** (22 or 24 LTS recommended), npm 10+, Docker for Postgres.

```bash
# terminal 1: API on :3000 (starts Postgres in Docker on host port 55432, applies migrations)
cd backend
npm install
npm run setup      # creates .env from .env.example, starts Postgres, runs migrations
npm run dev

# terminal 2: UI on :5173 (Vite proxies /api and /socket.io to :3000)
cd frontend
npm install
npm run dev
```

Open http://localhost:5173.

### Tests

```bash
cd backend && npm test          # unit: presence grace logic, ack interceptor, auth service
cd backend && npm run test:e2e  # e2e: real app + Postgres + socket.io-client (needs `npm run setup` first)
cd frontend && npm test         # reducers: ordering, optimistic send/ack/timeout, dedupe, presence, typing
```

The e2e suite covers every scenario in the specs: handshake rejection, token expiry disconnect, presence with
two tabs and quick reconnects, first-message dialog creation for all tabs, idempotent retries, concurrent first
messages, validation errors, history paging, forbidden access, and typing forwarding.

---

## Architecture

```
 Browser (React + Redux Toolkit)                       Backend (NestJS)                         PostgreSQL
 ┌──────────────────────────────┐   HTTP /api/auth/*  ┌──────────────────────────────┐        ┌─────────────┐
 │ AuthPage ── authSlice ───────┼────────────────────►│ AuthController → AuthService │──────► │ User        │
 │                              │   JWT               │        (bcrypt, JWT)         │        │ Room        │
 │ SocketClient (typed) ────────┼═══ Socket.IO ══════►│ io.use(auth middleware)      │        │ RoomMember  │
 │   bindRealtime → dispatch    │   handshake: token  │ ChatGateway (transport only) │        │ Message     │
 │ slices: presence, rooms,     │◄══ events + acks ═══│  ├ RoomsService              │──────► │             │
 │   messages, ui, connection   │                     │  ├ MessagesService           │        └─────────────┘
 └──────────────────────────────┘                     │  └ PresenceService           │
                                                      │ AppIoAdapter (+Redis adapter)│◄──► Redis (optional)
                                                      └──────────────────────────────┘
```

- **Backend modules:** `auth` (REST + socket handshake auth), `users`, `prisma`, `chat` (gateway + services),
  `realtime` (Socket.IO adapter and typed server/socket aliases), `config` (validated env).
  The gateway only decides *who receives what*; the business rules live in services.
- **One contract, two compilers:** `backend/src/contracts` holds DTOs, event names, payload types, the ack envelope
  and validation limits. The server types `Server<ClientToServerEvents, ServerToClientEvents, …>` and the client
  `Socket<ServerToClientEvents, ClientToServerEvents>` both compile against it, so renaming an event or changing a
  payload breaks the build on both sides. Server DTO classes `implements` the payload interfaces for runtime validation.

### Socket.IO design

**Rooms**

| Socket.IO room | Members | Used for |
|---|---|---|
| `user:{userId}` | every socket (tab) of a user | presence checks, per-user delivery when a dialog is created |
| `room:{roomId}` | every socket of every participant | `message:new`, `typing:update` |

On connect a socket joins `user:{id}` and `room:{id}` for every dialog in the DB. When a dialog is created by
the first message, `io.in(['user:a','user:b']).socketsJoin('room:x')` subscribes all open tabs of both users.

**Events** (all names and payloads in `backend/src/contracts/socket.ts`)

| Direction | Event | Payload → ack | Notes |
|---|---|---|---|
| C → S | `rooms:list` | – → `RoomDto[]` | sorted by last activity, with last message |
| C → S | `messages:history` | `{roomId, beforeId?, limit?}` → `{messages, hasMore}` | keyset pagination, participants only |
| C → S | `message:send` | `{recipientId, body, clientMessageId}` → `{message, room}` | creates the dialog if needed; idempotent per `clientMessageId` |
| C → S | `typing:start` / `typing:stop` | `{roomId}` | no ack, `volatile` on the client |
| S → C | `presence:snapshot` | `{users}` | sent to a socket right after it connects |
| S → C | `presence:online` / `presence:offline` | `{user}` / `{userId}` | broadcast |
| S → C | `message:new` | `{message, room}` | to `room:{id}`; carries the updated room summary |
| S → C | `typing:update` | `{roomId, userId, isTyping}` | to the room except the sending socket |

Every acknowledged event resolves to a typed envelope `{ ok: true, data } | { ok: false, error: { code, message } }`
(`WsAckInterceptor`). The client uses `emitWithAck` with a 10 s timeout and never has to parse exceptions.

**Connection lifecycle, multi-tab and reconnects**

- **Auth at the handshake:** `io.use()` middleware verifies the JWT and loads the user *before* `connection`.
  A refused client never joins a room or receives an event, and gets `connect_error: UNAUTHORIZED`. The client then logs out.
- **Token expiry:** the server schedules `socket.disconnect()` at the token's `exp`. The client tries to reconnect once and gets
  `UNAUTHORIZED`, which logs it out.
- **Presence** is derived from Socket.IO itself: online ⇔ `user:{id}` has ≥1 socket (`fetchSockets()`), so N tabs need no
  counters. `online` is emitted on every connect (idempotent upsert on clients). `offline` is emitted only after a
  **2 s grace period** and a re-check, so reloads and network blips don't flicker. Both checks work across nodes with the Redis adapter.
- **Reconnect resync:** Socket.IO reconnects automatically. On every `connect` the client replaces the presence list
  (snapshot), re-fetches the rooms list and the latest page of the open dialog, and merges without duplicates.
- **Delivery & retries:** messages are sent optimistically (*sending…*). The ack swaps in the server copy (id + timestamp).
  If there is no ack in 10 s, the message is marked *failed* with *Retry*. The retry reuses the same `clientMessageId`, and the unique
  index `(senderId, clientMessageId)` guarantees it is stored and broadcast once.
- **Races handled by the database:** "one dialog per pair" is a unique `directKey` (`sorted ids`). Two simultaneous first
  messages both land in one room (the loser catches the unique violation and reads the winner's row).

### Frontend state management

Redux Toolkit, normalized with entity adapters:

| Slice | Shape | Notes |
|---|---|---|
| `auth` | `{token, user, status, error}` | thunks `login`, `register`, `restoreSession`, `logout` |
| `connection` | `{status}` | idle / connecting / connected / reconnecting |
| `presence` | entity adapter of `UserDto` | snapshot = `setAll`, online = `upsertOne`, offline = `removeOne` |
| `rooms` | entity adapter **with `sortComparer` by last activity** + `unread` map | re-sorting happens in the reducer; older summaries never overwrite newer ones |
| `messages` | entity adapter keyed by `senderId:clientMessageId` + `byConversation` lists + paging state | the key is stable from optimistic insert → ack → broadcast, so duplicates are impossible |
| `ui` | active conversation (`room` or `draft` with a peer) + typing map | a draft resolves to the real room as soon as it exists |

- The socket is **not** in Redux. `SocketClient` owns it and is injected into thunks as `extraArgument`.
  `bindRealtime()` is the only place where socket events become actions.
- **Re-renders stay local:** list rows (`RoomListItem`, `OnlineUser`, `MessageItem`) are `memo`ized and select
  their own entity by id. Lists subscribe only to id arrays (stable references from the adapters). The conversation pane
  selects a few primitives with `shallowEqual`. A new message re-renders one room row, the list order and one message row.
- All real-time reducers are **idempotent** (upserts keyed by stable ids), so duplicated or reordered events
  (ack vs. broadcast, own echo in other tabs, resync) cannot corrupt the UI.

---

## Decisions and trade-offs

### Authentication: username + password → JWT (HS256)

- `POST /api/auth/register` / `login` return `{ accessToken, user }`. `GET /api/auth/me` restores the session on reload.
- The **same token** goes into the Socket.IO handshake (`auth: { token }`) and is verified by the same `AuthService.verifyToken`,
  which also checks the user still exists.
- Passwords: bcrypt (cost 10). Login has a constant-ish time path (it compares against a dummy hash for unknown users)
  and returns one generic error, so it doesn't reveal which usernames exist. Rate limit: 10 auth requests / min / IP.
- **Why JWT:** stateless, so any backend instance can verify it without a session store. One verification path for HTTP and WS.
- **Trade-offs:** the token is in `localStorage` (readable by JS if there were an XSS bug). React escapes all output and
  no raw HTML is rendered, and the lifetime is short (12 h). There is no server-side revocation before expiry. With more time: short-lived
  access token + httpOnly refresh cookie with rotation, and a token version or denylist for revocation.

### Storage: PostgreSQL + Prisma

- Chat data is relational (users ↔ rooms ↔ messages), and the important invariants are **database constraints**:
  one dialog per pair (`directKey` unique), idempotent sends (`(senderId, clientMessageId)` unique),
  case-insensitive unique usernames (`usernameKey`).
- Messages are persisted, so history and reconnect resync come for free. An index `(roomId, createdAt desc, id desc)` serves keyset pagination.
- Prisma gives typed queries and migrations (`prisma migrate deploy` runs on container start).
- Runs with zero setup through Docker. In-memory storage would lose everything on restart and can't back multiple instances.

---

## Scaling Socket.IO (optional profile)

```bash
docker compose --profile scale up --build     # 2 backend instances + Redis, nginx on http://localhost:8081
```

With `REDIS_URL` set, `AppIoAdapter` installs `@socket.io/redis-adapter`: every broadcast is published through Redis
so clients on other nodes receive it, and `fetchSockets()` / `socketsJoin()` (used by presence and dialog creation)
work cluster-wide. Nginx round-robins connections, so two tabs of the same user may land on different nodes
and still see each other's events. The client connects with WebSocket first, so no sticky sessions are needed. The
long-polling fallback would need them (`ip_hash` or cookie-based).

---

## Security notes

- Unauthenticated sockets are rejected at the handshake. Every handler validates its payload (class-validator, whitelist,
  unknown fields rejected). History is checked against room membership. Typing is forwarded only if the socket is in the room.
- Errors sent to clients never include internals. Unexpected errors are logged server-side and returned as `INTERNAL`.
- `helmet` headers, CORS allow-list, `trust proxy` limited to private networks (so the rate limit sees real client IPs behind nginx).
- Env is validated at startup (e.g. `JWT_SECRET` ≥ 16 chars). The compose file contains a **demo** secret; override it with
  `JWT_SECRET=$(openssl rand -hex 32) docker compose up`.

## Known limitations and what I'd do next

- **Missed events are re-fetched, not replayed.** After a long offline period the open dialog reloads only its latest page.
  If more than 50 messages were missed, a gap can remain above it until the user scrolls up and the page boundary is crossed.
  Next: fetch "messages after the last seen id" on reconnect (or Socket.IO connection-state recovery with a compatible adapter).
- **Unread counters are client-side** and reset on reload. Next: per-member `lastReadMessageId` (also enables read receipts).
- **Presence snapshot is O(all sockets)** via `fetchSockets()`. Fine here. At scale: a Redis set/hash of online users with
  per-node heartbeats and TTL, and presence fan-out limited to contacts instead of a global broadcast.
- **Global presence broadcast** goes to everyone. At scale it should go only to users who share a room or are contacts.
- Auth: refresh tokens + httpOnly cookies, token revocation, account lockout after repeated failures.
- No message editing/deletion, group chats, file uploads, read receipts (out of scope). The data model (`RoomMember`, `type`)
  is ready for group rooms.
- Observability: structured logs, metrics (connected sockets, event rates, ack latency), tracing.
- UI: virtualization for very long histories, search. (The layout is responsive: on phones the chats list and the open dialog are separate screens.)

---

## How AI and spec-driven development were used

The project was built with **Claude Code** following **[OpenSpec](https://github.com/Fission-AI/OpenSpec)** (spec-driven development):

1. `openspec init` set up the workflow. Two changes were proposed before writing code:
   - `add-user-auth`: capabilities `user-auth`, `realtime-connection`
   - `add-realtime-chat`: capabilities `presence`, `direct-messaging`, `typing-indicator`
2. Each change has a **proposal** (why/what), **delta specs** (SHALL requirements with WHEN/THEN scenarios),
   a **design** (decisions with alternatives and risks) and **tasks** (each with its verification step).
   `openspec validate --strict` passes.
3. Implementation followed the task lists. The e2e tests map almost 1:1 to the spec scenarios.
4. After implementation the changes were archived, which merged the deltas into the living specs in
   `openspec/specs/*`. The original proposals/designs/tasks remain under `openspec/changes/archive/`.
5. When a decision changed during implementation (the contract moved from a separate `shared` package into
   `backend/src/contracts` to keep the repo to two apps), the design doc was updated first, then the code.

AI wrote most of the first drafts. I reviewed every file, ran the tests, and can explain each decision.

# Design

## Context

Builds on `add-user-auth`: every socket is authenticated and carries `socket.data.user`.
See `proposal.md` for motivation and `specs/` for the behavior contract.

## Goals / Non-Goals

**Goals:**
- Use Socket.IO's own primitives (rooms, acknowledgements, adapter) rather than parallel bookkeeping.
- Make every client-side real-time handler idempotent, so duplicate or reordered events cannot corrupt the UI.
- Keep the design correct when several backend instances run behind the Redis adapter.

**Non-Goals:**
- Group chats, read receipts, message edit/delete (out of scope per the assignment).
- Guaranteed delivery of real-time events to offline clients (they resync on reconnect instead).

## Decisions

### D1. Room model: two kinds of Socket.IO rooms
- `user:{userId}`: every socket of a user joins it on connect. Used for anything addressed to *a person*
  (all their tabs) and for presence checks.
- `room:{roomId}`: every socket of every participant joins it, on connect (for all rooms the user is in, loaded from the DB)
  and with `io.in('user:{id}').socketsJoin('room:{id}')` when a dialog is created. Used for messages and typing.
*Why:* broadcasting to a conversation becomes a single `to('room:X')`. Membership checks for hot-path events
(typing) are an O(1) `socket.rooms.has(...)` with no DB access, and the same code works for group chats later.

### D2. Event contract (in `backend/src/contracts`)
Client → server (all with acks returning `{ ok: true, data } | { ok: false, error: { code, message } }`):
- `rooms:list` → `RoomDto[]`
- `messages:history { roomId, beforeId?, limit? }` → `{ messages, hasMore }`
- `message:send { recipientId, body, clientMessageId }` → `{ message, room }`
- `typing:start { roomId }`, `typing:stop { roomId }` (fire-and-forget, no ack)

Server → client:
- `presence:snapshot { users }`: sent to a socket right after it connects
- `presence:online { user }` / `presence:offline { userId }`: broadcast to everyone
- `message:new { message, room }`: to `room:{id}`, carries the updated room summary so the list can upsert it
- `typing:update { roomId, userId, isTyping }`: to `room:{id}` except the sending socket

`message:send` addresses the *recipient*, not a room id. That keeps a single path for "first message" and
"next message": the server finds-or-creates the pair's dialog. This is fine for direct messages, and group
chats would add a `roomId` variant.

### D3. Presence derived from Socket.IO rooms (no separate registry)
"Online" = the `user:{id}` room has at least one socket. On connect: emit `presence:online` (idempotent upsert
on clients, so it is safe to repeat for every tab) and send the snapshot built from `fetchSockets()`.
On disconnect: wait `PRESENCE_GRACE_MS` (2s), then check `in('user:{id}').fetchSockets()`. If it is empty, emit `presence:offline`.
*Why:* the source of truth is the actual connections, and `fetchSockets()` already works across nodes
with the Redis adapter, so there is no in-memory map to get out of sync on crashes or scale-out. Re-checking the
truth after the delay (instead of counters) avoids races between a closing tab and a reconnecting one.
*Trade-off:* the snapshot is O(all sockets). At scale we would keep a Redis set of online user ids
with per-node heartbeats (documented as future work).

### D4. Persistence & integrity in Postgres
- `Room { id, type=DIRECT, directKey @unique, lastMessageAt }`. `directKey = sortedIds.join(':')` makes
  "one dialog per pair" a DB invariant. Concurrent first messages race on the unique index; the loser catches
  `P2002` and reads the winner's row.
- `RoomMember { roomId, userId }` (composite PK, index on `userId`) supports future group rooms.
- `Message { id, roomId, senderId, body, clientMessageId, createdAt }` with `@@unique([senderId, clientMessageId])`
  for idempotency and `@@index([roomId, createdAt])` for history paging.
- Message insert + `room.lastMessageAt` update run in one transaction.
- History pages are ordered by `(createdAt desc, id desc)` with a cursor on `beforeId`.

### D5. Gateway error handling via an interceptor
`WsAckInterceptor` wraps every handler: success → `{ ok: true, data }`, any thrown error (validation
`BadRequestException`, `WsException` with a code, unknown) → `{ ok: false, error }`. Unknown errors are logged and
returned as `INTERNAL` without internals. Handlers stay focused on business logic, and the client always gets an ack.
Payload validation uses class-validator DTOs through a gateway-level `ValidationPipe`.

### D6. New-room fan-out
When a message creates a dialog: `socketsJoin` both user rooms into `room:{id}`, then emit `message:new`
to `['room:{id}', 'user:{a}', 'user:{b}']` (Socket.IO de-duplicates sockets across rooms). Including the user rooms
guarantees delivery even if a remote node has not yet processed the join under the Redis adapter.

### D7. Frontend state (Redux Toolkit)
- `presence`: entity adapter of online users.
- `rooms`: entity adapter with `sortComparer` on last activity, so the list re-sorts inside the reducer.
  `unread` map is kept next to it.
- `messages`: entity adapter keyed by `senderId:clientMessageId` (stable from optimistic insert to ack and
  across duplicate `message:new`), plus `byConversation: Record<conversationKey, key[]>` and paging state.
  A *conversation key* is the `roomId`, or `draft:{peerId}` before the dialog exists. On ack the draft list is moved
  to the real room id.
- `ui`: active conversation and typing map.
- The socket lives in a `SocketClient` (thunk `extraArgument`). `bindRealtime(client, store)` maps server events
  to actions and triggers resync thunks on every `connect`.
- Re-renders stay narrow: list items select their own entity by id (`React.memo` + per-id selectors), the
  message list selects only the id array of the active conversation, and derived lists use `createSelector`.

### D8. Typing
Sender (`useTypingEmitter`): emit `typing:start` at most every 2s while input changes. Emit `typing:stop` after 3s idle,
on send, on empty input, and on dialog switch/unmount. Server forwards only if `socket.rooms.has('room:{id}')`.
Receiver: store `typing[roomId] = userId` and auto-clear 6s after the last start. A `message:new` from that user also clears it.

### D9. Optional Redis adapter
A custom `IoAdapter` creates the Socket.IO server with CORS from config and, if `REDIS_URL` is set,
attaches `@socket.io/redis-adapter` (pub/sub clients). Without it the app runs single-node with no Redis.
Clients use the `websocket` transport first, so multi-node deployments don't need sticky sessions
unless polling fallback is required.

## Risks / Trade-offs

- [Events emitted while a client is offline are lost] → clients resync rooms + open history on every connect; messages themselves are persisted.
- [Clock-based ordering uses server `createdAt`] → single DB clock. Ties are broken by id.
- [`fetchSockets()` on each connect is O(N)] → acceptable for the assignment; Redis presence set is the documented next step.
- [Unread counters are client-side only] → reset on reload; server-side read markers are out of scope (read receipts).

## Open Questions

None blocking.

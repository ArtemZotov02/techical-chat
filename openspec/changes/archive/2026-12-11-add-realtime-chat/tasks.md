# Tasks

## 1. Contract & data model

- [x] 1.1 Extend `backend/src/contracts` with `RoomDto`, `MessageDto`, chat payloads, event maps and limits; verify both apps type-check against it
- [x] 1.2 Add Prisma models `Room`, `RoomMember`, `Message` with unique `directKey`, unique `(senderId, clientMessageId)`, history index; verify migration applies

## 2. Backend services

- [x] 2.1 `RoomsService`: find-or-create direct room (race-safe on `directKey`), list rooms for user with last message, membership check; verify by e2e simultaneous-first-message test
- [x] 2.2 `MessagesService`: idempotent create in a transaction updating `lastMessageAt`, cursor-paged history; verify by e2e duplicate `clientMessageId` test
- [x] 2.3 `PresenceService` over Socket.IO rooms with grace period; verify by unit test with fake timers and by e2e two-tab test
- [x] 2.4 `WsAckInterceptor` mapping results/errors to ack envelope; verify by unit test for validation, WsException and unknown errors

## 3. Gateway

- [x] 3.1 Connection lifecycle: join `user:` and `room:` rooms, presence snapshot/online, grace offline, expiry timer cleanup; verify e2e presence scenarios
- [x] 3.2 Handlers `rooms:list`, `messages:history`, `message:send`, `typing:start|stop` with DTO validation and membership checks; verify e2e send/receive, forbidden history, typing forwarding
- [x] 3.3 Optional Redis IoAdapter enabled by `REDIS_URL`; verify app boots with and without it

## 4. Frontend state & realtime

- [x] 4.1 Slices `presence`, `rooms` (sorted adapter + unread), `messages` (keyed by client id, draft→room move), `ui` (active conversation, typing); verify reducer unit tests
- [x] 4.2 `SocketClient` typed methods with ack timeout; `bindRealtime` mapping server events and resync on connect; verify manually by killing/restarting backend
- [x] 4.3 Thunks `fetchRooms`, `fetchHistory`, `sendMessage`/retry; verify reducer tests for pending → sent / failed

## 5. Frontend UI

- [x] 5.1 Layout: sidebar (current user, connection badge, online users, rooms list) + conversation pane; verify manually
- [x] 5.2 Conversation: header with online dot, message list with load-earlier and auto-scroll, pending/failed states with retry, composer with validation; verify manually
- [x] 5.3 Typing emitter hook + indicator; verify manually with two browsers

## 6. Integration & docs

- [x] 6.1 End-to-end manual check of all five required features with two users and two tabs; record steps in README "Demo script"
- [x] 6.2 Document events, architecture, limitations and future work in README

## Workflow follow-up

- Archive the change after implementation and review: `openspec archive add-realtime-chat`.

# Proposal

## Why

With authenticated real-time connections in place (`add-user-auth`), users need to see who is
online, start one-to-one dialogs, exchange messages that appear instantly for both sides,
and see when the other person is typing. These are the five required features of the assignment.

## What Changes

- Live online-users list that updates on connect/disconnect, correct for multiple tabs and short reconnects.
- Open a direct dialog by clicking an online user. The dialog is created on the server with the first message
  and appears in both participants' room lists.
- Rooms list ordered by last activity with a last-message preview and unread counter. It updates in real time.
- Persistent messages with history paging, optimistic sending, delivery acknowledgements, retry,
  and idempotent re-sends.
- Typing indicator inside an open dialog that clears on timeout, on send, or when the typist leaves.
- Optional Redis adapter so several backend instances can share events.

## Capabilities

### New Capabilities
- `presence`: Which users are currently online and how that list is kept in sync.
- `direct-messaging`: One-to-one dialogs: creation, rooms list, sending/receiving messages, history, delivery acknowledgement.
- `typing-indicator`: Ephemeral "is typing" signal between participants of a dialog.

### Modified Capabilities
<!-- none -->

## Impact

- Backend: new `chat` module (gateway, presence, rooms, messages services), Prisma models `Room`, `RoomMember`, `Message`.
- Shared: new events and DTOs in the Socket.IO contract.
- Frontend: presence/rooms/messages/ui slices, chat layout components, realtime event binding, typing hook.
- Optional dependency: `@socket.io/redis-adapter` + `redis` (enabled only when `REDIS_URL` is set).

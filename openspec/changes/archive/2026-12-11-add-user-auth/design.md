# Design

## Context

Greenfield monorepo. See `proposal.md` for motivation. Constraints from the assignment:
TypeScript everywhere, Socket.IO for real time, auth shared between HTTP and the socket,
minimal setup for reviewers (ideally `docker compose up`).

## Goals / Non-Goals

**Goals:**
- One identity mechanism for both transports.
- Typed contract shared between client and server, compiled once.
- Stateless verification, so several backend instances can verify tokens without shared session storage.

**Non-Goals:**
- Refresh tokens, password reset, OAuth, email verification.
- Revoking individual tokens before they expire.

## Decisions

### D1. Two independent apps; the contract lives in the backend
The repository root holds only `backend/` and `frontend/` (plus compose, README and these specs).
Each app has its own `package.json` and lockfile and can be installed, run and containerized on its own.
The client/server contract (DTOs, Socket.IO event maps, event-name constants, validation limits) is plain
TypeScript in `backend/src/contracts/` with no framework imports. The frontend compiles that same source through a
`@contracts` alias (Vite `resolve.alias` + tsconfig `paths`).
*Why:* one source of truth, so a changed payload breaks the build on both sides, and there is no extra package to
build or publish. The server owns the contract, which matches who defines the API.
*Alternatives:* a third `shared/` workspace package (cleaner boundary, but an extra build step and root-level tooling
the project owner did not want), or mirrored copies of the types (they drift apart).

### D2. JWT access token (HS256) instead of session cookies
`POST /api/auth/register|login` returns `{ accessToken, user }`; `GET /api/auth/me` validates it.
The same token goes into the Socket.IO handshake (`auth: { token }`).
*Why:* stateless, the same code path verifies both transports, and it needs no session store
when the backend runs several instances.
*Trade-off:* the token is kept in `localStorage`, so an XSS bug could steal it (an httpOnly cookie would
not be readable by script, but then we need CSRF handling and cookies on the socket handshake). No server-side revocation;
mitigated by a short lifetime (default 12h) and closing sockets at expiry.

### D3. Socket authentication in an `io.use()` middleware
The gateway registers a middleware in `afterInit` that verifies the JWT, loads the user from the DB
(so tokens of deleted users are rejected), and stores `{ id, username }` and the token `exp` in
`socket.data`. A failure calls `next(new Error('UNAUTHORIZED'))`, so the handshake is refused before
`connection` fires and before the socket can join any room or receive anything.
*Alternative:* a guard on each `@SubscribeMessage` would still let the socket connect and receive broadcasts.

### D4. Expiry enforcement
On connection the gateway schedules `socket.disconnect(true)` at `exp`. The client sees reason
`io server disconnect`, tries `socket.connect()` once, gets `UNAUTHORIZED`, and logs out. Keeping a single
"connect_error UNAUTHORIZED → logout" path keeps client logic simple.

### D5. Passwords with bcrypt (bcryptjs, cost 10)
Pure JS, so no native build issues in alpine images. Usernames are unique case-insensitively through a
separate `usernameKey` (lowercase) column with a unique index; the display name keeps its original case.
Login returns one generic error for "unknown user" and "wrong password", so it does not reveal which usernames exist.

### D6. Validation & errors
- Server: global `ValidationPipe` (`whitelist`, `forbidNonWhitelisted`, `transform`) with class-validator DTOs.
  Limits come from the contract so client and server use the same rules.
- Client: the same regex/length checks before submit; server errors (`message` string or string[])
  are shown in the form.
- Throttling: `@nestjs/throttler` on the auth controller (10 requests / minute / IP).

### D7. Storage: PostgreSQL via Prisma 6
Users now, chat data in the next change. Postgres gives real constraints (unique keys used for
idempotency and race-free dialog creation later), and Docker makes it a single command.
Prisma provides typed queries and migrations. Pinned to Prisma 6 (stable classic engine).

### D8. Frontend auth state in Redux Toolkit
`authSlice` holds `{ user, token, status }`. Async thunks `login`, `register`, `restoreSession`.
The token is mirrored to `localStorage` in the thunks/logout reducer path, not through a store subscription.
The socket instance is never put in Redux (it is not serializable). It is owned by a `SocketClient` passed as the thunk
`extraArgument`.

## Risks / Trade-offs

- [XSS can read the token in localStorage] → React escapes output, no `dangerouslySetInnerHTML`, short token TTL; the README documents the move to httpOnly cookies.
- [No revocation] → short TTL plus socket disconnect at expiry; refresh tokens are listed as future work.
- [Frontend build reaches into `backend/src/contracts`] → the folder has no runtime imports; the frontend Docker build copies only that folder (see `frontend/Dockerfile.dockerignore`).

## Migration Plan

Greenfield: `prisma migrate deploy` runs on backend container start.

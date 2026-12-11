# Proposal

## Why

The chat needs to know who is talking. Every later feature (online list, dialogs,
typing) depends on a trusted user identity, and the real-time channel must not leak
events to anonymous clients. Identity has to be established once and reused by both
the HTTP API and the Socket.IO connection.

## What Changes

- Set up the repository with two apps: `backend` (NestJS) and `frontend` (React + Vite). The typed Socket.IO
  event contract and DTOs live in `backend/src/contracts` and are compiled by both apps.
- Add username/password registration and login that issue a signed, expiring access token (JWT).
- Add an endpoint that returns the current user for a valid token, used to restore a session on page reload.
- Authenticate the Socket.IO handshake with the same token; reject unauthenticated or
  expired clients before any event is delivered, and disconnect a socket when its token expires.
- Add a login/register screen on the frontend with client-side validation and server error display,
  token persistence across reloads, and logout.
- Add PostgreSQL storage (Prisma) for users, and a one-command local run (`docker compose up`).

## Capabilities

### New Capabilities
- `user-auth`: Account registration, login, session restore and logout over HTTP, including input validation and credential handling.
- `realtime-connection`: Authenticated lifecycle of the client's real-time connection: handshake auth, rejection, token expiry, and reconnect behavior.

### Modified Capabilities
<!-- none: greenfield project -->

## Impact

- New code: `backend/` (auth, users, prisma modules, socket auth middleware), `frontend/` (auth screen, auth state, socket client), `backend/src/contracts` (contract types).
- New dependencies: NestJS 11, Prisma 6 + PostgreSQL, `@nestjs/jwt`, `bcryptjs`, `class-validator`, Socket.IO 4, React 19, Redux Toolkit, Tailwind CSS 4.
- New infrastructure: `docker-compose.yml` with Postgres, backend and frontend (nginx) services.

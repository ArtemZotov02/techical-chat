# Tasks

## 1. Project scaffolding

- [x] 1.1 Create `backend/` and `frontend/` as independent npm projects with a root `.gitignore`; verify `npm install` succeeds in each
- [x] 1.2 Create `backend/src/contracts` (DTOs, auth limits, Socket.IO event maps, ack envelope) and the frontend `@contracts` alias; verify both apps type-check against it
- [x] 1.3 Scaffold NestJS backend (config module with env validation, global `/api` prefix, ValidationPipe, CORS, helmet); verify `npm run build` in `backend/` passes
- [x] 1.4 Scaffold Vite + React + TS + Tailwind + Redux Toolkit frontend with dev proxy for `/api` and `/socket.io`; verify `npm run build` in `frontend/` passes

## 2. Persistence

- [x] 2.1 Add Prisma schema with `User` (`username`, unique `usernameKey`, `passwordHash`) and an initial migration; verify `prisma migrate dev` applies against the compose Postgres
- [x] 2.2 Add `PrismaModule`/`PrismaService` and `UsersService`; verify by the auth e2e tests in 3.4

## 3. HTTP auth

- [x] 3.1 Implement `AuthService` (register with bcrypt, login with generic error, `verifyToken`); verify by unit test for duplicate username and wrong password paths
- [x] 3.2 Implement `AuthController` (`POST /auth/register`, `POST /auth/login`, `GET /auth/me`) with DTO validation, `JwtAuthGuard` and throttling
- [x] 3.3 Map Prisma unique violation to `409 Conflict`
- [x] 3.4 Add e2e tests: register → me, duplicate (case-insensitive) → 409, invalid body → 400, wrong password → 401; verify `npm run test:e2e` in `backend/` passes

## 4. Socket authentication

- [x] 4.1 Add gateway handshake middleware verifying the JWT and loading the user into `socket.data`; verify e2e: no token / bad token → `connect_error` `UNAUTHORIZED`, valid token → connected
- [x] 4.2 Schedule disconnect at token expiry and clear it on disconnect; verify e2e with a short-lived token

## 5. Frontend auth

- [x] 5.1 Implement `authSlice` (login, register, restoreSession, logout) with localStorage token persistence; verify reducer unit tests pass
- [x] 5.2 Implement `AuthPage` (login/register toggle, client validation using the contract limits, server error display); verify manually in browser
- [x] 5.3 Implement `SocketClient` (typed socket, connect with token, `connect_error UNAUTHORIZED` → logout, connection status in store); verify manually that a bad token logs out

## 6. Run & docs

- [x] 6.1 Add Dockerfiles (backend, frontend+nginx) and `docker-compose.yml`; verify `docker compose up --build` serves the app on http://localhost:8080
- [x] 6.2 Document setup, auth choice and trade-offs in README; verify commands run as written

## Workflow follow-up

- Archive the change after implementation and review: `openspec archive add-user-auth`.

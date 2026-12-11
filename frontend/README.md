# Frontend: React + Redux Toolkit + Socket.IO client

See the [root README](../README.md) for the overall architecture and the event table.

## Run

```bash
npm install
npm run dev       # http://localhost:5173, proxies /api and /socket.io to http://localhost:3000
```

Set `API_URL` to proxy elsewhere (`API_URL=http://localhost:4000 npm run dev`).

| Script | What it does |
|---|---|
| `npm run dev` | Vite dev server |
| `npm run build` | type-check + production build to `dist/` |
| `npm test` | Vitest reducer tests |

In Docker the build is served by nginx, which also proxies `/api` and `/socket.io` (`nginx/default.conf`), so the
browser always talks to a single origin.

## Structure

```
src/
├── app/
│   ├── store.ts           configureStore; SocketClient injected as thunk extraArgument; logout resets all state
│   ├── hooks.ts           typed useAppSelector / useAppDispatch / createAppAsyncThunk
│   └── actions.ts         cross-slice actions (loggedOut, messageReceived)
├── api/                   fetch wrapper (ApiError) + auth endpoints
├── realtime/
│   ├── socketClient.ts    owns the typed socket; promise API over emitWithAck with 10s timeout
│   ├── bindRealtime.ts    socket events → Redux actions; resync on (re)connect; auth errors → logout
│   ├── useRealtimeConnection.ts   opens/closes the socket with the chat screen
│   ├── useTypingEmitter.ts        throttled typing start / idle stop
│   └── connectionSlice.ts
├── features/
│   ├── auth/              authSlice + AuthPage
│   ├── presence/          online users (entity adapter)
│   ├── rooms/             rooms (entity adapter sorted by activity) + unread counters
│   ├── messages/          messages keyed by senderId:clientMessageId, per-conversation lists, paging, send/retry thunks
│   └── ui/                active conversation (room or draft), typing map, selectors
├── components/            ChatPage, Sidebar, OnlineUsers, RoomList, ConversationPane, MessageList, Composer…
└── lib/                   validation (contract limits), token storage, ids, formatting
```

The socket contract is imported as `@contracts`, an alias to `../backend/src/contracts` configured in
`vite.config.ts` and `tsconfig.app.json`. Client and server compile the same file.

## State flow for one message

1. `Composer` → `sendNewMessage` → `sendMessage.pending` inserts an optimistic message (`sending`) under the
   active conversation (`roomId`, or `draft:{peerId}` if the dialog doesn't exist yet).
2. The server stores it and broadcasts `message:new` to the room (including this tab), then acks.
3. Whichever comes first, the broadcast or `sendMessage.fulfilled`, upserts the same entity key (no duplicate), marks it
   `sent`, moves any draft list into the real room, and upserts the room, which re-sorts the list in the reducer.
4. Timeout/error → `sendMessage.rejected` → `failed` (unless the broadcast already confirmed it) → *Retry* re-sends with the same id.

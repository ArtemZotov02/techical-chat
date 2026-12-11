import { combineReducers, configureStore, type UnknownAction } from '@reduxjs/toolkit';
import { authReducer } from '../features/auth/authSlice';
import { messagesReducer } from '../features/messages/messagesSlice';
import { presenceReducer } from '../features/presence/presenceSlice';
import { roomsReducer } from '../features/rooms/roomsSlice';
import { uiReducer } from '../features/ui/uiSlice';
import { connectionReducer } from '../realtime/connectionSlice';
import { SocketClient } from '../realtime/socketClient';
import { loggedOut } from './actions';

const appReducer = combineReducers({
  auth: authReducer,
  connection: connectionReducer,
  presence: presenceReducer,
  rooms: roomsReducer,
  messages: messagesReducer,
  ui: uiReducer,
});

/** Logging out wipes every slice back to its initial state: no data leaks into the next session. */
const rootReducer = (state: ReturnType<typeof appReducer> | undefined, action: UnknownAction) =>
  appReducer(loggedOut.match(action) ? undefined : state, action);

export interface ThunkExtra {
  socketClient: SocketClient;
}

export function createAppStore(extra: ThunkExtra = { socketClient: new SocketClient() }) {
  return configureStore({
    reducer: rootReducer,
    middleware: (getDefault) => getDefault({ thunk: { extraArgument: extra } }),
  });
}

export const socketClient = new SocketClient();
export const store = createAppStore({ socketClient });

export type AppStore = ReturnType<typeof createAppStore>;
export type RootState = ReturnType<typeof rootReducer>;
export type AppDispatch = AppStore['dispatch'];

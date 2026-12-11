import { createEntityAdapter, createSlice, type EntityState } from '@reduxjs/toolkit';
import type { RoomDto, UserDto } from '@contracts';
import { messageReceived } from '../../app/actions';
import { createAppAsyncThunk } from '../../app/hooks';
import type { RootState } from '../../app/store';
import { sendMessage } from '../messages/messageThunks';
import { conversationOpened } from '../ui/uiSlice';

/** Most recent activity first; id as a tie-breaker keeps the order deterministic. */
const adapter = createEntityAdapter<RoomDto>({
  sortComparer: (a, b) => b.lastActivityAt.localeCompare(a.lastActivityAt) || b.id.localeCompare(a.id),
});

export interface RoomsState extends EntityState<RoomDto, string> {
  status: 'idle' | 'loading' | 'ready' | 'error';
  /** Unread incoming messages per room since it was last opened (client-side only). */
  unread: Record<string, number>;
}

const initialState: RoomsState = adapter.getInitialState({ status: 'idle', unread: {} });

export const fetchRooms = createAppAsyncThunk('rooms/fetch', (_: void, { extra }) => extra.socketClient.listRooms());

/**
 * Upsert unless we already hold a newer version. Events can arrive out of order (e.g. the
 * `message:new` broadcast and the sender's ack), and an older summary must not overwrite a newer preview.
 */
function upsertIfNewer(state: RoomsState, room: RoomDto): void {
  const existing = state.entities[room.id];
  if (!existing || existing.lastActivityAt <= room.lastActivityAt) adapter.upsertOne(state, room);
}

const roomsSlice = createSlice({
  name: 'rooms',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchRooms.pending, (state) => {
        if (state.status === 'idle') state.status = 'loading';
      })
      .addCase(fetchRooms.fulfilled, (state, { payload }) => {
        adapter.setAll(state, payload);
        state.status = 'ready';
      })
      .addCase(fetchRooms.rejected, (state) => {
        if (state.status !== 'ready') state.status = 'error';
      })
      .addCase(messageReceived, (state, { payload: { room, countAsUnread } }) => {
        upsertIfNewer(state, room);
        if (countAsUnread) state.unread[room.id] = (state.unread[room.id] ?? 0) + 1;
      })
      .addCase(sendMessage.fulfilled, (state, { payload }) => {
        upsertIfNewer(state, payload.room);
      })
      .addCase(conversationOpened, (state, { payload }) => {
        if (payload?.kind === 'room') delete state.unread[payload.roomId];
      });
  },
});

export const roomsReducer = roomsSlice.reducer;

const selectors = adapter.getSelectors<RootState>((state) => state.rooms);
/** Sorted ids; the array reference only changes when membership or order changes. */
export const selectRoomIds = selectors.selectIds;
export const selectRoomById = selectors.selectById;
export const selectRoomsStatus = (state: RootState) => state.rooms.status;
export const selectUnread = (state: RootState, roomId: string): number => state.rooms.unread[roomId] ?? 0;

export const peerOf = (room: RoomDto, meId: string | null): UserDto | undefined =>
  room.participants.find((p) => p.id !== meId) ?? room.participants[0];

/** Direct room with a given user, if one exists. */
export const findRoomWithPeer = (state: RootState, peerId: string): RoomDto | undefined =>
  selectors.selectAll(state).find((r) => r.type === 'DIRECT' && r.participants.some((p) => p.id === peerId));

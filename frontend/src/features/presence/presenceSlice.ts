import { createEntityAdapter, createSelector, createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { UserDto } from '@contracts';
import type { RootState } from '../../app/store';
import { selectMeId } from '../auth/authSlice';

const adapter = createEntityAdapter<UserDto>({
  sortComparer: (a, b) => a.username.localeCompare(b.username),
});

/**
 * Every handler is idempotent (setAll / upsert / remove), so repeated or out-of-order presence
 * events (e.g. `online` from each of a user's tabs) can't corrupt the list.
 */
const presenceSlice = createSlice({
  name: 'presence',
  initialState: adapter.getInitialState(),
  reducers: {
    /** Full snapshot after (re)connect: replaces whatever we had, which also heals missed events. */
    presenceSnapshot: (state, action: PayloadAction<UserDto[]>) => adapter.setAll(state, action.payload),
    userOnline: (state, action: PayloadAction<UserDto>) => adapter.upsertOne(state, action.payload),
    userOffline: (state, action: PayloadAction<string>) => adapter.removeOne(state, action.payload),
  },
});

export const { presenceSnapshot, userOnline, userOffline } = presenceSlice.actions;
export const presenceReducer = presenceSlice.reducer;

const selectors = adapter.getSelectors<RootState>((state) => state.presence);
export const selectOnlineUserById = selectors.selectById;

export const selectIsOnline = (state: RootState, userId: string): boolean => state.presence.entities[userId] !== undefined;

/** Ids of online users except me. Memoized: a new array only when the ids or my id change. */
export const selectOnlineOtherIds = createSelector([selectors.selectIds, selectMeId], (ids, meId) =>
  ids.filter((id) => id !== meId),
);

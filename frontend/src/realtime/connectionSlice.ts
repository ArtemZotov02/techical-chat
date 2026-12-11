import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

export type ConnectionStatus = 'idle' | 'connecting' | 'connected' | 'reconnecting';

const initialState = { status: 'idle' as ConnectionStatus };

const connectionSlice = createSlice({
  name: 'connection',
  initialState,
  reducers: {
    connectionChanged(state, action: PayloadAction<ConnectionStatus>) {
      state.status = action.payload;
    },
  },
  selectors: {
    selectConnectionStatus: (state) => state.status,
  },
});

export const { connectionChanged } = connectionSlice.actions;
export const { selectConnectionStatus } = connectionSlice.selectors;
export const connectionReducer = connectionSlice.reducer;

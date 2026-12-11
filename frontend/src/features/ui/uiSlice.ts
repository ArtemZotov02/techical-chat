import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { UserDto } from '@contracts';
import { messageReceived } from '../../app/actions';

/** What the right pane shows: an existing room, or a draft dialog with someone we haven't messaged yet. */
export type ActiveConversation = { kind: 'room'; roomId: string } | { kind: 'draft'; peer: UserDto } | null;

export interface UiState {
  active: ActiveConversation;
  /** roomId → id of the user currently typing there (direct rooms have at most one other person). */
  typing: Record<string, string>;
}

const initialState: UiState = { active: null, typing: {} };

const uiSlice = createSlice({
  name: 'ui',
  initialState,
  reducers: {
    conversationOpened(state, action: PayloadAction<ActiveConversation>) {
      state.active = action.payload;
    },
    typingChanged(state, { payload }: PayloadAction<{ roomId: string; userId: string; isTyping: boolean }>) {
      if (payload.isTyping) state.typing[payload.roomId] = payload.userId;
      else if (state.typing[payload.roomId] === payload.userId) delete state.typing[payload.roomId];
    },
  },
  extraReducers: (builder) => {
    // The typist's message arrived: they are no longer typing it.
    builder.addCase(messageReceived, (state, { payload: { message } }) => {
      if (state.typing[message.roomId] === message.senderId) delete state.typing[message.roomId];
    });
  },
});

export const { conversationOpened, typingChanged } = uiSlice.actions;
export const uiReducer = uiSlice.reducer;

import type { UserDto } from '@contracts';
import { createAppAsyncThunk } from '../../app/hooks';
import { findRoomWithPeer } from '../rooms/roomsSlice';
import { conversationOpened } from './uiSlice';

/** Click on an online user: open our existing dialog with them, or a local draft (nothing is created on the server). */
export const openDialogWith = createAppAsyncThunk('ui/openDialogWith', (peer: UserDto, { getState, dispatch }) => {
  const room = findRoomWithPeer(getState(), peer.id);
  dispatch(conversationOpened(room ? { kind: 'room', roomId: room.id } : { kind: 'draft', peer }));
});

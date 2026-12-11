import type { RootState } from '../../app/store';
import { draftKey, type ConversationKey } from '../messages/conversationKey';
import { findRoomWithPeer, peerOf } from '../rooms/roomsSlice';

/**
 * Everything the conversation pane needs, as primitives: use with `shallowEqual` so the pane
 * re-renders only when one of these values changes, not on every rooms-list update.
 */
export interface ActiveView {
  conversationKey: ConversationKey;
  roomId: string | null;
  peerId: string;
  peerName: string;
}

/**
 * A draft resolves to the real room as soon as one exists with that peer (after our first message is
 * acknowledged, or if the peer messaged us first), so the UI switches over without extra actions.
 */
export function selectActiveView(state: RootState): ActiveView | null {
  const active = state.ui.active;
  if (!active) return null;
  const meId = state.auth.user?.id ?? null;

  const room = active.kind === 'room' ? state.rooms.entities[active.roomId] : findRoomWithPeer(state, active.peer.id);
  if (room) {
    const peer = peerOf(room, meId);
    return { conversationKey: room.id, roomId: room.id, peerId: peer?.id ?? '', peerName: peer?.username ?? 'Unknown' };
  }
  if (active.kind === 'draft') {
    return { conversationKey: draftKey(active.peer.id), roomId: null, peerId: active.peer.id, peerName: active.peer.username };
  }
  return null;
}

export const selectActiveRoomId = (state: RootState): string | null => selectActiveView(state)?.roomId ?? null;

export const selectTypingUserId = (state: RootState, roomId: string | null): string | null =>
  (roomId && state.ui.typing[roomId]) || null;

export const selectHasActiveConversation = (state: RootState): boolean => state.ui.active !== null;

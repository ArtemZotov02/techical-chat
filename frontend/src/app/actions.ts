import { createAction } from '@reduxjs/toolkit';
import type { MessageDto, RoomDto } from '@contracts';

/*
 * Actions handled by several slices live here to avoid import cycles between slices.
 */

/** Resets the whole store (see root reducer). */
export const loggedOut = createAction('auth/loggedOut');

/** A `message:new` event, enriched with what only the dispatcher knows. */
export const messageReceived = createAction<{
  message: MessageDto;
  room: RoomDto;
  /** Incoming message in a room that is not currently open. */
  countAsUnread: boolean;
}>('messages/received');

/**
 * Messages are grouped per *conversation*: a real room id, or `draft:{peerId}` for a dialog
 * whose first message hasn't been acknowledged yet (the room doesn't exist on the server).
 */
export type ConversationKey = string;

export const draftKey = (peerId: string): ConversationKey => `draft:${peerId}`;

/** Stable message key from optimistic insert to server ack: unique per sender. */
export const messageKey = (senderId: string, clientMessageId: string): string => `${senderId}:${clientMessageId}`;

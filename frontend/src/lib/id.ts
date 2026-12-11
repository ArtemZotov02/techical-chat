/**
 * Client-generated message id. `crypto.randomUUID` only exists in secure contexts (https / localhost),
 * so fall back to `getRandomValues` when the app is opened over plain http on a LAN address.
 */
export function newClientMessageId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

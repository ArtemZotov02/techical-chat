const KEY = 'chat.accessToken';

/** The only place that touches localStorage. See README "Auth" for the XSS trade-off of storing a token here. */
export const tokenStorage = {
  get: (): string | null => {
    try {
      return localStorage.getItem(KEY);
    } catch {
      return null; // storage disabled (privacy mode) or not in a browser (tests)
    }
  },
  set: (token: string): void => localStorage.setItem(KEY, token),
  clear: (): void => localStorage.removeItem(KEY),
};

/**
 * Validation limits shared by the server (class-validator DTOs) and the client (form checks),
 * so both sides always enforce exactly the same rules.
 */
export const USERNAME_MIN_LENGTH = 3;
export const USERNAME_MAX_LENGTH = 24;
/** Letters, digits, underscore and dash. */
export const USERNAME_PATTERN = /^[a-zA-Z0-9_-]+$/;

export const PASSWORD_MIN_LENGTH = 8;
/** bcrypt only uses the first 72 bytes of the input, so longer passwords give a false sense of security. */
export const PASSWORD_MAX_LENGTH = 72;

export const MESSAGE_MAX_LENGTH = 2000;

export const HISTORY_PAGE_SIZE = 50;
export const HISTORY_MAX_PAGE_SIZE = 100;

import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  USERNAME_MAX_LENGTH,
  USERNAME_MIN_LENGTH,
  USERNAME_PATTERN,
} from '@contracts';

/** Same rules as the server's RegisterDto (both read the limits from backend/src/contracts). */
export function validateUsername(value: string): string | null {
  const v = value.trim();
  if (v.length < USERNAME_MIN_LENGTH || v.length > USERNAME_MAX_LENGTH) {
    return `Username must be ${USERNAME_MIN_LENGTH}-${USERNAME_MAX_LENGTH} characters`;
  }
  if (!USERNAME_PATTERN.test(v)) return 'Only letters, digits, "_" and "-" are allowed';
  return null;
}

export function validatePassword(value: string): string | null {
  if (value.length < PASSWORD_MIN_LENGTH || value.length > PASSWORD_MAX_LENGTH) {
    return `Password must be ${PASSWORD_MIN_LENGTH}-${PASSWORD_MAX_LENGTH} characters`;
  }
  return null;
}

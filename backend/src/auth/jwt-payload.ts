/** Claims we put into the access token. `sub` (subject) is the user id, per RFC 7519. */
export interface JwtPayload {
  sub: string;
  username: string;
  /** Set by jsonwebtoken: issued-at / expiry, seconds since epoch. */
  iat?: number;
  exp?: number;
}

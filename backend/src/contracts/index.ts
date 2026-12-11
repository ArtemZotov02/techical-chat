/**
 * The client/server contract: DTOs, validation limits and the typed Socket.IO event maps.
 *
 * Owned by the backend, consumed by the frontend through the `@contracts` alias
 * (see frontend/vite.config.ts and tsconfig.app.json). Only plain types and constants live here,
 * with no Nest or Node imports, so it compiles in the browser bundle as-is.
 */
export * from './dto';
export * from './limits';
export * from './socket';

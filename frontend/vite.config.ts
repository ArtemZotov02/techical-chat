/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

/** The socket/DTO contract lives in the backend; both apps compile the same source file. */
const CONTRACTS_DIR = fileURLToPath(new URL('../backend/src/contracts', import.meta.url));

const API_TARGET = process.env.API_URL ?? 'http://localhost:3000';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@contracts': CONTRACTS_DIR },
  },
  server: {
    port: 5173,
    fs: { allow: ['.', CONTRACTS_DIR] },
    // Same-origin in dev: the browser talks only to Vite, which proxies REST and the WebSocket upgrade.
    proxy: {
      '/api': { target: API_TARGET, changeOrigin: true },
      '/socket.io': { target: API_TARGET, ws: true, changeOrigin: true },
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});

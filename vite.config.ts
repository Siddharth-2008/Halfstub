import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

declare const process: { env: Record<string, string | undefined> };
const base = process.env.VITE_BASE ?? '/Halfstub/';

export default defineConfig({
  base,
  plugins: [react()],
  server: { port: 5173 },
  build: { target: 'es2022', chunkSizeWarningLimit: 1000 },
});
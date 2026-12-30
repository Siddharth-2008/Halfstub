import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// VITE_BASE is the folder the site is served from.
//   local development and Netlify/Vercel root: "/"  (the default)
//   GitHub Pages project site:                 "/<repository-name>/"  (set by the workflow)
// Every asset, the router and the JSON data URLs are built from this value, so a sub-folder deploy works.
// Read the environment without Node type definitions: typed through a small local declaration.
declare const process: { env: Record<string, string | undefined> };
const base = process.env.VITE_BASE ?? '/';

// The 3D auditorium (Three.js and React Three Fiber) is loaded with a dynamic import, so Vite puts it in its own chunk
// that is downloaded only when a customer opens the seat page.
export default defineConfig({
  base,
  plugins: [react()],
  server: { port: 5173 },
  build: { target: 'es2022', chunkSizeWarningLimit: 1000 },
});

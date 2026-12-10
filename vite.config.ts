import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Built for /fountain/ so the app works through the gateway
// (alamedapointbg.com/fountain/…, where the hub's login already lives) AND on
// the bare fountain-dam.netlify.app host (netlify.toml rewrites /fountain/* to
// the same files there). See src/lib/paths.ts.
export default defineConfig({
  plugins: [react()],
  base: '/fountain/',
  build: { outDir: 'dist' },
});

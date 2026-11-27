import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// https://vite.dev/config/
export default defineConfig({
  // Relative asset URLs, so the build works from any path: GitHub Pages' /Inpoint/,
  // a custom domain or a local preview, whatever the letter case of the URL.
  base: './',
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    css: { modules: { classNameStrategy: 'non-scoped' } },
    coverage: {
      provider: 'v8',
      include: ['src/model/**', 'src/commands/**', 'src/shortcuts/keymap.ts'],
      thresholds: { lines: 85, functions: 85, branches: 80 },
    },
  },
});

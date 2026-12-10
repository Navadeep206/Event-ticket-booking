import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

const nodeVersion =
  (globalThis as { process?: { versions?: { node?: string } } }).process?.versions?.node ?? '';
const nodeMajor = Number(nodeVersion.split('.')[0]);
const forkExecArgv = nodeMajor >= 25 ? ['--no-experimental-webstorage'] : [];

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    environmentOptions: {
      jsdom: {
        url: 'http://localhost:5173',
      },
    },
    poolOptions: {
      forks: {
        execArgv: forkExecArgv,
      },
    },
    setupFiles: './src/tests/setup.ts',
    include: ['src/tests/**/*.test.{ts,tsx}'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html'],
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/tests/**', 'src/main.tsx', 'src/vite-env.d.ts', 'src/types/**'],
    },
  },
});


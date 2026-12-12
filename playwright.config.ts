import fs from 'node:fs';
import { defineConfig } from '@playwright/test';

const localChromePath = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const useLocalChrome = !process.env.CI && fs.existsSync(localChromePath);

export default defineConfig({
  testDir: './e2e',
  timeout: 45_000,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:5173',
    headless: true,
    ...(useLocalChrome ? { channel: 'chrome' } : {}),
  },
  webServer: [
    {
      command: 'npm --prefix backend run start',
      url: 'http://localhost:4000/health/ready',
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
    },
    {
      command: 'npm --prefix frontend run dev -- --host localhost --port 5173',
      url: 'http://localhost:5173',
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
    },
  ],
});


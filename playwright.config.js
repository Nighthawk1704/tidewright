import { defineConfig } from '@playwright/test';

// Uses the locally installed Google Chrome (no browser download); tests run against the production build.
export default defineConfig({
  testDir: './tests',
  timeout: 180_000,
  expect: { timeout: 15_000 },
  workers: 1,
  reporter: [['list'], ['json', { outputFile: 'docs/interactive-experience/evidence/playwright-results.json' }]],
  use: {
    baseURL: process.env.PW_BASE || 'http://127.0.0.1:4173/',
    channel: 'chrome',
    launchOptions: { args: ['--autoplay-policy=no-user-gesture-required', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] },
  },
  webServer: process.env.PW_BASE ? undefined : { command: 'npm run build && npm run preview -- --host 127.0.0.1 --strictPort', url: 'http://127.0.0.1:4173', reuseExistingServer: true, timeout: 120_000 },
});

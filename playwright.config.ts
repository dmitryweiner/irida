import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: 'tests',
  testMatch: '**/*.spec.ts',
  timeout: 30000,
  expect: { timeout: 4000 },
  use: {
    baseURL: 'http://127.0.0.1:8791',
    viewport: { width: 390, height: 844 },
    locale: 'en-US',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command:
      'npm run build && wrangler d1 migrations apply irida --local --persist-to .wrangler/test && wrangler dev --local --port 8791 --var LOCAL_TEST:yes --var GOOGLE_ID:local-test --var GOOGLE_SECRET:local-test --persist-to .wrangler/test',
    env: {
      WRANGLER_HIDE_BANNER: 'true',
      WRANGLER_SEND_METRICS: 'false',
      WRANGLER_LOG_PATH: '.wrangler/logs',
    },
    url: 'http://127.0.0.1:8791/api/config',
    timeout: 60000,
  },
})

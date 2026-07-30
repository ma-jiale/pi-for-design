import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  retries: 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: 'http://127.0.0.1:5174/copper/',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: {
    command:
      'COPPERPLATE_MODEL_PROVIDER=fixture COPPERPLATE_SESSION_DATA_PATH=.copperplate-data/e2e-sessions npm run dev -- --port 5174',
    url: 'http://127.0.0.1:5174/copper/',
    reuseExistingServer: false,
    timeout: 120_000,
  },
})

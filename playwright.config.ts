import { defineConfig, devices } from '@playwright/test';

const DEFAULT_E2E_BASE_URL = 'https://staging.whisper.beshy.es';
const FORBIDDEN_HOSTS: readonly string[] = ['whisper.beshy.es', 'www.whisper.beshy.es'];
const FORBIDDEN_PORTS: readonly string[] = ['4000'];

const BASE_URL = (process.env.E2E_BASE_URL ?? DEFAULT_E2E_BASE_URL).replace(/\/+$/, '');

function assertNotProduction(rawUrl: string): void {
  const { hostname, port } = new URL(rawUrl);
  if (FORBIDDEN_HOSTS.includes(hostname) || FORBIDDEN_PORTS.includes(port)) {
    throw new Error(
      `E2E_BASE_URL (${rawUrl}) apunta a PROD. La suite e2e solo corre contra STG (${DEFAULT_E2E_BASE_URL}) o un entorno local distinto de :4000.`,
    );
  }
}

assertNotProduction(BASE_URL);

const MOBILE_VIEWPORT = { width: 375, height: 812 } as const;
const DESKTOP_VIEWPORT = { width: 1280, height: 800 } as const;
const STG_TEST_TIMEOUT_MS = 180_000;
const STG_SPECS = /e2e\/stg\/.*\.spec\.ts$/;

export default defineConfig({
  testDir: './e2e',
  globalTeardown: process.env.E2E_STG_ONLY ? undefined : './e2e/global.teardown.ts',
  outputDir: './test-results',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 1,
  workers: 1,
  reporter: [['list'], ['html', { open: 'never' }]],
  timeout: 60_000,
  expect: {
    timeout: 10_000,
  },
  use: {
    baseURL: BASE_URL,
    locale: 'es-ES',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'stg-mobile',
      testMatch: STG_SPECS,
      timeout: STG_TEST_TIMEOUT_MS,
      use: { ...devices['Pixel 5'], viewport: MOBILE_VIEWPORT },
    },
    {
      name: 'stg-desktop',
      testMatch: STG_SPECS,
      timeout: STG_TEST_TIMEOUT_MS,
      use: { ...devices['Desktop Chrome'], viewport: DESKTOP_VIEWPORT },
    },
    {
      name: 'setup',
      testMatch: /global\.setup\.ts/,
    },
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        storageState: 'e2e/.auth/user.json',
      },
      dependencies: ['setup'],
      testIgnore: /auth\.spec|guest\.spec|register\.spec|global\.teardown|stg\//,
    },
    {
      name: 'chromium-noauth',
      use: { ...devices['Desktop Chrome'] },
      testMatch: /e2e\/(auth|guest|register)\.spec/,
    },
  ],
});

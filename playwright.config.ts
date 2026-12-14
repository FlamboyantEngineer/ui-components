import { defineConfig, devices } from '@playwright/test';
// @ts-expect-error The scripts are plain JavaScript modules without declarations.
import { LABS_HOST, LABS_PORT } from './scripts/lib/labs.mjs';

const origin = `http://${String(LABS_HOST)}:${String(LABS_PORT)}`;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  // Four workers by default: the suite is CPU-bound and most of each test is rendering a whole lab,
  // so more workers than cores only slows each page down. Pass `--workers` to change it.
  workers: 4,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  // Lab assertions retry; a generous timeout keeps them stable on a busy machine.
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  use: {
    baseURL: `${origin}/`,
    // Recording a trace for every test costs about a sixth of the run, and CI keeps no files from a
    // run, so no run records one; rerun a failing test with `--trace=on`.
    trace: 'off',
  },
  webServer: {
    // The tests address the configured port, so the server must not move to another one.
    command: 'node bin/serve-labs.mjs --strict-port',
    url: `${origin}/index.html`,
    reuseExistingServer: !process.env.CI,
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    // Layout that leans on newer CSS also runs in WebKit.
    { name: 'webkit', use: { ...devices['Desktop Safari'] }, testMatch: /steps-narrow\.spec\.ts$/ },
    // Dock panel geometry leans on writing modes and pointer capture, and tree section rows on
    // React Aria's row groups, the rich composer's ranges on its own selection model, and the chat's
    // disclaimer and welcome on how text wraps in a narrow panel. Toolbar focus during pointer presses
    // also differs in Firefox, so its scrolling and activation run there too.
    {
      name: 'firefox',
      use: { ...devices['Desktop Firefox'] },
      testMatch:
        /(dock-panel|tree-sections|message-composer-ranges|chat-disclaimer|chat-empty|toolbar-row(?:-scroll)?)\.spec\.ts$/,
    },
    // Focus scrolling that only phones show runs in mobile WebKit.
    {
      name: 'mobile-webkit',
      use: { ...devices['iPhone 13'] },
      testMatch: /dialog-tall-form\.spec\.ts$/,
    },
  ],
});

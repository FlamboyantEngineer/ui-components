import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { formatLabUrl, waitForLab } from './fixtures.js';

/**
 * Messages a development build may still log, each with the finding whose fix removes it; the entry
 * goes when that fix lands.
 */
const knownMessages: readonly { lab?: string; message: RegExp; until: string }[] = [
  {
    lab: 'table',
    message: /Draggable items in a Table must contain a <Button slot="drag">/,
    until: 'the grouped reorder table: its group header rows and a fixed row with a hidden handle',
  },
];

/** What the browser or a third-party engine logs, not React or React Aria. */
const foreignMessages = [/^Failed to load resource/, /^Warning: Indexing all PDF objects/];

// Every lab source (`labs/src/<name>.lab.tsx`), as the lab build lists them.
const labs = readdirSync('labs/src')
  .filter((file) => file.endsWith('.lab.tsx') && !file.startsWith('zz-'))
  .map((file) => file.slice(0, -'.lab.tsx'.length))
  .sort();

/**
 * Labs whose development build takes over a second per Tab on CI: each move between the table lab's
 * many tables renders them all again with React's development checks.
 */
const slowLabs = new Set(['table']);

let devBuild = '';

// A development build renders several times slower than the production one the other tests load.
test.describe.configure({ timeout: 120_000 });

// Each worker builds the labs in development mode once, outside the repository, and its pages load
// those scripts in place of the production ones the server holds; stylesheets, fonts and vendored
// files still come from the production build.
test.beforeAll(() => {
  devBuild = mkdtempSync(join(tmpdir(), 'ui-labs-dev-'));
  const script = fileURLToPath(new URL('../scripts/build-labs.mjs', import.meta.url));
  execFileSync(process.execPath, [script, '--dev', '--outdir', devBuild], { stdio: 'ignore' });
});

test.afterAll(() => {
  if (devBuild) rmSync(devBuild, { recursive: true, force: true });
});

for (const name of labs) {
  test(`UIC-LABS-3.12 ${name} logs no development warning`, async ({ page }) => {
    test.slow(slowLabs.has(name), 'Tab is slow in this lab in a development build');
    const messages: string[] = [];
    page.on('pageerror', (error) => messages.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error' || message.type() === 'warning') messages.push(message.text());
    });
    await page.route(
      (url) => url.pathname.startsWith('/build/') && /\.js(\.map)?$/.test(url.pathname),
      (route) =>
        route.fulfill({ path: join(devBuild, new URL(route.request().url()).pathname.slice(7)) }),
    );
    await page.goto(formatLabUrl(name));
    await waitForLab(page);
    // Moving focus through the page renders what focus shows, such as tooltips and focus rings.
    for (let index = 0; index < 40; index += 1) await page.keyboard.press('Tab');
    const known = knownMessages.filter((entry) => !entry.lab || entry.lab === name);
    const unexpected = [
      ...new Set(
        messages.filter(
          (text) =>
            !foreignMessages.some((pattern) => pattern.test(text)) &&
            !known.some((entry) => entry.message.test(text)),
        ),
      ),
    ];
    expect(unexpected, 'React and React Aria development warnings').toEqual([]);
  });
}

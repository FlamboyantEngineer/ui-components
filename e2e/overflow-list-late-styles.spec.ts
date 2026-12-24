import type { Page } from '@playwright/test';
import { expect, formatLabUrl, test, waitForLab } from './fixtures.js';

const labs = ['overflow-list', 'breadcrumb', 'tabs', 'action-row', 'toolbar-row'] as const;

/** Holds the requests that match `url` until the returned function lets them go. */
async function hold(page: Page, url: string): Promise<() => void> {
  let release: (() => void) | undefined;
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(url, async (route) => {
    await released;
    await route.continue();
  });
  return () => release?.();
}

/** What every row that can hide items shows, in page order. */
function shownRows(page: Page): Promise<string[]> {
  return page
    .locator('.ui-overflow-list, .ui-breadcrumb, .ui-tabs__bar, .ui-action-row, .ui-toolbar-row')
    .evaluateAll((rows) =>
      rows.map((row) =>
        Array.from(
          row.querySelectorAll('button, a, [role="tab"], [role="link"], [class*="__item"]'),
        )
          .map((part) => part.getAttribute('aria-label') ?? part.textContent)
          .join(' | '),
      ),
    );
}

/** Opens the lab with its stylesheet and fonts in place before its rows mount, and reads them. */
async function readSettledRows(page: Page, name: string): Promise<string[]> {
  const mountRows = await hold(page, `**/build/${name}.js`);
  await page.goto(formatLabUrl(name), { waitUntil: 'commit' });
  await expect(page.locator('html')).toHaveAttribute('data-lab-stylesheet-state', 'loaded');
  await page.waitForFunction(() => document.fonts.size > 0);
  await page.evaluate(() => Promise.all([...document.fonts].map((font) => font.load())));
  mountRows();
  await waitForLab(page);
  return shownRows(page);
}

for (const name of labs) {
  test(`UIC-OVERFLOW-LIST-1.9 shows the items that fit in the ${name} lab once a late stylesheet applies`, async ({
    page,
  }) => {
    const settled = await readSettledRows(page, name);
    const release = await hold(page, '**/build/reference.css');
    await page.goto(formatLabUrl(name), { waitUntil: 'commit' });
    await expect(page.locator('html')).toHaveAttribute('data-lab-ready', 'true');
    expect(await shownRows(page)).not.toEqual(settled);
    release();
    await waitForLab(page);
    await expect.poll(() => shownRows(page)).toEqual(settled);
  });
}

test('UIC-OVERFLOW-LIST-1.9 shows the crumbs that fit once late fonts load', async ({ page }) => {
  const settled = await readSettledRows(page, 'breadcrumb');
  const release = await hold(page, '**/*.woff2');
  await page.goto(formatLabUrl('breadcrumb'), { waitUntil: 'commit' });
  await expect(page.locator('html')).toHaveAttribute('data-lab-ready', 'true');
  await expect(page.locator('html')).toHaveAttribute('data-lab-stylesheet-state', 'loaded');
  await expect.poll(() => page.evaluate(() => document.fonts.status)).toBe('loading');
  release();
  await waitForLab(page);
  await expect.poll(() => shownRows(page)).toEqual(settled);
});

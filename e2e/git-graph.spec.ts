import type { Page } from '@playwright/test';
import { expect, labTest } from './fixtures.js';
import { boxOf } from './rects.js';

const test = labTest('git-graph');

function demo(page: Page, name: string) {
  return page.locator(`[data-lab-demo="${name}"]`);
}

test.describe('Git Graph lab', () => {
  test('UIC-GIT-GRAPH-1.2 draws forking lanes and opens a commit from the keyboard', async ({
    page,
  }) => {
    const graph = demo(page, 'page');
    const rows = graph.locator('.ui-git-graph__row');
    await expect(rows.first()).toBeVisible();
    const colors = await graph
      .locator('.ui-git-graph__node')
      .evaluateAll((nodes) => new Set(nodes.map((node) => node.getAttribute('data-color'))).size);
    expect(colors).toBeGreaterThan(3);
    await expect(graph.locator('.ui-git-graph__row[data-merge]').first()).toBeVisible();
    await expect(graph.locator('.ui-git-graph__row[data-head]')).toHaveCount(1);
    const second = rows.nth(1).locator('.ui-git-graph__commit');
    await rows.first().locator('.ui-git-graph__commit').focus();
    await page.keyboard.press('ArrowDown');
    await expect(second).toBeFocused();
    await page.keyboard.press('Enter');
    const subject = await rows.nth(1).locator('.ui-git-graph__message').innerText();
    await expect(page.locator('[data-lab-output="opened"]')).toHaveText(subject);
  });

  test('UIC-GIT-GRAPH-1.3 opens the commit card on hover and copies the full hash', async ({
    page,
  }) => {
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    const graph = demo(page, 'page');
    const rows = graph.locator('.ui-git-graph__row');
    await expect(rows.first()).toBeVisible();
    const first = rows.first().locator('.ui-git-graph__commit');
    await first.hover();
    const card = page.locator('.ui-git-graph-card');
    await expect(card).toBeVisible();
    await expect(card.getByRole('list', { name: 'Contributors' })).toBeVisible();
    await expect(card.locator('.ui-git-graph-card__stats')).toHaveText(/^\d+ files? changed/u);
    await expect(card.getByRole('link', { name: /^Open on example\.com/u })).toHaveAttribute(
      'href',
      /^https:\/\/example\.com\/app\/commit\/[0-9a-f]{40}$/u,
    );
    const short = await card.locator('.ui-git-graph-card__hash-value').innerText();
    expect(short).toMatch(/^[0-9a-f]{7}$/u);
    await card.getByRole('button', { name: 'Copy commit hash' }).click();
    await expect
      .poll(() => page.evaluate(() => navigator.clipboard.readText()))
      .toMatch(new RegExp(`^${short}[0-9a-f]{33}$`, 'u'));
  });

  test('UIC-GIT-GRAPH-1.4 switches repository and branch from the toolbar', async ({ page }) => {
    const graph = demo(page, 'page');
    const toolbar = graph.locator('.ui-git-graph__toolbar');
    await expect(toolbar).toHaveAttribute('data-placement', 'body');
    const rows = graph.locator('.ui-git-graph__row');
    await expect(rows.first()).toBeVisible();
    const busyCount = await rows.count();
    await toolbar.getByRole('button', { name: /^Repository/u }).click();
    await page.getByRole('menuitemradio', { name: 'handbook' }).click();
    await expect(rows).toHaveCount(12);
    await toolbar.getByRole('button', { name: /^Branch/u }).click();
    await expect(page.getByRole('menuitemradio', { name: 'All branches' })).toBeChecked();
    await page.keyboard.press('Escape');
    await toolbar.getByRole('button', { name: /^Repository/u }).click();
    await page.getByRole('menuitemradio', { name: 'app' }).click();
    await expect(rows).toHaveCount(busyCount);
    expect(busyCount).toBeGreaterThan(12);
  });

  test('UIC-DOCK-PANEL-1.9 UIC-GIT-GRAPH-1.4 draws the graph in a resizable dock segment', async ({
    page,
  }) => {
    const dock = demo(page, 'dock');
    const segment = dock.getByRole('region', { name: 'Graph', exact: true });
    await expect(segment).toBeVisible();
    await expect(segment.locator('.ui-git-graph__toolbar')).toHaveAttribute(
      'data-placement',
      'header',
    );
    await expect(segment.getByRole('button', { name: /collapse/iu })).toHaveCount(0);
    const before = (await boxOf(segment)).height;
    const handle = segment.getByRole('separator', { name: 'Resize Graph' });
    await handle.focus();
    await page.keyboard.press('ArrowUp');
    await expect.poll(async () => (await boxOf(segment)).height).toBeGreaterThan(before);
  });
});

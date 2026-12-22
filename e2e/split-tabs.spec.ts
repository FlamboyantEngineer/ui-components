import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures.js';

async function box(locator: Locator) {
  const rect = await locator.boundingBox();
  if (!rect) throw new Error('Element is not visible');
  return rect;
}

/** Drags `source` to a point in `target` given in shares of its size, pausing over it. */
async function dragToShare(
  page: Page,
  source: Locator,
  target: Locator,
  share: { x: number; y: number },
) {
  const to = await box(target);
  await source.hover();
  await page.mouse.down();
  await page.mouse.move(to.x + to.width * share.x, to.y + to.height * share.y, { steps: 10 });
  // Chromium reports the last position of a drag on the next dragover.
  await page.mouse.move(to.x + to.width * share.x + 1, to.y + to.height * share.y + 1, {
    steps: 2,
  });
}

test.describe('Split Tabs lab', () => {
  test('UIC-SPLIT-TABS-1.1 lays views side by side and stacked', async ({ page, lab }) => {
    await lab.open('split-tabs');
    const demo = page.locator('[data-lab-demo="workspace"]');
    const views = demo.locator('.ui-split-tabs__group');
    await expect(views).toHaveCount(3);
    const [left, top, bottom] = [
      await box(views.nth(0)),
      await box(views.nth(1)),
      await box(views.nth(2)),
    ];
    expect(top.x).toBeGreaterThan(left.x + left.width - 1);
    expect(bottom.y).toBeGreaterThan(top.y + top.height - 1);
    expect(Math.abs(top.x - bottom.x)).toBeLessThanOrEqual(1);
    await expect(demo.getByRole('tablist', { name: 'Notes, view 1 of 3' })).toBeVisible();
  });

  test('UIC-SPLIT-TABS-2.1 drags a tab onto another view’s tabs', async ({ page, lab }) => {
    await lab.open('split-tabs');
    const demo = page.locator('[data-lab-demo="workspace"]');
    const harbour = demo.getByRole('tab', { name: 'Harbour' });
    await harbour.dragTo(demo.getByRole('tab', { name: 'Summit' }), {
      targetPosition: { x: 60, y: 10 },
    });
    const top = demo.getByRole('tablist', { name: 'Notes, view 2 of 3' });
    await expect(top.getByRole('tab')).toHaveText(['River', 'Summit', 'Harbour']);
    await expect(top.getByRole('tab', { name: 'Harbour' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });

  test('UIC-SPLIT-TABS-2.2 shows the landing half and splits a view at its edge', async ({
    page,
    lab,
  }) => {
    await lab.open('split-tabs');
    const demo = page.locator('[data-lab-demo="workspace"]');
    const village = demo.locator('.ui-split-tabs__body').nth(2);
    await dragToShare(page, demo.getByRole('tab', { name: 'Meadow' }), village, {
      x: 0.95,
      y: 0.5,
    });
    const indicator = village.locator('.ui-split-tabs__drop-indicator');
    await expect(indicator).toHaveAttribute('data-zone', 'right');
    const area = await box(village);
    // The indicator glides to its zone.
    await expect
      .poll(async () => (await box(indicator)).x)
      .toBeGreaterThan(area.x + area.width / 2 - 2);
    await page.mouse.up();
    await expect(demo.locator('.ui-split-tabs__group')).toHaveCount(4);
    const views = demo.locator('.ui-split-tabs__group');
    const [beside, added] = [await box(views.nth(2)), await box(views.nth(3))];
    expect(added.x).toBeGreaterThan(beside.x + beside.width - 1);
    await expect(demo.getByRole('tablist', { name: 'Notes, view 4 of 4' })).toContainText('Meadow');
  });

  test('UIC-SPLIT-TABS-2.3 splits a tab down from its menu', async ({ page, lab }) => {
    await lab.open('split-tabs');
    const demo = page.locator('[data-lab-demo="one-view"]');
    const orchard = demo.getByRole('tab', { name: 'Orchard' });
    await orchard.click();
    await page.keyboard.press('Shift+F10');
    await page.getByRole('menuitem', { name: 'Split down' }).click();
    const views = demo.locator('.ui-split-tabs__group');
    await expect(views).toHaveCount(2);
    const [top, bottom] = [await box(views.nth(0)), await box(views.nth(1))];
    expect(bottom.y).toBeGreaterThan(top.y + top.height - 1);
    await expect(demo.getByRole('tab', { name: 'Orchard' })).toBeFocused();
  });

  test('UIC-SPLIT-TABS-1.5 keeps a panel’s text, focus and scroll as its view splits and folds back', async ({
    page,
    lab,
  }) => {
    await lab.open('split-tabs');
    const demo = page.locator('[data-lab-demo="one-view"]');
    const draft = demo.getByRole('textbox', { name: 'Harbour draft' });
    await draft.fill(Array.from({ length: 30 }, (_, line) => `Line ${line}`).join('\n'));
    const readScroll = () => draft.evaluate((field) => field.scrollTop);
    await draft.evaluate((field) => {
      field.scrollTop = 120;
    });
    const orchard = demo.getByRole('tab', { name: 'Orchard' });
    await orchard.click({ button: 'right' });
    await page.getByRole('menuitem', { name: 'Split right' }).click();
    await expect(demo.locator('.ui-split-tabs__group')).toHaveCount(2);
    await expect(draft).toHaveValue(/Line 29/);
    expect(await readScroll()).toBe(120);
    await orchard.click({ button: 'right' });
    await page.getByRole('menuitem', { name: 'Move to previous view' }).click();
    await expect(demo.locator('.ui-split-tabs__group')).toHaveCount(1);
    await demo.getByRole('tab', { name: 'Harbour' }).click();
    await expect(demo.getByRole('tabpanel')).toBeVisible();
  });
});

import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures.js';

/** Whether the focused element lies inside the visible box of the grid it belongs to. */
function isFocusedInView(page: Page) {
  return page.evaluate(() => {
    const focused = document.activeElement;
    const grid = focused?.closest('[role="grid"], [role="treegrid"]');
    if (!focused || !grid) return false;
    const box = focused.getBoundingClientRect();
    const view = grid.getBoundingClientRect();
    return box.top >= view.top - 1 && box.bottom <= view.bottom + 1;
  });
}

/**
 * Focuses the first item, moves to the last with End, then presses Arrow Up past the items drawn
 * at first: after each press the focused item settles inside the grid's view once its neighbours
 * are measured.
 */
async function expectFocusKeptMovingUp(page: Page, item: Locator) {
  await item.scrollIntoViewIfNeeded();
  await item.click({ position: { x: 4, y: 4 } });
  await page.keyboard.press('End');
  await expect.poll(() => isFocusedInView(page)).toBe(true);
  for (let press = 0; press < 20; press += 1) {
    await page.keyboard.press('ArrowUp');
    await expect.poll(() => isFocusedInView(page), { timeout: 2000 }).toBe(true);
  }
}

test.describe('Measured collections keep focus in view', () => {
  test('UIC-BOARD-1.7 keeps the focused card in a long column in view moving up', async ({
    page,
    lab,
  }) => {
    test.slow();
    await lab.open('board', { section: 'Long columns' });
    const section = page.locator('[data-lab-section="Long columns"]');
    const cell = section.locator('.ui-board__list[data-virtualized] [role="grid"]').first();
    await expectFocusKeptMovingUp(page, cell.locator('.ui-board__card').first());
  });

  test('UIC-LIST-ROW-3.6 keeps the focused row of a measured list in view moving up', async ({
    page,
    lab,
  }) => {
    test.slow();
    await lab.open('list-row', { section: 'Counting section rows' });
    const list = page.locator('[data-lab-section="Counting section rows"] [data-measured-rows]');
    await expectFocusKeptMovingUp(page, list.locator('.ui-list-view-item').first());
  });

  test('UIC-TREE-4.5 keeps the focused row of a measured tree in view moving up', async ({
    page,
    lab,
  }) => {
    test.slow();
    await lab.open('tree', { section: 'A long collection in a panel' });
    const panel = page.locator('[data-lab-demo="long-panel"]');
    await panel.getByRole('button', { name: 'Bring 300 more' }).click();
    await expect(panel.getByRole('treegrid')).toHaveAttribute('data-measured-rows', 'true');
    await expectFocusKeptMovingUp(page, panel.locator('.ui-tree__item').first());
    for (let press = 0; press < 6; press += 1) {
      await page.keyboard.press('PageUp');
      await expect.poll(() => isFocusedInView(page), { timeout: 2000 }).toBe(true);
    }
  });

  test('UIC-LIST-ROW-3.6 lets code scroll a measured list away from its focused row', async ({
    page,
    lab,
  }) => {
    await lab.open('list-row', { section: 'A long collection in a panel' });
    const panel = page.locator('[data-lab-demo="long-panel"]');
    await panel.getByRole('button', { name: 'Bring 300 more' }).click();
    const list = panel.getByRole('grid');
    await expect(list).toHaveAttribute('data-measured-rows', 'true');
    await list.getByRole('row').first().click();
    await expect
      .poll(() => list.evaluate((element) => element.contains(document.activeElement)))
      .toBe(true);
    await list.evaluate((element) => {
      element.scrollTop = 6000;
    });
    // oxlint-disable-next-line playwright/no-wait-for-timeout -- proves the list stays where code scrolled it a moment later
    await page.waitForTimeout(300);
    expect(await list.evaluate((element) => element.scrollTop)).toBeGreaterThan(5000);
  });

  test('UIC-TREE-4.5 lets the page scroll from beside a tree with a focused row', async ({
    page,
    lab,
  }) => {
    await lab.open('tree', { section: 'Virtualizing by itself' });
    const tree = page.locator('[data-lab-demo="auto-virtualized"]').getByRole('treegrid');
    await tree.scrollIntoViewIfNeeded();
    await tree.getByRole('row').first().click();
    const start = await page.evaluate(() => window.scrollY);
    await page.mouse.move(1520, 300);
    for (let turn = 0; turn < 6; turn += 1) {
      await page.mouse.wheel(0, 200);
    }
    await expect
      .poll(async () => (await page.evaluate(() => window.scrollY)) - start)
      .toBeGreaterThan(1000);
  });
});

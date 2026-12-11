import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures.js';

/** Whether the focused element lies inside the visible box of the grid it belongs to. */
function isFocusedInView(page: Page) {
  return page.evaluate(() => {
    const focused = document.activeElement;
    const grid = focused?.closest('[role="grid"]');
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
    await lab.open('board');
    const section = page.locator('[data-lab-section="Long columns"]');
    const cell = section.locator('.ui-board__list[data-virtualized] [role="grid"]').first();
    await expectFocusKeptMovingUp(page, cell.locator('.ui-board__card').first());
  });

  test('UIC-LIST-ROW-3.6 keeps the focused row of a measured list in view moving up', async ({
    page,
    lab,
  }) => {
    test.slow();
    await lab.open('list-row');
    const list = page.locator('[data-lab-section="Counting section rows"] [data-measured-rows]');
    await expectFocusKeptMovingUp(page, list.locator('.ui-list-view-item').first());
  });
});

import type { Page } from '@playwright/test';
import { expect, test } from './fixtures.js';

/**
 * Whether the focused row lies clear of the sticky header and the rows pinned at the top, which
 * would be drawn over it: its top is at or below the lowest bottom of those (1 pixel of rounding).
 */
function isFocusedRowClear(page: Page) {
  return page.evaluate(() => {
    const scroller = document.activeElement?.closest('.ui-table__scroll');
    const row = document.activeElement?.closest('[role="row"]');
    if (!scroller || !row) return 'focus left the table';
    // Past the first row, focus moves into the header itself.
    if (row.closest('.ui-table__header')) return true;
    const header = scroller.querySelector('.ui-table__header');
    const covers = [
      header && getComputedStyle(header).position !== 'sticky' ? header.parentElement : header,
      ...scroller.querySelectorAll('.ui-table__row[data-pinned="top"]'),
    ].filter((element): element is Element => !!element && element !== row);
    const coveredTo = Math.max(...covers.map((element) => element.getBoundingClientRect().bottom));
    return row.getBoundingClientRect().top >= coveredTo - 1;
  });
}

/** Focuses a cell low in the section's scroll area, scrolls on a little, then presses Arrow Up. */
async function sweepUp(page: Page, name: string) {
  const section = page.locator(`[data-lab-section="${name}"]`);
  const scroller = section.locator('.ui-table__scroll').first();
  await scroller.scrollIntoViewIfNeeded();
  await scroller.evaluate((element) => {
    element.scrollTop = 600;
  });
  const cells = scroller.locator(
    '.ui-table__body [role="row"]:not([data-pinned]) :is([role="gridcell"], [role="rowheader"])',
  );
  await expect(cells.nth(12)).toBeVisible();
  await cells.nth(12).click({ position: { x: 4, y: 4 } });
  await scroller.evaluate((element) => {
    element.scrollTop += 60;
  });
  const covered: number[] = [];
  for (let press = 0; press < 14; press += 1) {
    await page.keyboard.press('ArrowUp');
    // React Aria reveals the cell on the next frame, a measured row once it is measured.
    // oxlint-disable-next-line playwright/no-wait-for-timeout -- React Aria reveals the cell on the next frame and a measured row once measured; the check records each press, so it cannot poll
    await page.waitForTimeout(150);
    const isClear = await isFocusedRowClear(page);
    expect(isClear, name).not.toBe('focus left the table');
    if (isClear !== true) covered.push(press);
  }
  return covered;
}

test.describe('Table covered edges', () => {
  for (const name of [
    'Virtualized',
    'Virtualized groups and summary',
    'Virtualized measured rows',
    'Sticky header',
    'Pinned rows',
  ]) {
    test(`UIC-TABLE-7.2 keeps the focused row clear of the sticky header moving up: ${name}`, async ({
      page,
      lab,
    }) => {
      test.slow();
      await lab.open('table', { section: name });
      expect(await sweepUp(page, name)).toEqual([]);
    });
  }

  test('UIC-TABLE-7.2 publishes the heights the header and pinned rows cover', async ({
    page,
    lab,
  }) => {
    await lab.open('table', { section: 'Pinned rows' });
    const scroller = page.locator('[data-lab-section="Pinned rows"] .ui-table__scroll').first();
    const covered = await scroller.evaluate((element) => {
      const grid = element.querySelector('.ui-table__grid');
      const header = grid?.querySelector('.ui-table__header')?.getBoundingClientRect().height ?? 0;
      const pinned = [...(grid?.querySelectorAll('.ui-table__row[data-pinned="top"]') ?? [])];
      const rows = pinned.reduce((sum, row) => sum + row.getBoundingClientRect().height, 0);
      return {
        expected: Math.ceil(header + rows),
        published: element.style.getPropertyValue('--ui-table-covered-start'),
        padding: getComputedStyle(element).scrollPaddingTop,
      };
    });
    expect(covered.published).toBe(`${String(covered.expected)}px`);
    expect(covered.padding).toBe(`${String(covered.expected)}px`);
  });

  test.describe('on a touch screen', () => {
    test.use({ hasTouch: true });

    test('UIC-TABLE-4.2 resizes a static table column by dragging its resizer with a finger', async ({
      page,
      lab,
    }) => {
      await lab.open('table', { section: 'Resizing' });
      const header = page
        .locator('[data-lab="resize"]')
        .getByRole('columnheader', { name: /^Name/ });
      const resizer = header.locator('.ui-table__resizer');
      await resizer.scrollIntoViewIfNeeded();
      await expect(resizer).toHaveCSS('touch-action', 'none');
      const box = await resizer.boundingBox();
      if (!box) throw new Error('The Name column must draw a resizer');
      const before = (await header.boundingBox())?.width ?? 0;
      const y = box.y + box.height / 2;
      const session = await page.context().newCDPSession(page);
      const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x: number) =>
        session.send('Input.dispatchTouchEvent', {
          type,
          touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }],
        });
      const start = box.x + box.width / 2;
      await touch('touchStart', start);
      for (let step = 1; step <= 8; step += 1) await touch('touchMove', start + step * 6);
      await touch('touchEnd', start + 48);
      await expect
        .poll(async () => (await header.boundingBox())?.width ?? 0)
        .toBeGreaterThan(before + 30);
    });
  });
});

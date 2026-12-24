import type { Locator } from '@playwright/test';
import { expect } from './fixtures.js';
import { boxOf } from './rects.js';

/** Expects every handle and checkbox of `rows` before the row's content and centered on it. */
export async function expectControlsBeforeContent(rows: Locator) {
  const count = await rows.count();
  expect(count).toBeGreaterThan(0);
  let controls = 0;
  for (let index = 0; index < count; index += 1) {
    const row = rows.nth(index);
    const content = await boxOf(row.locator('.ui-list-row-content'));
    for (const control of await row
      .locator('.ui-list-view-item__checkbox, .ui-list-view-item__drag-handle')
      .all()) {
      const box = await boxOf(control);
      expect(box.x + box.width).toBeLessThanOrEqual(content.x);
      expect(Math.abs(box.y + box.height / 2 - content.y - content.height / 2)).toBeLessThanOrEqual(
        1,
      );
      controls += 1;
    }
  }
  expect(controls).toBeGreaterThan(0);
}

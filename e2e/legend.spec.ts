import { expect, labTest } from './fixtures.js';

const test = labTest('legend');

test.describe('Legend', () => {
  test('UIC-LEGEND-1.2 aligns marks, labels and values in rows and sets them side by side in a line', async ({
    page,
  }) => {
    const demo = page.locator('[data-lab-demo="layouts"]');
    const list = demo.getByRole('list', { name: 'Map layers' });
    const items = list.getByRole('listitem');
    await expect(items).toHaveCount(5);
    const labels = await list
      .locator('.ui-legend__label')
      .evaluateAll((all) => all.map((label) => label.getBoundingClientRect().left));
    expect(new Set(labels).size).toBe(1);
    const values = await list
      .locator('.ui-legend__value')
      .evaluateAll((all) => all.map((value) => Math.round(value.getBoundingClientRect().right)));
    expect(new Set(values).size).toBe(1);
    // The long label wraps and its mark stays level with its first line.
    const long = items.nth(4);
    const label = await long.locator('.ui-legend__label').boundingBox();
    const mark = await long.locator('.ui-legend__mark').boundingBox();
    expect(label && mark ? mark.y - label.y : -1).toBeLessThan(12);
    await demo.getByRole('radio', { name: 'line' }).click();
    await expect(list).toHaveAttribute('data-layout', 'line');
    const first = await items.nth(0).boundingBox();
    const second = await items.nth(1).boundingBox();
    expect(second?.y).toBe(first?.y);
    expect((second?.x ?? 0) - ((first?.x ?? 0) + (first?.width ?? 0))).toBe(12);
  });

  test('UIC-LEGEND-1.2 draws each mark in its color and full-width rows across the room', async ({
    page,
  }) => {
    const marks = page.locator('[data-lab-demo="marks"] .ui-legend__mark');
    const sizes = await marks.evaluateAll((all) =>
      all.map((mark) => {
        const box = mark.getBoundingClientRect();
        return [mark.getAttribute('data-mark'), Math.round(box.width), Math.round(box.height)];
      }),
    );
    expect(sizes.slice(0, 3)).toEqual([
      ['dot', 8, 8],
      ['square', 8, 8],
      ['line', 14, 2],
    ]);
    await expect(marks.nth(3).locator('svg')).toBeVisible();
    const full = page.locator('[data-lab-demo="full-width"]');
    const list = await full.getByRole('list').boundingBox();
    const room = await full.boundingBox();
    expect(list?.width).toBe(room?.width);
  });
});

import { requireDefined } from '../src/utils/require-defined.js';
import { cellSelector, expect, labTest, matrixCell } from './fixtures.js';
import { boxOf, viewportBoxes } from './rects.js';

const test = labTest('description-list');

test.describe('Description List lab', () => {
  test('UIC-DESCRIPTION-LIST-1.1 UIC-DESCRIPTION-LIST-1.3 aligns inline tracks and stacks values', async ({
    page,
  }) => {
    const inline = matrixCell(page, 'layout=inline columns=1').locator('.ui-description-list');
    await expect(inline).toHaveAttribute('data-layout', 'inline');
    const values = await viewportBoxes(inline.locator('.ui-description-list__value'));
    expect(new Set(values.map((box) => Math.round(box.left))).size).toBe(1);
    const labels = await viewportBoxes(inline.locator('.ui-description-list__label'));
    expect(labels[0]?.right ?? 0).toBeLessThan(values[0]?.left ?? 0);
    const secondary = inline.locator('.ui-description-list__secondary');
    expect((await secondary.boundingBox())?.x).toBe(values[0]?.left);
    for (const value of await inline.locator('.ui-description-list__value').all()) {
      expect(await value.evaluate((node) => node.scrollWidth <= node.clientWidth + 1)).toBe(true);
    }
    expect((await inline.boundingBox())?.width ?? 0).toBeLessThanOrEqual(420);

    const stacked = matrixCell(page, 'layout=stacked columns=1');
    const label = await stacked.locator('.ui-description-list__label').first().boundingBox();
    const value = await stacked.locator('.ui-description-list__value').first().boundingBox();
    expect(value?.y ?? 0).toBeGreaterThan(label?.y ?? 0);
    expect(Math.round(value?.x ?? 0)).toBe(Math.round(label?.x ?? 0));
    await expect(page.locator('dl').first()).toHaveCSS('font-size', '12px');
  });

  test('UIC-DESCRIPTION-LIST-1.3 keeps a stacked value by its label beside a taller neighbour', async ({
    page,
  }) => {
    const gaps = await matrixCell(page, 'layout=stacked columns=2')
      .locator('.ui-description-list__row')
      .evaluateAll((rows) =>
        rows.map((row) => {
          const label = row.querySelector('.ui-description-list__label');
          const value = row.querySelector('.ui-description-list__value');
          if (!label || !value) throw new Error('A row lacks its label or value');
          return value.getBoundingClientRect().top - label.getBoundingClientRect().bottom;
        }),
      );
    expect(gaps.length).toBeGreaterThan(2);
    expect(Math.max(...gaps)).toBeLessThanOrEqual(4.5);
  });

  test('UIC-DESCRIPTION-LIST-1.6 cuts a truncated value to one line and shows it whole on hover', async ({
    page,
    lab,
  }) => {
    await lab.open('description-list');
    const cell = matrixCell(page, 'layout=inline columns=2');
    const address = cell.locator('[data-lab-row="Address"] .ui-truncation-tooltip');
    await expect(address).toHaveCSS('text-overflow', 'ellipsis');
    expect(await address.evaluate((node) => node.scrollWidth > node.clientWidth)).toBe(true);
    const city = await cell.getByText('Lisbon', { exact: true }).boundingBox();
    expect((await address.boundingBox())?.height).toBe(city?.height);
    await address.hover();
    await expect(page.getByRole('tooltip')).toHaveText(
      'Rua Augusta 24, third floor, 1100-053 Lisbon, Portugal',
    );
  });

  test('UIC-DESCRIPTION-LIST-1.3 lays two columns out side by side and one on a narrow viewport', async ({
    page,
  }) => {
    const rows = page.locator(
      `${cellSelector('layout=inline columns=2')} .ui-description-list__row`,
    );
    let boxes = await viewportBoxes(rows);
    expect(Math.round(boxes[0]?.top ?? 0)).toBe(Math.round(boxes[1]?.top ?? 1));
    expect(boxes[1]?.left ?? 0).toBeGreaterThan(boxes[0]?.left ?? 0);
    await page.setViewportSize({ width: 600, height: 900 });
    boxes = await viewportBoxes(rows);
    expect(boxes[1]?.top ?? 0).toBeGreaterThan(boxes[0]?.top ?? 0);
    expect(Math.round(boxes[1]?.left ?? 0)).toBe(Math.round(boxes[0]?.left ?? 1));
  });

  test('UIC-DESCRIPTION-LIST-2.2 keeps native semantics and caller focus handlers', async ({
    page,
    lab,
  }) => {
    const demo = page.locator('[data-lab-focusable]');
    const log = demo.locator('[data-lab-log]');
    const created = demo.locator('[data-lab-row="Created"]');
    await created.focus();
    await page.keyboard.press('Enter');
    await expect(log).toHaveText('Selected Created');
    await page.keyboard.press('Tab');
    await expect(demo.locator('[data-lab-row="Updated"]')).toBeFocused();
    await demo.locator('[data-lab-row="Updated"]').click({ button: 'right' });
    await expect(log).toHaveText('Context menu on Updated');
    await expect(page.locator('[data-lab-section="Layouts and columns"] [tabindex]')).toHaveCount(
      0,
    );
    await lab.expectAccessible(
      '[data-lab-section="Focusable rows"], [data-lab-section="Layouts and columns"]',
    );
  });

  test('UIC-DESCRIPTION-LIST-1.3 UIC-DESCRIPTION-LIST-1.4 lays out wider columns and spanning rows', async ({
    page,
  }) => {
    for (const layout of ['inline', 'stacked'] as const) {
      const list = page.locator(
        `${cellSelector(`layout=${layout} columns=4`)} .ui-description-list`,
      );
      const rows = await viewportBoxes(list.locator('.ui-description-list__row'));
      const listBox = await boxOf(list);
      expect(new Set(rows.slice(0, 4).map((box) => Math.round(box.top))).size).toBe(1);
      const [single, pair, full] = [
        requireDefined(rows[0]),
        requireDefined(rows[4]),
        requireDefined(rows[5]),
      ];
      expect(pair.width).toBeGreaterThan(single.width * 1.8);
      expect(Math.round(full.width)).toBe(Math.round(listBox.width));
      expect(full.top).toBeGreaterThan(pair.top);
    }
    const three = matrixCell(page, 'layout=inline columns=3').locator('.ui-description-list');
    const rows = await viewportBoxes(three.locator('.ui-description-list__row'));
    expect(requireDefined(rows[3]).top).toBeGreaterThan(requireDefined(rows[0]).top);
  });

  test('UIC-DESCRIPTION-LIST-1.3 UIC-DESCRIPTION-LIST-1.4 keeps a nested list in its own layout', async ({
    page,
  }) => {
    for (const outer of ['inline', 'stacked'] as const) {
      for (const inner of ['inline', 'stacked'] as const) {
        const list = page.locator(
          `${cellSelector(`outer=${outer} inner=${inner}`)} [data-lab-inner]`,
        );
        const rows = list.locator(':scope > .ui-description-list__row');
        const boxes = await viewportBoxes(rows);
        const [carrier, crates, route] = boxes.map((box) => requireDefined(box));
        const listBox = await boxOf(list);
        // Two columns of rows, and a row spanning both.
        expect(Math.round(requireDefined(crates).top)).toBe(
          Math.round(requireDefined(carrier).top),
        );
        expect(requireDefined(crates).left).toBeGreaterThan(requireDefined(carrier).right - 1);
        expect(Math.round(requireDefined(route).width)).toBe(Math.round(listBox.width));
        const first = rows.first();
        const label = await boxOf(first.locator('.ui-description-list__label'));
        const value = await boxOf(first.locator('.ui-description-list__value'));
        const secondary = await boxOf(first.locator('.ui-description-list__secondary'));
        if (inner === 'inline') {
          expect(Math.round(value.y)).toBe(Math.round(label.y));
          expect(value.x).toBeGreaterThan(label.x + label.width - 1);
          expect(value.width).toBeGreaterThan(label.width);
        } else {
          expect(value.y).toBeGreaterThan(label.y);
          expect(Math.round(value.x)).toBe(Math.round(label.x));
        }
        expect(Math.round(secondary.x)).toBe(Math.round(value.x));
        expect(secondary.y).toBeGreaterThan(value.y);
      }
    }
    // Narrow viewports put every list, nested ones included, in one column.
    await page.setViewportSize({ width: 600, height: 900 });
    const rows = page.locator(
      `${cellSelector('outer=stacked inner=inline')} [data-lab-inner] > .ui-description-list__row`,
    );
    const boxes = await viewportBoxes(rows);
    expect(requireDefined(boxes[1]).top).toBeGreaterThan(requireDefined(boxes[0]).top);
  });

  test('UIC-DESCRIPTION-LIST-1.5 formats values for the provider locale', async ({ page }) => {
    const values = (locale: string) =>
      page.locator(`[data-lab-locale="${locale}"] .ui-description-list__value`);
    const expected = await page.evaluate(() => {
      const picked = new Date(2024, 8, 14);
      const shipped = new Date(2024, 8, 21);
      const date = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium' });
      return [
        '1,234.5',
        '€9.50',
        date.format(picked),
        'Apples, pears, and plums',
        new Intl.NumberFormat('en-US').formatRange(3, 7),
        date.formatRange(picked, shipped),
        new Intl.DateTimeFormat('en-US', { timeStyle: 'short' }).formatRange(
          new Date(2024, 8, 14, 18, 30),
          new Date(2024, 8, 14, 20),
        ),
      ];
    });
    await expect(values('en-US')).toHaveText(expected);
    // Dates and times write plain spaces, whatever the runtime writes (UIC-INTL-FORMAT-1.3).
    const texts = await values('en-US').allTextContents();
    expect(texts.join('')).not.toMatch(/[\u00a0\u2009\u202f]/);
    await expect(values('de-DE').first()).toHaveText('1.234,5');
    await expect(values('de-DE').nth(3)).toHaveText('Apples, pears und plums');
  });
});

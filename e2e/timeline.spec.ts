import { requireDefined } from '../src/utils/require-defined.js';
import { expect, labTest, matrixCell } from './fixtures.js';
import { boxOf, drag } from './rects.js';

const test = labTest('timeline');

/** A selected bar: whether its done part differs from the rest, and the label's contrast on it. */
function readDonePart(item: Element) {
  const done = item.querySelector('.ui-timeline__progress');
  const context = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  if (!done || !context) throw new Error('The bar has no done part to read');
  const paint = (color: string) => {
    context.fillStyle = color;
    context.fillRect(0, 0, 1, 1);
    return Array.from(context.getImageData(0, 0, 1, 1).data.subarray(0, 3));
  };
  const luminance = (color: string) => {
    const [red = 0, green = 0, blue = 0] = paint(color).map((channel) => {
      const part = channel / 255;
      return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  };
  const contrast = (one: string, other: string) => {
    const [dark = 0, light = 0] = [luminance(one), luminance(other)].sort((a, b) => a - b);
    return (light + 0.05) / (dark + 0.05);
  };
  const { color, backgroundColor } = getComputedStyle(item);
  const fill = getComputedStyle(done).backgroundColor;
  return { label: contrast(color, fill), rest: contrast(backgroundColor, fill) };
}

test.describe('Timeline lab', () => {
  test('UIC-TIMELINE-1.14 draws a long plan a chunk at a time as the reader scrolls', async ({
    page,
  }) => {
    const demo = page.locator('[data-lab-demo="long-plan"]');
    await demo.scrollIntoViewIfNeeded();
    const timeline = demo.getByRole('group', { name: 'Long plan' });
    const body = timeline.locator('.ui-timeline__body');
    // 405 rows: a few chunks draw, the others stand in, and the body keeps every row's height.
    expect(await timeline.locator('.ui-timeline__row').count()).toBeLessThan(200);
    await expect(body.locator('.ui-timeline__window').first()).toBeAttached();
    expect((await body.boundingBox())?.height).toBe(405 * 36);
    await expect(timeline.locator('.ui-timeline__list')).toContainText('Inspect 80');
    await expect(timeline.getByRole('group', { name: 'Inspect 80' })).toHaveCount(0);
    // Scrolling to the end draws the last rows and lets the first ones stand in again.
    await timeline
      .locator('.ui-timeline__viewport')
      .evaluate((viewport) => viewport.scrollTo({ top: viewport.scrollHeight }));
    await expect(timeline.getByRole('group', { name: 'Inspect 80' })).toBeVisible();
    await expect(timeline.getByRole('button', { name: /^Task 400\b/ })).toBeVisible();
    await expect(timeline.getByRole('group', { name: 'Survey 1' })).toHaveCount(0);
  });

  test('UIC-TIMELINE-1.14 keeps keyboard focus when a long plan row moves into an undrawn chunk', async ({
    page,
  }) => {
    const timeline = page.getByRole('group', { name: 'Long plan' });
    const survey = timeline.getByRole('button', { name: 'Survey', exact: true });
    await survey.press('Enter');
    const task = timeline.getByRole('button', { name: 'Task 90', exact: true });
    await task.focus();
    const body = timeline.locator('.ui-timeline__body');
    await expect(body).toHaveCSS('height', `${325 * 36}px`);
    await expect(timeline.getByRole('button', { name: 'Task 160', exact: true })).toHaveCount(0);
    await page.keyboard.press('F2');
    await expect(body).toHaveCSS('height', `${405 * 36}px`);
    await expect(task).toBeFocused();
  });

  test('UIC-TIMELINE-1.13 shows chosen row properties lined up with their headings', async ({
    page,
    lab,
  }) => {
    const demo = page.locator('[data-lab-demo="row-properties"]');
    const timeline = demo.getByRole('group', { name: 'Garden works' });
    await demo.scrollIntoViewIfNeeded();
    const headings = timeline.locator('.ui-timeline__row-heading');
    await expect(headings).toHaveText(['Duration', 'Depends on']);
    const label = (name: string) => timeline.locator('.ui-timeline__row-label', { hasText: name });
    await expect(label('Paths')).toContainText('5 days');
    await expect(label('Raised beds')).toContainText('2 items');
    await expect(label('Opening')).toContainText('Lay gravel');
    // Each value sits under its heading, in every row, and a long name gives way.
    const heading = await headings.first().boundingBox();
    for (const name of ['Raised beds', 'Paths', 'Opening']) {
      const value = await label(name).locator('[data-column="duration"]').boundingBox();
      expect(Math.abs((value?.x ?? 0) - (heading?.x ?? 0))).toBeLessThanOrEqual(1);
    }
    const name = label('Raised beds').locator('.ui-timeline__row-name');
    expect(await name.evaluate((node) => node.scrollWidth > node.clientWidth)).toBe(true);
    // The reader chooses the properties; their order stays the host's.
    await demo.getByText('Dependencies').click();
    await demo.getByText('Status').click();
    await expect(headings).toHaveText(['Duration', 'Status']);
    await expect(label('Paths')).toContainText('Open');
    // A move updates the values.
    await timeline.getByRole('button', { name: 'Lay gravel' }).focus();
    await page.keyboard.press('Shift+ArrowRight');
    await expect(label('Paths')).toContainText('6 days');
    await lab.expectAccessible('[data-lab-demo="row-properties"]');
  });

  test('UIC-TIMELINE-1.12 UIC-TIMELINE-2.5 reports item menu choices to the host', async ({
    page,
  }) => {
    const demo = page.locator('[data-lab-demo="task-menus"]');
    const item = demo.getByRole('button', { name: 'Dig beds' });
    await item.click({ button: 'right' });
    await page.getByRole('menuitem', { name: 'Edit' }).click();
    await expect(demo.locator('[data-lab-log="task-menus"]')).toHaveText(
      'Last action: edit Dig beds',
    );
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('UIC-TIMELINE-1.1 UIC-TIMELINE-1.3 UIC-TIMELINE-1.5 lays out every zoom level on the scale', async ({
    page,
  }) => {
    const cells = page.locator('table[data-lab-matrix="scale mode"] td[data-lab-cell]');
    expect(await cells.count()).toBe(2 * 4);
    const day = matrixCell(page, 'scale=day mode=fixed');
    await expect(day.locator('.ui-timeline')).toHaveAttribute('data-scale', 'day');
    const shopping = await day.getByRole('button', { name: 'Shopping' }).boundingBox();
    const stew = await day.getByRole('button', { name: 'Slow stew' }).boundingBox();
    expect(Math.round(shopping?.width ?? 0)).toBe(5 * 32);
    expect(Math.round(stew?.width ?? 0)).toBe(14 * 32);
    await expect(day.locator('[data-tier="major"] .ui-timeline__scale-cell')).toHaveText([
      'March 2026',
    ]);
    const quarter = matrixCell(page, 'scale=quarter mode=fixed');
    await expect(quarter.locator('[data-tier="minor"] .ui-timeline__scale-cell')).toHaveText([
      'Q1',
      'Q2',
      'Q3',
      'Q4',
    ]);
    const progress = day
      .getByRole('button', { name: 'Chopping' })
      .locator('.ui-timeline__progress');
    expect(Math.round((await progress.boundingBox())?.width ?? 0)).toBe(5 * 16 - 1);
  });

  test('UIC-TIMELINE-1.7 UIC-TIMELINE-1.8 UIC-TIMELINE-4.2 draws connectors, today and descriptions', async ({
    page,
  }) => {
    const plan = page.locator('[data-lab-demo="plan"]');
    await expect(plan.locator('.ui-timeline__connector')).toHaveCount(9);
    await expect(plan.locator('.ui-timeline__connector[data-conflict]')).toHaveCount(1);
    const today = await plan.locator('.ui-timeline__today').boundingBox();
    const quotes = await plan.getByRole('button', { name: 'Collect quotes' }).boundingBox();
    expect(requireDefined(today).x).toBeGreaterThan(
      requireDefined(quotes).x + requireDefined(quotes).width,
    );
    const rewire = plan.getByRole('button', { name: 'Rewire' });
    await expect(rewire).toHaveAttribute('data-conflict', 'true');
    await expect(rewire).toHaveAccessibleDescription(
      'Mar 19, 2026 to Mar 27, 2026. 50% complete. Depends on Strip kitchen. Starts before an item it depends on ends. Arrow keys move it; Shift and arrow keys change its end',
    );
    await expect(plan.getByRole('group', { name: 'Electrical' })).toContainText('Rewire');
  });

  test('UIC-TIMELINE-2.1 moves and resizes a bar by dragging', async ({ page }) => {
    const plan = page.locator('[data-lab-demo="plan"]');
    const bar = plan.getByRole('button', { name: 'Strip kitchen' });
    await bar.scrollIntoViewIfNeeded();
    const box = await boxOf(bar);
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 35, box.y + box.height / 2, { steps: 5 });
    await expect(bar).toHaveAttribute('data-dragging', 'true');
    await page.mouse.up();
    await expect(plan.locator('[data-lab-demo="last-change"]')).toHaveText(
      'Last change: Strip kitchen: Mar 18, 2026 to Mar 22, 2026',
    );
    await expect(bar).not.toHaveAttribute('data-dragging');
    await expect(plan.locator('[data-lab-demo="selection"]')).toHaveText('Selected: 0');
    const moved = await boxOf(bar);
    expect(Math.round(moved.x - box.x)).toBe(32);
    await drag(
      page,
      { x: moved.x + moved.width - 2, y: moved.y + moved.height / 2 },
      { x: moved.x + moved.width + 30, y: moved.y + moved.height / 2 },
      5,
    );
    await expect(plan.locator('[data-lab-demo="last-change"]')).toHaveText(
      'Last change: Strip kitchen: Mar 18, 2026 to Mar 24, 2026',
    );
  });

  test('UIC-TIMELINE-2.1 gives up a drag when the host reschedules its bar', async ({ page }) => {
    const plan = page.locator('[data-lab-demo="plan"]');
    const lastChange = plan.locator('[data-lab-demo="last-change"]');
    const bar = plan.getByRole('button', { name: 'Strip kitchen' });
    await bar.scrollIntoViewIfNeeded();
    const box = await boxOf(bar);
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 35, box.y + box.height / 2, { steps: 5 });
    await expect(bar).toHaveAttribute('data-dragging', 'true');
    await plan.getByRole('button', { name: 'Postpone demolition' }).press('Space');
    await expect(bar).not.toHaveAttribute('data-dragging');
    await page.mouse.up();
    await expect(lastChange).toHaveText('Last change: None yet');
    await expect(bar).toHaveAccessibleDescription(/Mar 30, 2026.*Apr 3, 2026/);
    await bar.focus();
    await page.keyboard.press('ArrowRight');
    await expect(lastChange).toHaveText('Last change: Strip kitchen: Apr 6, 2026 to Apr 10, 2026');
  });

  test('UIC-TIMELINE-2.1 gives up a drag when the host limits the date range', async ({ page }) => {
    const plan = page.locator('[data-lab-demo="plan"]');
    const bar = plan.getByRole('button', { name: 'Strip kitchen' });
    await bar.scrollIntoViewIfNeeded();
    const box = await boxOf(bar);
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 35, box.y + box.height / 2, { steps: 5 });
    await expect(bar).toHaveAttribute('data-dragging', 'true');
    await plan.getByRole('button', { name: 'Show March only' }).press('Space');
    await expect(bar).not.toHaveAttribute('data-dragging');
    await page.mouse.up();
    await expect(plan.locator('[data-lab-demo="last-change"]')).toHaveText('Last change: None yet');
    await expect(bar).toHaveAccessibleDescription(/Mar 16, 2026.*Mar 20, 2026/);
    await expect(bar).toHaveAttribute('aria-pressed', 'false');
    await bar.press('Enter');
    await expect(bar).toHaveAttribute('aria-pressed', 'true');
  });

  for (const stylesheet of ['reference', 'shadcn'] as const) {
    for (const theme of ['light', 'dark'] as const) {
      test(`UIC-TIMELINE-2.4 shows the progress of a selected bar under a readable label (${stylesheet}, ${theme})`, async ({
        page,
        lab,
      }) => {
        await lab.open('timeline', { stylesheet, theme, section: 'States' });
        const bar = matrixCell(page, 'state=selected').locator('[data-kind="bar"]', {
          has: page.locator('.ui-timeline__progress'),
        });
        const selected = bar.and(page.locator('[data-selected]'));
        await expect(selected).toHaveCount(1);
        // The lab's bars take one tone each; the attribute is all a tone draws from.
        for (const tone of ['neutral', 'info', 'success', 'warning', 'danger']) {
          await selected.evaluate((node, value) => node.setAttribute('data-tone', value), tone);
          const { label, rest } = await selected.evaluate(readDonePart);
          expect(label, `${tone} label`).toBeGreaterThanOrEqual(4.5);
          expect(rest, `${tone} done part`).toBeGreaterThan(1.2);
        }
      });
    }
  }

  test('UIC-TIMELINE-2.4 shows one selected item after switching to single selection', async ({
    page,
    lab,
  }) => {
    const plan = page.locator('[data-lab-demo="plan"]');
    const strip = plan.getByRole('button', { name: 'Strip kitchen' });
    const measure = plan.getByRole('button', { name: 'Measure rooms' });
    await measure.focus();
    await page.keyboard.press('Enter');
    await strip.focus();
    await page.keyboard.press('Enter');
    await expect(plan.locator('[data-lab-demo="selection"]')).toHaveText('Selected: 2');
    await plan.getByRole('button', { name: 'Select one at a time' }).click();
    await expect(measure).toHaveAttribute('aria-pressed', 'true');
    await expect(strip).toHaveAttribute('aria-pressed', 'false');
    await strip.focus();
    await page.keyboard.press('Enter');
    await expect(plan.locator('[data-lab-demo="selection"]')).toHaveText('Selected: 1');
    await expect(measure).toHaveAttribute('aria-pressed', 'false');
    await expect(strip).toHaveAttribute('aria-pressed', 'true');
    await lab.expectAccessible();
  });

  for (const direction of ['ltr', 'rtl'] as const) {
    test(`UIC-TIMELINE-1.2 keeps the bars under their dates at the range ends (${direction})`, async ({
      page,
    }) => {
      const cell = page.locator(`[data-lab-demo="edges-${direction}"]`);
      await cell.scrollIntoViewIfNeeded();
      await expect(cell.getByRole('button', { name: 'Spring picnic' })).toHaveCount(0);
      const body = cell.locator('.ui-timeline__body');
      const header = cell.locator('.ui-timeline__header');
      const shopping = cell.getByRole('button', { name: 'Shopping' });
      const offset = async () => (await boxOf(shopping)).x - (await boxOf(header)).x;
      const before = await offset();
      const scrolled = () => body.evaluate((element) => element.scrollLeft);
      await cell.getByRole('button', { name: 'Defrost' }).focus();
      for (const key of ['Tab', 'Tab', 'Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab']) {
        await page.keyboard.press(key);
        expect(await scrolled()).toBe(0);
      }
      await cell.getByRole('button', { name: 'Pickling' }).focus();
      await cell.getByRole('button', { name: 'Tasting' }).focus();
      expect(await scrolled()).toBe(0);
      expect(await offset()).toBe(before);
      // Defrost starts before March, so it is cut where the range starts.
      const first = await boxOf(cell.locator('.ui-timeline__scale-cell').first());
      const defrost = await boxOf(cell.getByRole('button', { name: 'Defrost' }));
      const edge = (box: { x: number; width: number }) =>
        direction === 'ltr' ? box.x : box.x + box.width;
      expect(Math.abs(edge(defrost) - edge(first))).toBeLessThanOrEqual(1);
    });
  }

  test('UIC-TIMELINE-2.2 leaves arrow keys with Control or Alt alone', async ({ page }) => {
    const plan = page.locator('[data-lab-demo="plan"]');
    const lastChange = plan.locator('[data-lab-demo="last-change"]');
    await plan.getByRole('button', { name: 'Strip kitchen' }).focus();
    for (const chord of ['Control+ArrowRight', 'Alt+ArrowLeft', 'Control+Shift+ArrowRight']) {
      await page.keyboard.press(chord);
    }
    await expect(lastChange).toHaveText('Last change: None yet');
    await page.keyboard.press('Shift+ArrowRight');
    await expect(lastChange).toHaveText('Last change: Strip kitchen: Mar 16, 2026 to Mar 27, 2026');
  });

  for (const away of ['table', 'collapse'] as const) {
    test(`UIC-TIMELINE-2.1 drops a drag whose bar leaves the chart (${away})`, async ({ page }) => {
      const plan = page.locator('[data-lab-demo="plan"]');
      const lastChange = plan.locator('[data-lab-demo="last-change"]');
      const bar = plan.getByRole('button', { name: 'Strip kitchen' });
      await bar.scrollIntoViewIfNeeded();
      const box = await boxOf(bar);
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width / 2 + 35, box.y + box.height / 2, { steps: 5 });
      await expect(bar).toHaveAttribute('data-dragging', 'true');
      const group = plan.getByRole('button', { name: 'Build', exact: true });
      if (away === 'table') {
        await plan.getByRole('radio', { name: 'Table' }).press('Space');
        await expect(plan.locator('.ui-timeline')).toHaveAttribute('data-view', 'table');
      } else {
        await group.press('Enter');
      }
      await expect(bar).toHaveCount(0);
      await page.mouse.up();
      if (away === 'table') await plan.getByRole('radio', { name: 'Chart' }).press('Space');
      else await group.press('Enter');
      await expect(bar).not.toHaveAttribute('data-dragging');
      await bar.scrollIntoViewIfNeeded();
      expect(Math.round((await boxOf(bar)).width)).toBe(Math.round(box.width));
      await expect(lastChange).toHaveText('Last change: None yet');
      await bar.focus();
      await page.keyboard.press('ArrowRight');
      await expect(lastChange).toHaveText(
        'Last change: Strip kitchen: Mar 23, 2026 to Mar 27, 2026',
      );
    });
  }

  test('UIC-TIMELINE-1.2 UIC-TIMELINE-2.1 UIC-TIMELINE-2.2 stops at the end of the supported range', async ({
    page,
  }) => {
    const end = page.locator('[data-lab-demo="range-end"]');
    const wrap = end.getByRole('button', { name: /^Wrap-up/ });
    await expect(end.getByRole('button', { name: /^Last day/ })).toBeVisible();
    await expect(end.getByRole('button', { name: /^Past the range/ })).toHaveCount(0);
    const body = await end.locator('.ui-timeline__scale-cell').last().boundingBox();
    const before = await boxOf(wrap);
    expect(Math.round(before.width)).toBe(3 * 32);
    await wrap.focus();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Shift+ArrowRight');
    await expect(end.getByRole('status')).toHaveText('1');
    const moved = await boxOf(wrap);
    expect(Math.round(moved.x - before.x)).toBe(32);
    expect(Math.round(moved.width)).toBe(3 * 32);
    // The bar now ends with the last day, a full day wide at the end of the scale.
    expect(Math.round(moved.x + moved.width)).toBe(Math.round((body?.x ?? 0) + (body?.width ?? 0)));
    await drag(
      page,
      { x: moved.x + moved.width / 2, y: moved.y + moved.height / 2 },
      { x: moved.x + moved.width / 2 + 5 * 32, y: moved.y + moved.height / 2 },
      5,
    );
    expect((await boxOf(wrap)).x).toBeCloseTo(moved.x, 0);
    await expect(end.getByRole('status')).toHaveText('1');
  });

  test('UIC-TIMELINE-1.3 keeps the five-year day scale through selection changes', async ({
    page,
  }) => {
    const demo = page.locator('[data-lab-demo="long-range"]');
    await demo.getByRole('button', { name: 'Show five-year plan' }).click();
    await expect(demo.locator('.ui-timeline__gridline')).toHaveCount(1826);
    const bar = demo.getByRole('button', { name: 'Shopping' });
    const formats = await bar.evaluate(async (element) => {
      const prototype = Intl.DateTimeFormat.prototype;
      const descriptor = Object.getOwnPropertyDescriptor(prototype, 'format');
      const getFormat = descriptor?.get;
      if (!descriptor || !getFormat || !(element instanceof HTMLButtonElement)) {
        throw new Error('The date formatter or timeline button is unavailable');
      }
      let calls = 0;
      Object.defineProperty(prototype, 'format', {
        ...descriptor,
        get(this: Intl.DateTimeFormat) {
          // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the original getter of this property, called on its own kind of object, returns its documented type
          const format = getFormat.call(this) as Intl.DateTimeFormat['format'];
          return (date?: number | Date) => {
            const options = this.resolvedOptions();
            if (!options.dateStyle && options.timeZone === 'UTC') calls += 1;
            return format(date);
          };
        },
      });
      try {
        element.click();
        await new Promise((resolve) => {
          requestAnimationFrame(() => requestAnimationFrame(resolve));
        });
        return calls;
      } finally {
        Object.defineProperty(prototype, 'format', descriptor);
      }
    });
    await expect(bar).toHaveAttribute('aria-pressed', 'true');
    expect(formats).toBe(0);
  });

  test('UIC-TIMELINE-2.2 UIC-TIMELINE-2.4 edits by keyboard and selects items', async ({
    page,
  }) => {
    const plan = page.locator('[data-lab-demo="plan"]');
    const rewire = plan.getByRole('button', { name: 'Rewire' });
    await rewire.focus();
    await page.keyboard.press('ArrowRight');
    await expect(plan.locator('[data-lab-demo="last-change"]')).toHaveText(
      'Last change: Rewire: Mar 26, 2026 to Apr 3, 2026',
    );
    await expect(rewire).not.toHaveAttribute('data-conflict');
    await page.keyboard.press('Shift+ArrowLeft');
    await expect(plan.locator('[data-lab-demo="last-change"]')).toHaveText(
      'Last change: Rewire: Mar 26, 2026 to Mar 27, 2026',
    );
    await expect(rewire).toBeFocused();
    await page.keyboard.press('Enter');
    await plan.getByRole('button', { name: 'Paint walls' }).click();
    await expect(plan.locator('[data-lab-demo="selection"]')).toHaveText('Selected: 2');
    await expect(rewire).toHaveAttribute('data-selected', 'true');
  });

  test('UIC-TIMELINE-1.4 UIC-TIMELINE-1.9 collapses groups and keeps the scale and names pinned', async ({
    page,
  }) => {
    const plan = page.locator('[data-lab-demo="plan"]');
    await plan.getByRole('radio', { name: 'Day' }).click();
    await expect(plan.locator('.ui-timeline')).toHaveAttribute('data-scale', 'day');
    const viewport = plan.locator('.ui-timeline__viewport');
    const header = plan.locator('.ui-timeline__header');
    const list = plan.locator('.ui-timeline__list');
    const before = {
      header: await boxOf(header),
      list: await boxOf(list),
    };
    await viewport.evaluate((node) => node.scrollTo({ left: 600, top: 120 }));
    await expect.poll(() => viewport.evaluate((node) => node.scrollTop)).toBeGreaterThan(0);
    const after = {
      header: await boxOf(header),
      list: await boxOf(list),
    };
    expect(after.header.y).toBeCloseTo(before.header.y, 0);
    expect(after.list.x).toBeCloseTo(before.list.x, 0);
    await viewport.evaluate((node) => node.scrollTo({ left: 0, top: 0 }));
    await expect(plan.locator('.ui-timeline__row')).toHaveCount(11);
    await plan.getByRole('button', { name: 'Build', exact: true }).click();
    await expect(plan.locator('.ui-timeline__row')).toHaveCount(7);
    await expect(plan.getByRole('button', { name: 'Rewire' })).toHaveCount(0);
    await expect(plan.locator('.ui-timeline__connector')).toHaveCount(3);
  });

  test('UIC-TIMELINE-3.1 UIC-TIMELINE-4.1 switches to the table view', async ({ page, lab }) => {
    const plan = page.locator('[data-lab-demo="plan"]');
    await plan.getByRole('radio', { name: 'Table' }).click();
    await expect(plan.locator('.ui-timeline')).toHaveAttribute('data-view', 'table');
    const table = plan.getByRole('grid', { name: 'Kitchen renovation' });
    await expect(table.getByRole('rowheader')).toHaveCount(9);
    await expect(table.getByRole('row').nth(1)).toContainText('Measure rooms');
    await expect(table.getByRole('row').nth(1)).toContainText('100%');
    await table.getByRole('row').nth(2).locator('.ui-table__checkbox').click();
    await expect(plan.locator('[data-lab-demo="selection"]')).toHaveText('Selected: 1');
    await lab.expectAccessible('[data-lab-demo="plan"]');
  });

  test('UIC-TIMELINE-3.1 offers Retry when the table cannot be downloaded', async ({
    page,
    lab,
  }) => {
    const plan = page.locator('[data-lab-demo="plan"]');
    await page.route('**/chunks/**', (route) => route.abort());
    await plan.getByRole('radio', { name: 'Table' }).click();
    await expect(plan.getByRole('alert')).toBeVisible();
    await expect(plan.locator('.ui-timeline')).not.toHaveAttribute('aria-busy');
    // The browser logs the download the test refused.
    lab.errors.length = 0;
    await page.unroute('**/chunks/**');
    await plan.getByRole('button', { name: 'Retry' }).press('Enter');
    await expect(plan.getByRole('grid', { name: 'Kitchen renovation' })).toBeVisible();
    await expect(plan.locator('.ui-timeline__table :focus')).toHaveCount(1);
  });

  test('UIC-TIMELINE-1.11 UIC-TIMELINE-2.2 runs time from the right edge in a right-to-left locale', async ({
    page,
    lab,
  }) => {
    const demo = page.locator('[data-lab-demo="rtl"]');
    const list = await boxOf(demo.locator('.ui-timeline__list'));
    const shopping = demo.getByRole('button', { name: 'Shopping' });
    const chopping = demo.getByRole('button', { name: 'Chopping' });
    const before = await boxOf(chopping);
    const first = await boxOf(shopping);
    expect(list.x).toBeGreaterThan(before.x + before.width);
    expect(first.x).toBeGreaterThan(before.x);
    await chopping.focus();
    await page.keyboard.press('ArrowLeft');
    await expect.poll(async () => (await chopping.boundingBox())?.x).toBeLessThan(before.x);
    await lab.expectAccessible('[data-lab-demo="rtl"]');
  });
});

for (const scale of [1.5, 0.5]) {
  test(`UIC-TIMELINE-2.1 keeps a dragged bar under the pointer inside scale(${scale})`, async ({
    page,
  }) => {
    const plan = page.locator('[data-lab-demo="plan"]');
    await plan.evaluate((node, factor) => {
      Object.assign(node.style, { transform: `scale(${factor})`, transformOrigin: '0 0' });
    }, scale);
    const bar = plan.getByRole('button', { name: 'Strip kitchen' });
    await bar.scrollIntoViewIfNeeded();
    const box = await boxOf(bar);
    await drag(
      page,
      { x: box.x + box.width / 2, y: box.y + box.height / 2 },
      { x: box.x + box.width / 2 + 35 * scale, y: box.y + box.height / 2 },
      5,
    );
    await expect(plan.locator('[data-lab-demo="last-change"]')).toHaveText(
      'Last change: Strip kitchen: Mar 18, 2026 to Mar 22, 2026',
    );
    const moved = await boxOf(bar);
    expect(Math.abs(moved.x - box.x - 32 * scale)).toBeLessThanOrEqual(1);
  });
}

test.describe('Timeline lab on a touch screen', () => {
  test.use({ hasTouch: true });

  test('UIC-HOOKS-3.2 UIC-TIMELINE-2.2 scrolls the page by a swipe that starts on an editable bar', async ({
    page,
  }) => {
    const bar = page.locator('.ui-timeline__item[data-kind="bar"]:not([data-readonly])').first();
    await bar.evaluate((element) => element.scrollIntoView({ block: 'center' }));
    const box = await boxOf(bar);
    const placed = await bar.evaluate((element: HTMLElement) => element.style.cssText);
    const scrolled = await page.evaluate(() => window.scrollY);
    const session = await page.context().newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', travel = 0) =>
      session.send('Input.dispatchTouchEvent', {
        type,
        touchPoints:
          type === 'touchEnd'
            ? []
            : [{ x: box.x + box.width / 2, y: box.y + box.height / 2 - travel, id: 1 }],
      });
    await touch('touchStart');
    for (let step = 1; step <= 10; step += 1) await touch('touchMove', step * 16);
    await touch('touchEnd');
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(scrolled + 50);
    expect(await bar.evaluate((element: HTMLElement) => element.style.cssText)).toBe(placed);
  });
});

test('UIC-TIMELINE-1.6 draws a milestone’s label before it at the end of the range', async ({
  page,
  lab,
}) => {
  await lab.open('timeline', { section: 'End of the range' });
  const milestone = page.getByRole('button', { name: 'Last day' });
  const label = milestone.locator('.ui-timeline__item-label');
  await expect(label).toHaveAttribute('data-side', 'start');
  const [diamond, text] = [await boxOf(milestone), await boxOf(label)];
  expect(text.x + text.width).toBeLessThanOrEqual(diamond.x);
});

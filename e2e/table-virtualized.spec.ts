import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures.js';
import { boxOf, viewportBox, viewportBoxes } from './rects.js';

const section = (page: Page, name: string) => page.locator(`[data-lab="${name}"]`);

async function scrollTo(root: Locator, top: number | 'end') {
  await root
    .locator('.ui-table__scroll')
    .evaluate((node, to) => node.scrollTo({ top: to === 'end' ? node.scrollHeight : to }), top);
}

test.describe('Virtualized table layout', () => {
  test('UIC-TABLE-8.7 UIC-TABLE-7.3 lowers the column headers and rows below the group row', async ({
    page,
    lab,
  }) => {
    await lab.open('table', { section: 'Virtualized groups and summary' });
    const root = section(page, 'virtualized-groups');
    const grid = root.getByRole('grid', { name: 'Readings, virtualized' });
    const group = await boxOf(grid.getByRole('columnheader', { name: 'Range' }));
    const low = await boxOf(grid.getByRole('columnheader', { name: /^Low/ }));
    const high = await boxOf(grid.getByRole('columnheader', { name: /^High/ }));
    const first = await boxOf(grid.getByRole('row', { name: /Reading 1\b/ }).first());
    expect(group.height).toBe(36);
    expect(low.y).toBeCloseTo(group.y + 36, 0);
    expect(low.x).toBeCloseTo(group.x, 0);
    expect(high.x + high.width).toBeCloseTo(group.x + group.width, 0);
    expect(first.y).toBeCloseTo(low.y + 36, 0);
  });

  test('UIC-TABLE-12.1 UIC-TABLE-7.3 keeps the summary in the document and under its columns', async ({
    page,
    lab,
  }) => {
    await lab.open('table', { section: 'Virtualized groups and summary' });
    const root = section(page, 'virtualized-groups');
    const grid = root.getByRole('grid', { name: 'Readings, virtualized' });
    const summary = grid.getByRole('row', { name: 'Summary' });
    await expect(summary).toHaveCount(1);
    await expect(summary).not.toBeInViewport();
    await expect(summary.locator('.ui-table__footer-cell')).toHaveText([
      '',
      '2000 readings',
      '',
      '0',
      '99',
    ]);
    await scrollTo(root, 20_000);
    await expect(summary).toHaveCount(1);
    await scrollTo(root, 'end');
    await root.scrollIntoViewIfNeeded();
    await expect(grid.getByRole('rowheader', { name: 'Reading 2000' })).toBeInViewport();
    await expect(summary).toBeInViewport();
    const last = await boxOf(grid.getByRole('row', { name: /Reading 2000/ }));
    const footer = await boxOf(summary);
    expect(footer.y).toBeCloseTo(last.y + last.height, 0);
    const name = await boxOf(grid.getByRole('columnheader', { name: /^Name/ }));
    const total = await boxOf(summary.locator('.ui-table__footer-cell').nth(1));
    expect(total.x).toBeCloseTo(name.x, 0);
    expect(total.width).toBeCloseTo(name.width, 0);
  });

  test('UIC-TABLE-2.8 opens a filter of 2,000 values folded, with focus in its search', async ({
    page,
    lab,
  }) => {
    await lab.open('table', { section: 'Virtualized groups and summary' });
    const root = section(page, 'virtualized-groups');
    const button = root.getByRole('button', { name: 'Filter name' });
    await button.click();
    const dialog = page.getByRole('dialog', { name: 'Filter name' });
    const search = dialog.getByRole('searchbox', { name: 'Filter name' });
    await expect(search).toBeFocused();
    await expect(dialog.getByRole('checkbox')).toHaveCount(10);
    await search.fill('2000');
    await dialog.getByText('Reading 2000', { exact: true }).click();
    await expect(root.locator('.ui-table__body [role="row"]')).toHaveCount(1);
    await lab.expectAccessible('[role="dialog"]');
    await page.keyboard.press('Escape');
    await expect(button).toBeFocused();
  });

  test('UIC-TABLE-12.1 UIC-TABLE-4.1 moves the summary cells with a resized column', async ({
    page,
    lab,
  }) => {
    await lab.open('table', { section: 'Virtualized groups and summary' });
    const root = section(page, 'virtualized-groups');
    const grid = root.getByRole('grid', { name: 'Readings, virtualized' });
    const header = grid.getByRole('columnheader', { name: /^Name/ });
    await header.focus();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    for (let step = 0; step < 4; step += 1) await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    await scrollTo(root, 'end');
    const summary = grid.getByRole('row', { name: 'Summary' });
    await expect(summary).toBeInViewport();
    const name = await boxOf(header);
    const site = await boxOf(grid.getByRole('columnheader', { name: /^Site/ }));
    const cells = summary.locator('.ui-table__footer-cell');
    expect((await boxOf(cells.nth(1))).width).toBeCloseTo(name.width, 0);
    expect((await boxOf(cells.nth(2))).x).toBeCloseTo(site.x, 0);
  });

  test('UIC-TABLE-12.1 UIC-TABLE-7.3 reaches the summary and the first row from the keyboard', async ({
    page,
    lab,
  }) => {
    await lab.open('table', { section: 'Virtualized groups and summary' });
    const root = section(page, 'virtualized-groups');
    const grid = root.getByRole('grid', { name: 'Readings, virtualized' });
    await grid.getByRole('rowheader', { name: 'Reading 2', exact: true }).click();
    await page.keyboard.press('Control+End');
    const summary = grid.getByRole('row', { name: 'Summary' });
    await expect(summary.locator(':focus')).toHaveCount(1);
    await expect(summary).toBeInViewport();
    await page.keyboard.press('Control+Home');
    await expect(grid.getByRole('row', { name: /Reading 1\b/ }).first()).toBeInViewport();
    await page.keyboard.press('ArrowDown');
    await expect(grid.getByRole('row', { name: /Reading 2\b/ }).first()).toBeInViewport();
  });

  test('UIC-TABLE-12.1 shows keyboard focus on a cell of the summary', async ({ page, lab }) => {
    await lab.open('table', { section: 'Virtualized groups and summary' });
    const grid = section(page, 'virtualized-groups').getByRole('grid', {
      name: 'Readings, virtualized',
    });
    await grid.getByRole('rowheader', { name: 'Reading 2', exact: true }).click();
    await page.keyboard.press('Control+End');
    const summary = grid.getByRole('row', { name: 'Summary' });
    await expect(summary.locator(':focus')).toHaveCount(1);
    await page.keyboard.press('ArrowLeft');
    const cell = summary.locator('.ui-table__footer-cell:focus-visible');
    await expect(cell).toHaveCSS('outline-style', 'solid');
    await expect(cell).toHaveCSS('outline-width', '2px');
    await expect(cell).toHaveCSS('outline-offset', '-2px');
    // The ring is drawn inside the cell, so all of it shows once the cell ends inside the scroll area.
    const ringed = await boxOf(cell);
    const row = await boxOf(grid.getByRole('row').nth(-2));
    const area = await boxOf(section(page, 'virtualized-groups').locator('.ui-table__scroll'));
    expect(ringed.height).toBe(row.height);
    expect(ringed.y + ringed.height).toBeLessThanOrEqual(area.y + area.height);
  });

  test('UIC-TABLE-12.1 centres the name of a column group in its cell', async ({ page, lab }) => {
    await lab.open('table', { section: 'Virtualized measured rows' });
    const group = page.locator('.ui-table__column-group:not([data-ungrouped])').first();
    const offset = await group.evaluate((cell) => {
      const range = document.createRange();
      range.selectNodeContents(cell);
      const text = range.getBoundingClientRect();
      const box = cell.getBoundingClientRect();
      return text.top + text.height / 2 - (box.top + box.height / 2);
    });
    expect(Math.abs(offset)).toBeLessThan(1.5);
  });

  test('UIC-TABLE-2.1 UIC-TABLE-12.1 sorts and keeps the summary of every row', async ({
    page,
    lab,
  }) => {
    await lab.open('table', { section: 'Virtualized groups and summary' });
    const root = section(page, 'virtualized-groups');
    const grid = root.getByRole('grid', { name: 'Readings, virtualized' });
    await grid.getByRole('columnheader', { name: /^High/ }).click();
    await grid.getByRole('columnheader', { name: /^High/ }).click();
    await expect(grid.getByRole('columnheader', { name: /^High/ })).toHaveAttribute(
      'aria-sort',
      'descending',
    );
    await expect(
      grid.getByRole('row', { name: 'Summary' }).locator('.ui-table__footer-cell').nth(1),
    ).toHaveText('2000 readings');
  });
});

/** The rendered body rows' tops and heights, in order, relative to the scroll area. */
async function rowBoxes(root: Locator) {
  return root.locator('.ui-table__scroll').evaluate((scroll) => {
    const top = scroll.getBoundingClientRect().top;
    return [...scroll.querySelectorAll('.ui-table__body [role="row"]')]
      .map((row) => {
        const box = row.parentElement?.getBoundingClientRect() ?? row.getBoundingClientRect();
        return { name: row.textContent, top: box.top - top, height: box.height };
      })
      .sort((a, b) => a.top - b.top);
  });
}

function expectStacked(rows: { top: number; height: number }[]) {
  expect(rows.length).toBeGreaterThan(3);
  for (const [index, row] of rows.entries()) {
    const next = rows[index + 1];
    if (next) expect(next.top).toBeCloseTo(row.top + row.height, 0);
  }
}

const notesRow = (root: Locator, name: string) => root.getByRole('row', { name, exact: true });

test.describe('Virtualized measured rows', () => {
  test('UIC-TABLE-7.5 gives wrapped rows their height and stacks rows without gaps', async ({
    page,
    lab,
  }) => {
    await lab.open('table', { section: 'Virtualized measured rows' });
    const root = section(page, 'virtualized-measured');
    await expect(root.locator('.ui-table')).toHaveAttribute('data-measured-rows', 'true');
    const one = await boxOf(notesRow(root, 'Note 1'));
    const three = await boxOf(notesRow(root, 'Note 3'));
    expect(three.height).toBeGreaterThan(one.height);
    expectStacked(await rowBoxes(root));
    for (const top of [4000, 15_000, 'end'] as const) {
      await scrollTo(root, top);
      await expect.poll(async () => (await rowBoxes(root)).length).toBeGreaterThan(3);
      expectStacked(await rowBoxes(root));
    }
    await expect(notesRow(root, 'Note 1000')).toBeVisible();
    const last = await boxOf(notesRow(root, 'Note 1000'));
    const summary = await boxOf(root.getByRole('row', { name: 'Summary' }));
    expect(summary.y).toBeCloseTo(last.y + last.height, 0);
  });

  test('UIC-TABLE-7.5 UIC-TABLE-9.2 measures an opened detail row', async ({ page, lab }) => {
    await lab.open('table', { section: 'Virtualized measured rows' });
    const root = section(page, 'virtualized-measured');
    await root.getByRole('button', { name: 'Expand Note 2' }).click();
    const detail = root.getByText(/^Note 2 details/);
    await expect(detail).toBeVisible();
    const rows = await rowBoxes(root);
    expectStacked(rows);
    const opened = rows.find((row) => row.name?.startsWith('Note 2 details'));
    expect(opened?.height).toBeGreaterThan(40);
  });

  test('UIC-TABLE-7.5 measures rows again after a resize and new content', async ({
    page,
    lab,
  }) => {
    await lab.open('table', { section: 'Virtualized measured rows' });
    const root = section(page, 'virtualized-measured');
    const before = (await boxOf(notesRow(root, 'Note 2'))).height;
    const header = root.getByRole('columnheader', { name: /^Note/ });
    await header.focus();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    for (let step = 0; step < 60; step += 1) await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('Enter');
    await expect
      .poll(async () => (await boxOf(notesRow(root, 'Note 2'))).height)
      .toBeGreaterThan(before);
    expectStacked(await rowBoxes(root));
    const resized = (await boxOf(notesRow(root, 'Note 2'))).height;
    await page.getByRole('button', { name: 'Lengthen the notes' }).click();
    await expect
      .poll(async () => (await boxOf(notesRow(root, 'Note 2'))).height)
      .toBeGreaterThan(resized);
    expectStacked(await rowBoxes(root));
  });

  test('UIC-TABLE-7.5 measures a row again when content grows inside one of its cells', async ({
    page,
    lab,
  }) => {
    await lab.open('table', { section: 'Virtualized measured rows' });
    const root = section(page, 'virtualized-measured');
    const row = notesRow(root, 'Note 1');
    await expect(row).toBeVisible();
    await row.getByRole('rowheader').evaluate((cell) => {
      const added = document.createElement('div');
      added.style.cssText = 'flex: none; width: 4px; height: 90px';
      cell.append(added);
    });
    await expect.poll(async () => (await boxOf(row)).height).toBeGreaterThanOrEqual(90);
    await expect(async () => expectStacked(await rowBoxes(root))).toPass();
  });

  test('UIC-TABLE-7.5 keeps measured heights when the reader scrolls back', async ({
    page,
    lab,
  }) => {
    await lab.open('table', { section: 'Virtualized measured rows' });
    const root = section(page, 'virtualized-measured');
    const three = (await boxOf(notesRow(root, 'Note 3'))).height;
    for (const top of [2000, 12_000, 0] as const) {
      await scrollTo(root, top);
      await expect.poll(async () => (await rowBoxes(root)).length).toBeGreaterThan(3);
    }
    await expect(notesRow(root, 'Note 3')).toBeVisible();
    expect((await boxOf(notesRow(root, 'Note 3'))).height).toBe(three);
    expectStacked(await rowBoxes(root));
  });

  test('UIC-TABLE-7.5 switches between fixed and measured rows', async ({ page, lab }) => {
    await lab.open('table', { section: 'Virtualized measured rows' });
    const root = section(page, 'virtualized-measured');
    await page.getByRole('button', { name: 'Use fixed rows' }).click();
    await expect(root.locator('.ui-table')).not.toHaveAttribute('data-measured-rows');
    await expect.poll(async () => (await boxOf(notesRow(root, 'Note 3'))).height).toBe(40);
    await page.getByRole('button', { name: 'Use measured rows' }).click();
    await expect
      .poll(async () => (await boxOf(notesRow(root, 'Note 3'))).height)
      .toBeGreaterThan(40);
    expectStacked(await rowBoxes(root));
  });

  test('UIC-TABLE-7.5 UIC-TABLE-12.1 moves through measured rows from the keyboard', async ({
    page,
    lab,
  }) => {
    await lab.open('table', { section: 'Virtualized measured rows' });
    const root = section(page, 'virtualized-measured');
    await root.scrollIntoViewIfNeeded();
    await root.getByRole('gridcell', { name: 'One line' }).first().click();
    for (let step = 0; step < 12; step += 1) await page.keyboard.press('ArrowDown');
    await expect(notesRow(root, 'Note 13')).toBeInViewport();
    await page.keyboard.press('Control+End');
    const summary = root.getByRole('row', { name: 'Summary' });
    await expect(summary.locator(':focus')).toHaveCount(1);
    await expect(summary).toBeInViewport();
    await page.keyboard.press('ArrowUp');
    await expect(notesRow(root, 'Note 1000')).toBeInViewport();
  });

  test('UIC-TABLE-7.3 virtualizes a table of more than 100 rows by itself and follows the page', async ({
    page,
    lab,
  }) => {
    await lab.open('table', { section: 'Virtualizing by itself' });
    const root = section(page, 'auto-virtualized');
    const table = root.locator('.ui-table');
    const grid = root.getByRole('grid', { name: 'Readings, 300 rows' });
    await expect(table).toHaveAttribute('data-virtualized', 'true');
    expect(await grid.getByRole('row').count()).toBeLessThan(80);
    const height = (await boxOf(table)).height;
    // The table grows to its rows and the page scrolls it: far rows are drawn as they come into view.
    await grid.evaluate((node) => {
      const top = node.getBoundingClientRect().top + window.scrollY;
      window.scrollTo({ top: top + node.getBoundingClientRect().height - window.innerHeight });
    });
    await expect(grid.getByRole('row', { name: /Reading 300\b/ })).toBeInViewport();
    await root.getByRole('button', { name: 'Pin the Name column' }).click();
    await expect(table).not.toHaveAttribute('data-virtualized');
    await expect(grid.getByRole('row')).toHaveCount(302);
    expect((await boxOf(table)).height).toBe(height);
  });

  test('UIC-TABLE-7.3 UIC-TABLE-9.2 gives details, tall cells and trailing content their height when it virtualizes by itself', async ({
    page,
    lab,
  }) => {
    await lab.open('table', { section: 'Details in a table that virtualizes by itself' });
    const root = section(page, 'auto-details');
    const grid = root.getByRole('treegrid', { name: 'Readings with details' });
    await expect(root.locator('.ui-table')).toHaveAttribute('data-measured-rows', 'true');
    await root.scrollIntoViewIfNeeded();
    const reading = (index: number) =>
      grid.getByRole('row', { name: new RegExp(`\\bReading ${index}\\b`) });
    await grid.getByRole('button', { name: 'Expand Reading 1', exact: true }).click();
    const detail = grid.locator('.ui-table__detail-cell').first();
    await expect(detail).toContainText('Details of Reading 1');
    await expect(async () => {
      const [details, second] = [await boxOf(detail), await boxOf(reading(2))];
      expect(details.height).toBeGreaterThan(159);
      expect(second.y).toBeGreaterThan(details.y + details.height - 1.5);
    }).toPass();
    const [tall, after] = [await boxOf(reading(3)), await boxOf(reading(4))];
    expect(tall.height).toBeGreaterThan(48);
    expect(after.y).toBeGreaterThan(tall.y + tall.height - 1.5);
    const trailing = grid.getByText('End of the readings');
    await expect(async () => {
      await scrollTo(root, 'end');
      const [end, view] = [await boxOf(trailing), await boxOf(root.locator('.ui-table__scroll'))];
      expect(end.height).toBe(120);
      expect(end.y + end.height).toBeLessThan(view.y + view.height + 1);
    }).toPass();
  });

  for (const [name, top] of [
    ['Virtualized measured rows', 0],
    ['Virtualized groups and summary', 900],
  ] as const) {
    test(`UIC-COLLECTIONS-1.8 keeps the rows of "${name}" while the page hides it`, async ({
      page,
      lab,
    }) => {
      await lab.open('table', { section: name });
      const root = page.locator('.ui-table').first();
      await scrollTo(root, top);
      const rows = root.getByRole('row');
      await expect(rows.nth(3)).toBeInViewport();
      // Each row drawn now carries a mark, which a row built anew would lack.
      const count = await rows.evaluateAll((elements) => {
        elements.forEach((element) => element.setAttribute('data-seen', ''));
        return elements.length;
      });
      const places = () =>
        root
          .locator('[data-seen]')
          .evaluateAll((elements) => elements.map((element) => element.getBoundingClientRect().y));
      const before = await places();
      const setHidden = (isHidden: boolean) =>
        root.evaluate((element, hidden) => {
          element.style.display = hidden ? 'none' : '';
        }, isHidden);
      await setHidden(true);
      await expect(root.locator('.ui-table__scroll')).toBeHidden();
      await expect(root.locator('[data-seen]')).toHaveCount(count);
      await setHidden(false);
      await expect(rows.nth(3)).toBeInViewport();
      await expect(root.locator('[data-seen]')).toHaveCount(count);
      expect(await places()).toEqual(before);
    });
  }

  for (const { title, name, scrolled } of [
    { title: 'Virtualized measured rows', name: 'virtualized-measured', scrolled: 0 },
    { title: 'Virtualized measured rows', name: 'virtualized-measured', scrolled: 900 },
    { title: 'Virtualizing by itself', name: 'auto-virtualized', scrolled: 0 },
  ]) {
    test(`UIC-TABLE-7.5 UIC-TABLE-8.7 follows its container's width in "${title}" from ${String(scrolled)} px`, async ({
      page,
      lab,
    }) => {
      await page.setViewportSize({ width: 1280, height: 900 });
      await lab.open('table', { section: title });
      const root = section(page, name);
      if (scrolled > 0) await scrollTo(root, scrolled);
      for (const width of [2000, 1000]) {
        await page.setViewportSize({ width, height: 900 });
        await expect(async () => {
          const grid = await viewportBox(root.locator('.ui-table__grid'));
          const headers = await viewportBoxes(root.locator('.ui-table__column'));
          const row = root.getByRole('row').filter({ has: page.locator('.ui-table__cell') });
          const cells = await viewportBoxes(row.last().locator('.ui-table__cell'));
          expect(headers.map(({ x }) => Math.round(x))).toEqual(
            cells.map(({ x }) => Math.round(x)),
          );
          expect(headers.at(-1)?.right).toBeCloseTo(grid.right, 0);
          const overflow = await root
            .locator('.ui-table__scroll')
            .evaluate((node) => node.scrollWidth - node.clientWidth);
          expect(overflow).toBe(0);
        }).toPass();
      }
    });
  }
});

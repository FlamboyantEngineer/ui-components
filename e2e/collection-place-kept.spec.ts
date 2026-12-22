import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures.js';

interface Place {
  /** The number of the item, `null` while no row is in view. */
  item: number | null;
  offset: number;
}

const longPanel = (page: Page) => page.locator('[data-lab-demo="long-panel"]');

/** The row at the top of the panel's scrolling collection, and how far below the top it starts. */
function readPlace(panel: Locator): Promise<Place> {
  return panel.locator('[data-lab-panel]').evaluate((frame) => {
    const grid = frame.querySelector('[role="grid"], [role="treegrid"]');
    let scroller: Element | null = grid;
    while (scroller && !/auto|scroll/.test(getComputedStyle(scroller).overflowY))
      scroller = scroller.parentElement;
    const header = grid?.querySelector('thead, .ui-table__header');
    const view = scroller?.getBoundingClientRect();
    const top = Math.max(
      view?.top ?? 0,
      header?.getBoundingClientRect().bottom ?? Number.NEGATIVE_INFINITY,
    );
    const rows = [...frame.querySelectorAll('[role="row"][data-key]')]
      .flatMap((row) => {
        const item = Number(/item-(\d+)/.exec(row.getAttribute('data-key') ?? '')?.[1]);
        const box = row.getBoundingClientRect();
        return item > 0 && box.bottom > top + 1 ? [{ item, box }] : [];
      })
      .sort((a, b) => a.box.top - b.box.top);
    return { item: rows[0]?.item ?? null, offset: (rows[0]?.box.top ?? 0) - (view?.top ?? 0) };
  });
}

/** Scrolls the panel's collection down by hand, `turns` turns of the wheel. */
async function wheelDown(page: Page, panel: Locator, turns: number) {
  await panel.scrollIntoViewIfNeeded();
  await panel.locator('[data-lab-panel]').hover();
  for (let turn = 0; turn < turns; turn += 1) {
    await page.mouse.wheel(0, 280);
    await page.evaluate(
      () =>
        new Promise<void>((done) => {
          requestAnimationFrame(() => requestAnimationFrame(() => done()));
        }),
    );
  }
}

/** The collection settles with the same row at the top of the view. */
async function expectPlace(panel: Locator, before: Place) {
  await expect.poll(async () => (await readPlace(panel)).item).toBe(before.item);
  const after = await readPlace(panel);
  expect(Math.abs(after.offset - before.offset)).toBeLessThan(12);
}

const collections = [
  { lab: 'list-row', id: 'UIC-LIST-ROW-3.6', turns: 30 },
  { lab: 'tree', id: 'UIC-TREE-4.5', turns: 20 },
  { lab: 'table', id: 'UIC-TABLE-7.5', turns: 40 },
  { lab: 'board', id: 'UIC-BOARD-1.7', turns: 40 },
];

test.describe('Long collections keep the reader at their row', () => {
  for (const { lab: name, id, turns } of collections) {
    test(`${id} keeps the row at the top when the ${name} panel gets narrower or hides`, async ({
      page,
      lab,
    }) => {
      test.slow();
      await lab.open(name);
      const panel = longPanel(page);
      if (name !== 'board') await panel.getByRole('button', { name: 'Bring 300 more' }).click();
      await wheelDown(page, panel, turns);
      const before = await readPlace(panel);
      expect(before.item).toBeGreaterThan(60);
      await panel.getByRole('button', { name: 'Make narrower' }).click();
      await expectPlace(panel, before);
      const narrow = await readPlace(panel);
      await panel.getByRole('button', { name: 'Hide' }).click();
      await panel.getByRole('button', { name: 'Show' }).click();
      await expectPlace(panel, narrow);
    });
  }

  for (const { lab: name, id } of collections.filter(({ lab }) => lab !== 'board')) {
    test(`${id} keeps the row at the top when rows arriving virtualize the ${name}`, async ({
      page,
      lab,
    }) => {
      await lab.open(name);
      // The reference styles bound a tree only once it virtualizes; a host's tree scrolls before.
      await page.addStyleTag({ content: '.ui-tree { max-height: 100%; overflow: auto; }' });
      const panel = longPanel(page);
      await wheelDown(page, panel, 14);
      const before = await readPlace(panel);
      expect(before.item).toBeGreaterThan(40);
      await panel.getByRole('button', { name: 'Bring 300 more' }).click();
      await expect(panel.locator('[data-virtualized]').first()).toBeVisible();
      await expectPlace(panel, before);
      await panel.getByRole('button', { name: 'Keep 100' }).click();
      await expect(panel.locator('[data-virtualized]')).toHaveCount(0);
      await expectPlace(panel, before);
    });
  }
});

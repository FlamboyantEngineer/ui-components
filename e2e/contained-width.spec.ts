// A component whose content takes the width it measured must narrow again with the column around it.

import type { Locator } from '@playwright/test';
import { expect, test } from './fixtures.js';

const cases = [
  ['UIC-CHART-4.6', 'chart', '.ui-bar-chart'],
  ['UIC-CHART-4.6', 'chart', '.ui-line-chart'],
  ['UIC-CHART-4.6', 'chart', '.ui-linked-line-chart'],
  ['UIC-CHART-4.6', 'chart', '.ui-event-chart'],
  ['UIC-STATE-MACHINE-VIEW-4.5', 'state-machine-view', '[data-presentation="sequence"]'],
  ['UIC-IMAGE-HOTSPOTS-1.2', 'image-hotspots', '.ui-image-hotspots'],
  ['UIC-TABLE-7.3', 'table', '.ui-table[data-virtualized]'],
] as const;

const readWidth = (locator: Locator) =>
  locator.evaluate((element) => element.getBoundingClientRect().width);

/** Two widths of a column no narrower than its content, as a flex item and a `1fr` track are. */
async function expectNarrowsAgain(component: Locator, narrow = 420) {
  const setColumn = (width: number) =>
    component.evaluate((element, px) => {
      const column = element.parentElement;
      if (column)
        column.style.cssText = `display: block; box-sizing: border-box; width: ${px}px; min-width: min-content; max-width: none;`;
    }, width);
  const width = () => readWidth(component);
  await setColumn(1000);
  await expect.poll(width).toBeGreaterThan(900);
  await setColumn(narrow);
  await expect.poll(width).toBeLessThanOrEqual(narrow);
}

for (const [id, name, selector] of cases) {
  test(`${id} narrows ${selector} again after its column was wide`, async ({ page, lab }) => {
    await lab.open(name);
    if (selector === '.ui-event-chart')
      await page.getByRole('tab', { name: 'Elapsed events' }).click();
    const component = page.locator(`#lab-root ${selector}`).first();
    await expect(component).toBeVisible();
    await expectNarrowsAgain(component);
  });
}

for (const [id, name] of [
  ['UIC-TREE-4.5', 'tree'],
  ['UIC-LIST-ROW-3.6', 'list-row'],
] as const) {
  test(`${id} narrows a virtualized ${name} again after its column was wide`, async ({
    page,
    lab,
  }) => {
    await lab.open(name);
    const panel = page.locator('[data-lab-demo="long-panel"]');
    await panel.getByRole('button', { name: 'Bring 300 more' }).click();
    const collection = panel.locator('[data-lab-panel] > [data-virtualized]');
    await expect(collection).toBeVisible();
    await expectNarrowsAgain(collection);
  });
}

for (const mode of ['virtual grid', 'waterfall']) {
  test(`UIC-CARD-5.2 narrows a ${mode} again after its column was wide`, async ({ page, lab }) => {
    await lab.open('card', { section: 'Switching layouts' });
    const demo = page.locator('[data-lab-demo="switching"]');
    await demo.getByRole('button', { name: `Show as ${mode}` }).click();
    const grid = demo.getByRole('grid', { name: 'Recipes to switch' });
    await expect(grid.getByRole('row').first()).toBeVisible();
    await expectNarrowsAgain(grid);
  });
}

// The three columns of the second board need 800 pixels for their headers.
for (const [demo, narrow] of [
  ['long-panel', 420],
  ['moves', 850],
] as const) {
  test(`UIC-BOARD-1.7 narrows the columns of the ${demo} board again when they share its width`, async ({
    page,
    lab,
  }) => {
    await lab.open('board', {
      section: ['A long collection in a panel', 'Moving cards and columns'],
    });
    // The reference columns are of a fixed width; a stylesheet may let them share the board's.
    await page.addStyleTag({
      content: '.ui-board :is(.ui-board__column, .ui-board__cell) { flex: 1; width: auto; }',
    });
    const board = page.locator(`[data-lab-demo="${demo}"] .ui-board`);
    await expect(board).toBeVisible();
    await expectNarrowsAgain(board, narrow);
  });
}

for (const [id, name, role] of [
  ['UIC-TREE-4.5', 'tree', 'treegrid'],
  ['UIC-LIST-ROW-3.6', 'list-row', 'grid'],
] as const) {
  for (const opener of ['Open the shelves', 'Open without a title']) {
    test(`${id} keeps a long ${name} readable in a popover that takes its width from its content (${opener})`, async ({
      page,
      lab,
    }) => {
      await lab.open(name);
      await page.getByRole('button', { name: opener }).click();
      const collection = page.getByRole('dialog').getByRole(role, { name: 'Shelves' });
      await expect(collection.getByRole('row', { name: 'Shelf 1', exact: true })).toBeVisible();
      await expect.poll(() => readWidth(collection)).toBeGreaterThanOrEqual(240);
    });
  }
}

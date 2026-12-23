import type { Locator } from '@playwright/test';
import { cellSelector, expect, test } from './fixtures.js';

const fruit = ['Apple', 'Banana', 'Cherry', 'Dragon fruit', 'Elderberry', 'Fig', 'Grape'];

async function keptItems(row: Locator): Promise<string[]> {
  return row.locator(':scope > .ui-overflow-list__item').allTextContents();
}

/** Asserts the kept items and the indicator never spill out of the row's box. */
async function expectInsideRow(row: Locator) {
  const box = await row.boundingBox();
  const last = row.locator(':scope > *').last();
  const first = row.locator(':scope > *').first();
  const lastBox = await last.boundingBox();
  const firstBox = await first.boundingBox();
  expect(firstBox?.x ?? -1).toBeGreaterThanOrEqual((box?.x ?? 0) - 0.5);
  expect((lastBox?.x ?? 0) + (lastBox?.width ?? 0)).toBeLessThanOrEqual(
    (box?.x ?? 0) + (box?.width ?? 0) + 0.5,
  );
}

test.describe('Overflow List lab', () => {
  test('UIC-OVERFLOW-LIST-1.1 UIC-OVERFLOW-LIST-1.2 keeps what fits at either end', async ({
    page,
    lab,
  }) => {
    await lab.open('overflow-list');
    const cell = (collapseFrom: string, width: string) =>
      page.locator(
        `${cellSelector(`collapseFrom=${collapseFrom} width=${width}`)} .ui-overflow-list`,
      );

    const wide = cell('end', 'wide');
    await expect(wide.locator('.ui-overflow-list__item')).toHaveCount(fruit.length);
    await expect(wide).not.toHaveAttribute('data-overflowing');
    await expect(wide.locator('.ui-overflow-list__overflow')).toHaveCount(0);

    for (const collapseFrom of ['end', 'start']) {
      for (const width of ['medium', 'narrow']) {
        const row = cell(collapseFrom, width);
        await expect(row).toHaveAttribute('data-overflowing', 'true');
        await expect(row).toHaveAttribute('data-collapse-from', collapseFrom);
        const kept = await keptItems(row);
        expect(kept.length).toBeGreaterThan(0);
        expect(kept.length).toBeLessThan(fruit.length);
        const expected =
          collapseFrom === 'end' ? fruit.slice(0, kept.length) : fruit.slice(-kept.length);
        expect(kept).toEqual(expected);
        const indicator = row.locator(':scope > .ui-overflow-list__overflow');
        await expect(indicator).toHaveText(`${fruit.length - kept.length} more`);
        const position = collapseFrom === 'end' ? 'last-child' : 'first-child';
        await expect(row.locator(`:scope > .ui-overflow-list__overflow:${position}`)).toHaveCount(
          1,
        );
        await expectInsideRow(row);
      }
    }
    await lab.expectAccessible();
  });

  test('UIC-OVERFLOW-LIST-1.3 solves again as the frame resizes and lists the rest in a menu', async ({
    page,
    lab,
  }) => {
    await lab.open('overflow-list');
    const demo = page.locator('[data-lab-demo="resizable"]');
    const row = demo.locator('.ui-overflow-list');
    const slider = demo.getByRole('slider', { name: 'Width' });

    await slider.fill('560');
    await expect(row).not.toHaveAttribute('data-overflowing');
    await expect(row.locator('.ui-overflow-list__item')).toHaveCount(fruit.length);

    await slider.fill('200');
    await expect(row).toHaveAttribute('data-overflowing', 'true');
    const kept = await keptItems(row);
    expect(kept).toEqual(fruit.slice(0, kept.length));
    await expectInsideRow(row);

    const more = row.getByRole('button', { name: `${fruit.length - kept.length} more` });
    await more.focus();
    await page.keyboard.press('Enter');
    const menu = page.getByRole('menu', { name: 'More fruit' });
    await expect(menu.getByRole('menuitem')).toHaveText(fruit.slice(kept.length));
    await page.keyboard.press('Escape');
    await expect(more).toBeFocused();

    await slider.fill('80');
    await expect(row.locator('.ui-overflow-list__item')).toHaveCount(0);
    await expect(row.getByRole('button', { name: `${fruit.length} items` })).toBeVisible();
    await slider.fill('560');
    await expect(row.locator('.ui-overflow-list__item')).toHaveCount(fruit.length);
  });

  test('UIC-OVERFLOW-LIST-1.3 takes its items back in a flex item once the page widens', async ({
    page,
    lab,
  }) => {
    await lab.open('overflow-list');
    const demo = page.locator('[data-lab-demo="flex-item"]');
    const items = demo.locator('.ui-overflow-list__item');
    const setWidth = (width: string) =>
      demo.evaluate((element: HTMLElement, value) => {
        element.style.width = value;
      }, width);
    await setWidth('900px');
    await expect(items).toHaveText(fruit);
    await setWidth('250px');
    await expect(demo.locator('.ui-overflow-list')).toHaveAttribute('data-overflowing', 'true');
    await setWidth('900px');
    await expect(items).toHaveText(fruit);
    await expect(demo.locator('.ui-overflow-list')).not.toHaveAttribute('data-overflowing');
  });

  test('UIC-OVERFLOW-LIST-2.1 UIC-OVERFLOW-LIST-2.2 renders as a toolbar with arrow-key focus', async ({
    page,
    lab,
  }) => {
    await lab.open('overflow-list');
    const demo = page.locator('[data-lab-demo="toolbar"]');
    const toolbar = demo.getByRole('toolbar', { name: 'Text tools' });
    const list = demo.locator('.ui-overflow-list');
    await expect(list).toHaveAttribute('data-overflowing', 'true');
    await expect(list.getByRole('toolbar', { name: 'Text tools' })).toHaveClass(
      /ui-toolbar-row__strip/,
    );
    const visible = await toolbar.locator('.ui-overflow-list__item').allTextContents();
    expect(visible.length).toBeGreaterThan(1);

    await toolbar.getByRole('button', { name: visible[0] }).focus();
    for (const name of visible.slice(1)) {
      await page.keyboard.press('ArrowRight');
      await expect(toolbar.getByRole('button', { name })).toBeFocused();
    }
    await page.keyboard.press('ArrowRight');
    const more = toolbar.getByRole('button', { name: 'More tools' });
    await expect(more).toBeFocused();
    await page.keyboard.press('Enter');
    await page.getByRole('menuitem', { name: 'Link' }).click();
    await expect(demo.locator('[data-lab-output="last"]')).toHaveText('Last tool: Link');
    await lab.expectAccessible();
  });

  test('UIC-OVERFLOW-LIST-1.8 moves focus to the overflow control when a tool collapses', async ({
    page,
    lab,
  }) => {
    await lab.open('overflow-list');
    const toolbar = page.getByRole('toolbar', { name: 'Text tools' });
    const label = await toolbar.locator('.ui-overflow-list__item').last().textContent();
    const tool = toolbar.getByRole('button', { name: label ?? '', exact: true });
    await tool.focus();
    await page.setViewportSize({ width: 240, height: 800 });
    await expect(tool).toHaveCount(0);
    await expect(toolbar.getByRole('button', { name: 'More tools' })).toBeFocused();
  });

  test('UIC-OVERFLOW-LIST-1.8 keeps notes with their items as the list reorders and grows', async ({
    page,
    lab,
  }) => {
    await lab.open('overflow-list');
    const demo = page.locator('[data-lab-demo="notes"]');
    const row = demo.getByRole('group', { name: 'Notes' });
    const note = (name: string) => row.getByRole('textbox', { name });
    await note('Pear').fill('ripe');
    await note('Date').fill('sour');

    await demo.getByRole('button', { name: 'Reverse' }).click();
    await expect(row.locator('.ui-overflow-list__item')).toHaveText([
      'Date',
      'Lime',
      'Kiwi',
      'Pear',
      'Plum',
    ]);
    await expect(note('Date')).toHaveValue('sour');
    await expect(note('Pear')).toHaveValue('ripe');

    await demo.getByRole('button', { name: 'Add first' }).click();
    await expect(row).toHaveAttribute('data-overflowing', 'true');
    await expect(note('Fig')).toHaveValue('');
    await expect(note('Pear')).toHaveCount(0);
    await demo.getByRole('button', { name: 'Remove first' }).click();
    await expect(row).not.toHaveAttribute('data-overflowing');
    await expect(note('Pear')).toHaveValue('');
    await expect(note('Date')).toHaveValue('sour');
    await lab.expectAccessible();
  });
});

test('UIC-OVERFLOW-LIST-1.4 shows the exported helpers in a host-side snippet', async ({
  page,
  lab,
}) => {
  await lab.open('overflow-list');
  const call = (text: string) => page.locator(`[data-lab-call=${JSON.stringify(text)}]`);
  await expect(
    call(
      'resolveOverflowCount({ sizes: [60, 60, 60, 60], available: 200, gap: 8, indicatorSize: 40 })',
    ),
  ).toHaveText('2');
});

for (const scale of [1.5, 0.5]) {
  test(`UIC-OVERFLOW-LIST-1.1 keeps as many items inside scale(${scale}) as unscaled`, async ({
    page,
    lab,
  }) => {
    const cell = `${cellSelector('collapseFrom=end width=medium')}`;
    await lab.open('overflow-list');
    const unscaled = await keptItems(page.locator(`${cell} .ui-overflow-list`));
    // The scale is in place before the row first measures.
    await page.addInitScript(
      ({ selector, factor }) => {
        document.addEventListener('DOMContentLoaded', () => {
          const style = document.createElement('style');
          style.textContent = `${selector} { transform: scale(${factor}); transform-origin: 0 0; }`;
          document.head.append(style);
        });
      },
      { selector: cell, factor: scale },
    );
    await lab.open('overflow-list');
    const row = page.locator(`${cell} .ui-overflow-list`);
    await expect(row).toHaveAttribute('data-overflowing', 'true');
    await expect.poll(() => keptItems(row)).toEqual(unscaled);
    await expectInsideRow(row);
  });
}

test('UIC-OVERFLOW-LIST-1.1 keeps a row scaled in the lab inside its cell', async ({
  page,
  lab,
}) => {
  await lab.open('overflow-list');
  const cell = page.locator(cellSelector('scale=1.5'));
  const row = cell.locator('.ui-overflow-list');
  await expect(row).toHaveAttribute('data-overflowing', 'true');
  const cellBox = await cell.boundingBox();
  const rowBox = await row.boundingBox();
  expect(rowBox && cellBox && rowBox.x + rowBox.width).toBeLessThanOrEqual(
    (cellBox?.x ?? 0) + (cellBox?.width ?? 0),
  );
  expect(rowBox && cellBox && rowBox.y + rowBox.height).toBeLessThanOrEqual(
    (cellBox?.y ?? 0) + (cellBox?.height ?? 0),
  );
});

test('UIC-OVERFLOW-LIST-1.5 keeps the item with the higher priority in an OverflowList', async ({
  page,
  lab,
}) => {
  await lab.open('overflow-list');
  const row = page.getByRole('group', { name: 'Fruit with a favourite' });
  await expect(row.locator('[data-lab-position="5"]')).toHaveText('Fig');
  await expect(row.getByText('Banana', { exact: true })).toHaveCount(0);
  await expect(row.getByRole('button', { name: /more/ })).toBeVisible();
  await lab.expectAccessible();
});

test('UIC-OVERFLOW-LIST-1.5 UIC-OVERFLOW-LIST-1.6 keeps priorities and a minimum in a host row, with the indicator placed or nested', async ({
  page,
  lab,
}) => {
  await lab.open('overflow-list');
  const demo = page.locator('[data-lab-demo="overflow-items"]');
  const choose = (group: string, name: string) =>
    demo.getByRole('radiogroup', { name: group }).getByRole('radio', { name, exact: true }).click();
  const kept = demo.locator('[data-lab-output="kept"]');
  const hidden = demo.locator('[data-lab-output="hidden"]');
  const row = demo.locator('[data-lab-row]');

  await choose('Width', 'wide');
  await expect(hidden).toHaveText('none');
  await choose('Width', 'narrow');
  await expect(kept).toContainText('Trash');
  await expect(hidden).not.toContainText('Trash');
  await expect(row.locator('[data-lab-indicator]')).toBeVisible();
  const indicatorIsLast = await row.evaluate(
    (node) => node.lastElementChild?.hasAttribute('data-lab-indicator') ?? false,
  );
  expect(indicatorIsLast).toBe(true);

  await choose('Pinned item', 'Sent');
  await expect(kept).toContainText('Sent');
  await expect(hidden).toContainText('Trash');

  await page
    .locator('[data-lab-demo="overflow-items"] [data-lab-frame]')
    .evaluate((node: HTMLElement) => {
      node.style.width = '40px';
    });
  await expect(kept).toHaveText('none');
  await choose('Minimum visible', '2');
  await expect(kept).toHaveText(/^\w+, \w+$/);
  await page
    .locator('[data-lab-demo="overflow-items"] [data-lab-frame]')
    .evaluate((node: HTMLElement) => {
      node.style.width = '';
    });

  await choose('Width', 'medium');
  await choose('Layout', 'Placed indicator');
  await expect(row.locator('[data-lab-indicator]')).toBeVisible();
  const indicatorIndex = await row.evaluate((node) =>
    [...node.children].findIndex((child) => child.hasAttribute('data-lab-indicator')),
  );
  expect(indicatorIndex).toBe(1);

  await choose('Layout', 'Nested list');
  const list = row.getByRole('list', { name: 'Folders' });
  await expect(list.getByRole('listitem').first()).toBeVisible();
  await expect(row.getByRole('button', { name: 'New folder' })).toBeVisible();
  const box = await row.boundingBox();
  const action = await row.getByRole('button', { name: 'New folder' }).boundingBox();
  expect((action?.x ?? 0) + (action?.width ?? 0)).toBeLessThanOrEqual(
    (box?.x ?? 0) + (box?.width ?? 0) + 0.5,
  );
  await expect(hidden).not.toHaveText('none');
  await lab.expectAccessible();
});

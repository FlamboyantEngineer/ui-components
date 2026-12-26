import { expect, matrixCell, test } from './fixtures.js';
import { expectControlsBeforeContent } from './row-controls.js';
import { expectRowMenuReturnsFocus } from './row-menu.js';

test.describe('List Row lab', () => {
  test('UIC-LIST-ROW-1.1 UIC-LIST-ROW-2.1 UIC-LIST-ROW-2.2 keeps native roles and one link per link row', async ({
    page,
    lab,
  }) => {
    await lab.open('list-row', { section: ['Kinds and states', 'Content'] });
    const link = matrixCell(page, 'kind=link state=default');
    await expect(link.getByRole('list')).toHaveCount(1);
    await expect(link.getByRole('listitem')).toHaveCount(1);
    await expect(link.locator('a')).toHaveCount(1);
    await expect(link.getByRole('link')).toHaveAccessibleName(/Report\.pdf/);
    await expect(
      matrixCell(page, 'kind=action state=default').getByRole('button'),
    ).toHaveAccessibleName(/Report\.pdf/);
    const trailing = matrixCell(page, 'content=trailing kind=link');
    await expect(trailing.locator('a button, a a')).toHaveCount(0);
    await expect(trailing.locator('.ui-list-row__trailing').getByRole('button')).toBeVisible();
  });

  test('UIC-LIST-ROW-2.1 UIC-LIST-ROW-2.5 shows a press over the hover fill and keeps the current fill under the pointer', async ({
    page,
    lab,
  }) => {
    await lab.open('list-row', { section: 'Kinds and states' });
    const button = matrixCell(page, 'kind=action state=default').getByRole('button');
    const fill = () => button.evaluate((node) => getComputedStyle(node).backgroundColor);
    await button.hover();
    const hovered = await fill();
    await page.mouse.down();
    await expect(button).toHaveAttribute('data-pressed', 'true');
    expect(await fill()).not.toBe(hovered);
    await page.mouse.up();
    const current = matrixCell(page, 'kind=action state=current').getByRole('button');
    const resting = await current.evaluate((node) => getComputedStyle(node).backgroundColor);
    await current.hover();
    await expect(current).toHaveCSS('background-color', resting);
  });

  test('UIC-LIST-ROW-1.2 UIC-LIST-ROW-1.3 moves between rows by keyboard and keeps one tab stop', async ({
    page,
    lab,
  }) => {
    await lab.open('list-row', { section: 'Keyboard navigation' });
    const search = page.getByRole('searchbox', { name: 'Filter cities' });
    const primary = (city: string) => page.locator(`[data-city="${city}"] .ui-list-row__primary`);
    await search.focus();
    await page.keyboard.press('ArrowDown');
    await expect(primary('lisbon')).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(primary('oslo')).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(primary('kyoto')).toBeFocused();
    await page.keyboard.press('End');
    await expect(primary('accra')).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(primary('accra')).toBeFocused();
    await page.keyboard.press('Home');
    await expect(primary('lisbon')).toBeFocused();
    await page.keyboard.press('ArrowUp');
    await expect(search).toBeFocused();

    await page.keyboard.press('Tab');
    await expect(primary('lisbon')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'More about Lisbon' })).toBeFocused();
    await expect(page.locator('[data-lab-search] .ui-list-row__primary[tabindex="0"]')).toHaveCount(
      1,
    );

    await primary('kyoto').focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('[data-lab-search] [data-lab-output]')).toHaveText('Opened: Kyoto');
  });

  test("UIC-LIST-ROW-1.2 keeps the tab stop on an enabled row after a disabled row's trailing control", async ({
    page,
    lab,
  }) => {
    await lab.open('list-row', { section: 'Keyboard navigation' });
    const search = page.getByRole('searchbox', { name: 'Filter cities' });
    const primary = (city: string) => page.locator(`[data-city="${city}"] .ui-list-row__primary`);
    await primary('oslo').focus();
    await page.getByRole('button', { name: 'More about Quito' }).click();
    await expect(page.getByRole('button', { name: 'More about Quito' })).toBeFocused();
    await search.focus();
    await expect(primary('oslo')).toHaveAttribute('tabindex', '0');
    await expect(primary('lisbon')).toHaveAttribute('tabindex', '-1');
    await page.keyboard.press('ArrowDown');
    await expect(primary('lisbon')).toBeFocused();
  });

  test('UIC-LIST-ROW-1.5 moves focus to the next row when the focused row is removed', async ({
    page,
    lab,
  }) => {
    await lab.open('list-row', { section: 'Focus recovery' });
    await page.getByRole('button', { name: 'Remove Banana' }).focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('[data-fruit="Cherry"] .ui-list-row__primary')).toBeFocused();
    await page.getByRole('button', { name: 'Remove Elderberry' }).click();
    await expect(page.locator('[data-fruit="Damson"] .ui-list-row__primary')).toBeFocused();
  });

  test('UIC-LIST-ROW-1.5 cancels row-removal recovery when its window loses focus', async ({
    page,
    lab,
  }) => {
    await lab.open('list-row', { section: 'Focus recovery' });
    const basket = page.getByRole('list', { name: 'Fruit basket' });
    const remove = basket.getByRole('button', { name: 'Remove Banana' });
    await remove.focus();
    await remove.evaluate((element: HTMLButtonElement) => {
      const owner = element.ownerDocument.defaultView;
      if (!owner) throw new Error('The row has no window');
      owner.dispatchEvent(new Event('blur'));
      // A pending action can complete while the browser still names this control as active.
      element.click();
    });
    await expect(remove).toHaveCount(0);
    expect(await page.evaluate(() => Boolean(document.activeElement?.closest('.ui-list')))).toBe(
      false,
    );
    await expect(basket.getByRole('button', { name: 'Cherry', exact: true })).toHaveAttribute(
      'tabindex',
      '0',
    );
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    expect(await page.evaluate(() => Boolean(document.activeElement?.closest('.ui-list')))).toBe(
      false,
    );
    await basket.getByRole('button', { name: 'Remove Cherry' }).focus();
    await page.keyboard.press('Enter');
    await expect(basket.getByRole('button', { name: 'Damson', exact: true })).toBeFocused();
  });

  test('UIC-LIST-ROW-1.6 UIC-LIST-ROW-2.9 draws dividers, ellipsizes text and wraps trailing content in narrow rows', async ({
    page,
    lab,
  }) => {
    await lab.open('list-row', { section: ['Narrow rows', 'Content'] });
    const narrow = page.locator('[data-lab-narrow]');
    const rows = narrow.locator('.ui-list-row');
    expect(await rows.nth(1).evaluate((row) => getComputedStyle(row).borderTopStyle)).toBe('solid');
    expect(await rows.nth(0).evaluate((row) => getComputedStyle(row).borderTopStyle)).toBe('none');

    const title = rows.nth(0).locator('.ui-list-row-content__title');
    const meta = rows.nth(0).locator('.ui-list-row-content__meta');
    await expect(title).toHaveText('Quarterly planning notes for the garden committee');
    for (const line of [title, meta]) {
      expect(await line.evaluate((node) => node.scrollWidth > node.clientWidth)).toBe(true);
      expect((await line.boundingBox())?.height).toBeLessThan(24);
    }
    const primaryBox = await rows.nth(0).locator('.ui-list-row__primary').boundingBox();
    const trailingBox = await rows.nth(0).locator('.ui-list-row__trailing').boundingBox();
    expect(trailingBox?.y ?? 0).toBeGreaterThanOrEqual(
      (primaryBox?.y ?? 0) + (primaryBox?.height ?? 0) - 1,
    );

    const wide = matrixCell(page, 'content=trailing kind=link');
    const widePrimary = await wide.locator('.ui-list-row__primary').boundingBox();
    const wideTrailing = await wide.locator('.ui-list-row__trailing').boundingBox();
    expect(wideTrailing?.x ?? 0).toBeGreaterThan(
      (widePrimary?.x ?? 0) + (widePrimary?.width ?? 0) - 1,
    );
  });

  test('UIC-LIST-ROW-2.13 draws leading controls before the text and tabs from them to their row', async ({
    page,
    lab,
  }) => {
    await lab.open('list-row', { section: ['Leading controls', 'Narrow rows'] });
    const leading = page.locator('[data-lab-leading]');
    for (const crop of ['Beans', 'Carrots', 'Peas']) {
      const row = leading.locator(`[data-crop="${crop}"]`);
      const rowBox = await row.boundingBox();
      const lead = await row.getByRole('button', { name: `Show ${crop}` }).boundingBox();
      const primary = await row.locator('.ui-list-row__primary').boundingBox();
      const border = crop === 'Carrots' ? 1 : 0;
      expect(Math.abs((lead?.x ?? 0) - (rowBox?.x ?? 0) - border - 8)).toBeLessThan(1);
      expect(Math.abs((primary?.x ?? 0) - (lead?.x ?? 0) - (lead?.width ?? 0) - 8)).toBeLessThan(1);
    }
    const show = leading.getByRole('button', { name: 'Show Carrots' });
    await expect(show).toHaveAttribute('aria-pressed', 'false');
    await show.press('Enter');
    await expect(show).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Tab');
    await expect(leading.getByRole('button', { name: /^Carrots/ })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(leading.locator('[data-lab-output]')).toHaveText('Opened: Carrots');

    const narrow = page.locator('[data-lab-narrow] .ui-list-row').nth(1);
    const narrowLead = await narrow.locator('.ui-list-row__leading-controls').boundingBox();
    const narrowPrimary = await narrow.locator('.ui-list-row__primary').boundingBox();
    expect(narrowPrimary?.x ?? 0).toBeGreaterThan((narrowLead?.x ?? 0) + (narrowLead?.width ?? 0));
    expect(Math.abs((narrowPrimary?.y ?? 0) - (narrowLead?.y ?? 0))).toBeLessThan(
      narrowPrimary?.height ?? 0,
    );
  });

  test('UIC-LIST-ROW-3.1 returns focus to a trailing menu button as its menu closes', async ({
    page,
    lab,
  }) => {
    await lab.open('list-row', { section: 'List view selection' });
    const list = page.getByRole('grid', { name: 'Fruit single' });
    const row = list.getByRole('row', { name: /^Cherry/ });
    // The row's selection checkbox comes first, then its menu button.
    await expectRowMenuReturnsFocus(
      page,
      list.getByRole('button', { name: 'More about Cherry single' }),
      async () => {
        await row.focus();
        await page.keyboard.press('ArrowRight');
        await page.keyboard.press('ArrowRight');
      },
    );
    await expect(row).toHaveAttribute('aria-selected', 'false');
  });

  test('UIC-LIST-ROW-3.1 UIC-LIST-ROW-3.2 UIC-LIST-ROW-3.3 selects list view rows by keyboard, checkbox and typing', async ({
    page,
    lab,
  }) => {
    await lab.open('list-row', { section: 'List view selection' });
    const list = page.getByRole('grid', { name: 'Fruit multiple' });
    const row = (name: string) => list.getByRole('row', { name: new RegExp(`^${name}`) });
    await expect(row('Apple')).not.toHaveAttribute(
      'id',
      String(await row('Banana').getAttribute('id')),
    );
    await expect(row('Banana')).toHaveAttribute('aria-selected', 'true');
    await row('Apple').focus();
    await page.keyboard.press('ArrowDown');
    await expect(row('Banana')).toBeFocused();
    await page.keyboard.press('Space');
    await expect(row('Banana')).toHaveAttribute('aria-selected', 'false');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await expect(row('Elderberry')).toBeFocused();
    await page.keyboard.press('c');
    await expect(row('Cherry')).toBeFocused();
    await row('Apple').locator('.ui-list-view-item__checkbox').click();
    await expect(row('Apple')).toHaveAttribute('aria-selected', 'true');
    await expect(row('Damson')).toHaveAttribute('aria-disabled', 'true');

    const replace = page.getByRole('grid', { name: 'Fruit replace' });
    await expect(replace.getByRole('checkbox')).toHaveCount(0);
    await replace.getByRole('row', { name: /^Cherry/ }).click();
    await expect(replace.locator('[aria-selected="true"]')).toHaveCount(1);
    await lab.expectAccessible();
  });

  test('UIC-LIST-ROW-3.4 keeps a section header in view while its rows scroll', async ({
    page,
    lab,
  }) => {
    await lab.open('list-row', { section: 'List view sections' });
    const list = page.getByRole('grid', { name: 'Produce' });
    await expect(list.getByRole('rowgroup')).toHaveCount(3);
    await list.evaluate((element) => {
      element.scrollTop = 120;
    });
    const header = list.locator('.ui-list-view-section__header').first();
    const listBox = await list.boundingBox();
    const headerBox = await header.boundingBox();
    expect(Math.abs((headerBox?.y ?? 0) - (listBox?.y ?? 0))).toBeLessThan(2);
    await list.getByRole('row', { name: /^Elderberry/ }).focus();
    await page.keyboard.press('ArrowDown');
    await expect(list.getByRole('row', { name: /^Leek/ })).toBeFocused();
  });

  test('UIC-LIST-ROW-3.5 reorders list view rows by keyboard drag and drop', async ({
    page,
    lab,
  }) => {
    await lab.open('list-row', { section: 'List view reordering' });
    const reorder = page.locator('[data-lab-reorder]');
    await reorder.getByRole('row', { name: /^Apple/ }).focus();
    await page.keyboard.press('ArrowRight');
    await expect(reorder.locator('.ui-list-view-item__drag-handle').first()).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(reorder.locator('.ui-list-view__drop-indicator[data-drop-target]')).toHaveCount(1);
    // Spots beside the dragged row would move nothing, so the first spot offered is after Banana.
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(reorder.locator('[data-lab-output]')).toHaveText(
      'Order: Banana, Cherry, Apple, Damson, Elderberry',
    );
  });

  test('UIC-LIST-ROW-3.6 renders only the rows in view and loads pages as the end scrolls in', async ({
    page,
    lab,
  }) => {
    await lab.open('list-row', { section: 'Long list view' });
    const long = page.locator('[data-lab-long]');
    await long.getByRole('button', { name: 'Show recipes' }).click();
    const list = long.getByRole('grid', { name: 'Recipes' });
    expect(await list.getByRole('row').count()).toBeLessThan(20);
    await list.evaluate((element) => {
      element.scrollTop = element.scrollHeight;
    });
    await expect(long.locator('[data-lab-output]')).toHaveText('Loaded 100 of 200');
    await list.evaluate((element) => {
      element.scrollTop = element.scrollHeight;
    });
    await expect(long.locator('[data-lab-output]')).toHaveText('Loaded 150 of 200');
    expect(await list.getByRole('row').count()).toBeLessThan(20);
  });
});

test('UIC-LIST-ROW-4.1 keeps row handles and checkboxes left of vertically centered content', async ({
  page,
  lab,
}) => {
  await lab.open('list-row', { section: 'List view reordering' });
  await expectControlsBeforeContent(page.locator('[data-lab-reorder] .ui-list-view-item'));
});

test('UIC-LIST-ROW-2.2 draws row content inside a host-owned element', async ({ page, lab }) => {
  await lab.open('list-row', { section: 'Row content in a host row' });
  const host = page.getByRole('group', { name: 'Host row' });
  await expect(host).toContainText('Quarterly notes');
  await expect(host).toContainText('Edited today');
  await expect(host.getByRole('listitem')).toHaveCount(0);
});

test('UIC-LIST-ROW-3.3 UIC-LIST-ROW-3.5 keeps the rows and selection when reordering turns off and on', async ({
  page,
  lab,
}) => {
  await lab.open('list-row', { section: 'List view reordering' });
  const reorder = page.locator('[data-lab-reorder]');
  const banana = reorder.getByRole('row', { name: /^Banana/ });
  await banana.locator('.ui-list-view-item__checkbox').click();
  const arrange = reorder.getByRole('button', { name: 'Arrange' });
  // A mark on the row element survives only while the row stays mounted.
  await banana.evaluate((row) => row.setAttribute('data-lab-mark', ''));
  const list = reorder.getByRole('grid');
  await expect(list).toHaveAttribute('data-reordering', 'true');
  await arrange.click();
  await expect(reorder.locator('.ui-list-view-item__drag-handle')).toHaveCount(0);
  await expect(list).not.toHaveAttribute('data-reordering');
  await expect(banana).toHaveAttribute('aria-selected', 'true');
  await expect(banana).toHaveAttribute('data-lab-mark', '');
  await arrange.click();
  await expect(reorder.locator('.ui-list-view-item__drag-handle').first()).toBeVisible();
  await expect(banana).toHaveAttribute('aria-selected', 'true');
  await expect(banana).toHaveAttribute('data-lab-mark', '');
});

test('UIC-LIST-ROW-3.1 UIC-LIST-ROW-3.2 UIC-LIST-ROW-3.5 leaves the caret and arrow keys to fields in rows', async ({
  page,
  lab,
}) => {
  await lab.open('list-row', { section: 'Fields in rows' });
  const list = page.getByRole('grid', { name: 'Fruit notes' });
  const note = list.getByRole('textbox', { name: 'Note for Apple' });
  // The rows drag by their handles only.
  await expect(note.locator('xpath=ancestor::*[@role="row"][1]')).not.toHaveAttribute('draggable');
  await note.click();
  await page.keyboard.press('Home');
  await page.keyboard.type('b');
  await page.keyboard.press('ArrowDown');
  await expect(note).toBeFocused();
  await expect(note).toHaveValue('bCrisp');
  const servings = list.getByRole('textbox', { name: 'Servings of Banana' });
  await servings.click();
  await page.keyboard.press('ArrowUp');
  await expect(servings).toBeFocused();
  await expect(servings).toHaveValue('3');
  await lab.expectAccessible('[data-lab-section="Fields in rows"]');
});

test('UIC-LIST-ROW-3.6 moves the rows below one that grows by itself', async ({ page, lab }) => {
  await lab.open('list-row', { section: 'A long collection in a panel' });
  const panel = page.locator('[data-lab-demo="long-panel"]');
  await panel.getByRole('button', { name: 'Bring 300 more' }).click();
  const list = panel.locator('.ui-list-view[data-measured-rows]');
  const rows = list.getByRole('row');
  await expect(rows.nth(1)).toBeVisible();
  await rows.first().evaluate((row) => {
    const added = document.createElement('div');
    added.style.cssText = 'flex: none; width: 4px; height: 90px';
    row.append(added);
  });
  await expect(async () => {
    const [first, second] = await rows.evaluateAll((all) =>
      all.slice(0, 2).map((row) => {
        const { top, bottom, height } = row.getBoundingClientRect();
        return { top, bottom, height };
      }),
    );
    expect(first?.height).toBeGreaterThanOrEqual(90);
    expect(second?.top).toBeGreaterThanOrEqual((first?.bottom ?? Infinity) - 0.5);
  }).toPass();
});

test('UIC-LIST-ROW-3.6 shows the empty list, then loads pages without repeating a request', async ({
  page,
  lab,
}) => {
  await lab.open('list-row', { section: 'Empty, then loading pages' });
  const demo = page.locator('[data-lab-demo="paged-notes"]');
  const output = (name: string) => demo.locator(`[data-lab-output="${name}"]`);
  await expect(output('empty')).toHaveText('No notes yet. Fetch them.');
  await demo.getByRole('button', { name: 'Fetch notes' }).click();
  await expect(demo.locator('.ui-list-view__loader')).toContainText('Loading');
  const deliver = demo.getByRole('button', { name: 'Deliver page' });
  const list = demo.getByRole('grid', { name: 'Notes' });
  // Scrolled to its end, the list asks for one more page; while it loads, it asks for no more.
  for (const [shown, requests] of [
    ['5', '1'],
    ['10', '2'],
  ] as const) {
    await deliver.click();
    await expect(output('shown')).toHaveText(shown);
    await list.evaluate((node) => {
      node.scrollTop = node.scrollHeight;
    });
    await expect(output('loading')).toHaveText('true');
    await expect(output('requests')).toHaveText(requests);
  }
  await deliver.click();
  await expect(output('shown')).toHaveText('15');
  await expect(output('loading')).toHaveText('false');
  await expect(demo.locator('.ui-list-view__loader')).toHaveCount(0);
});

test('UIC-LIST-ROW-3.1 UIC-LIST-ROW-3.4 redraws stable rows and sections when their dependencies change', async ({
  page,
  lab,
}) => {
  await lab.open('list-row', { section: 'Redrawing stable rows' });
  const demo = page.locator('[data-lab-demo="dependent-list"]');
  const basil = demo.getByRole('row', { name: /Basil/ });
  await expect(basil).not.toContainText('Summer');
  await demo.getByRole('switch', { name: 'Show seasons' }).press('Space');
  await expect(basil).toContainText('Summer');
  await expect(demo.getByRole('row', { name: /Parsnip/ })).toContainText('Winter');
});

test('UIC-LIST-ROW-3.6 counts section rows and virtualizes a long sectioned list by itself', async ({
  page,
  lab,
}) => {
  await lab.open('list-row', { section: 'Counting section rows' });
  const list = page
    .locator('[data-lab-demo="counted-sections"]')
    .getByRole('grid', { name: 'Shelves' });
  await expect(list).toHaveAttribute('data-virtualized', 'true');
  await list.scrollIntoViewIfNeeded();
  await expect(list.getByRole('row', { name: /Box 1\.1\b/ })).toBeVisible();
  expect(await list.getByRole('row').count()).toBeLessThan(60);
});

test('UIC-LIST-ROW-3.3 starts selected and keeps one row selected', async ({ page, lab }) => {
  await lab.open('list-row', { section: 'Initial and required selection' });
  const demo = page.locator('[data-lab-demo="required-selection"]');
  const list = demo.getByRole('grid', { name: 'Herb of the week' });
  const chives = list.getByRole('row', { name: 'Chives' });
  await expect(chives).toHaveAttribute('aria-selected', 'true');
  await chives.click();
  await expect(chives).toHaveAttribute('aria-selected', 'true');
  await list.getByRole('row', { name: 'Mint' }).click();
  await expect(demo.locator('[data-lab-output="selected"]')).toHaveText('mint');
  await expect(chives).toHaveAttribute('aria-selected', 'false');
});

test('UIC-LIST-ROW-3.1 UIC-LIST-ROW-3.2 types to rich rows by textValue and logs their actions', async ({
  page,
  lab,
}) => {
  await lab.open('list-row', { section: 'Actions on rich rows' });
  const demo = page.locator('[data-lab-demo="action-log"]');
  const list = demo.getByRole('grid', { name: 'Herbs to cut' });
  await list.getByRole('row', { name: 'Basil' }).focus();
  await page.keyboard.press('d');
  await expect(list.getByRole('row', { name: 'Dill' })).toBeFocused();
  await page.keyboard.press('Enter');
  await list.getByRole('row', { name: 'Thyme' }).click();
  await expect(demo.locator('[data-lab-output="actions"]')).toHaveText('dill, thyme');
  await lab.expectAccessible('[data-lab-demo="action-log"]');
});

test('UIC-LIST-ROW-2.3 opens a link row in a new tab and reports middle clicks', async ({
  page,
  lab,
}) => {
  await lab.open('list-row', { section: 'Link row in a new tab' });
  const demo = page.locator('[data-lab-demo="new-tab-row"]');
  const link = demo.getByRole('link', { name: 'Planting guide (opens in a new tab)' });
  await expect(link).toHaveAttribute('target', '_blank');
  await expect(link).toHaveAttribute('rel', /help/);
  await expect(link).toHaveAttribute('rel', /noopener/);
  await expect(link).toHaveAttribute('href', '#planting-guide');
  await link.click({ button: 'middle' });
  await expect(demo.locator('[data-lab-output="aux"]')).toHaveText('1');
});

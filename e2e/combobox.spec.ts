import type { Locator, Page } from '@playwright/test';
import { requireDefined } from '../src/utils/require-defined.js';
import { controlHeight, expect, labSection, matrixCell, test } from './fixtures.js';
import { boxOf } from './rects.js';

function cell(page: Page, variant: string, state: string, size: string): Locator {
  return matrixCell(page, `variant=${variant} state=${state} size=${size}`);
}

test.describe('Combobox lab', () => {
  test('UIC-COMBOBOX-1.1 UIC-COMBOBOX-1.2 draws fields at four sizes with the search variant', async ({
    page,
    lab,
  }) => {
    await lab.open('combobox', { section: 'Variants, sizes and states' });
    const cells = page.locator('table[data-lab-matrix="variant state size"] td[data-lab-cell]');
    expect(await cells.count()).toBe(2 * 6 * 4);
    for (const size of ['xs', 'sm', 'md', 'lg'] as const) {
      const field = cell(page, 'default', 'resting', size).locator('.ui-combobox__field');
      expect((await field.boundingBox())?.height).toBe(await controlHeight(page, size));
      // The glyph and the text share one line at the default width.
      const search = cell(page, 'search', 'resting', size).locator('.ui-combobox__field');
      expect((await search.boundingBox())?.height).toBe(await controlHeight(page, size));
    }
    await expect(
      cell(page, 'search', 'resting', 'md').locator('.ui-combobox__search-icon'),
    ).toBeVisible();
    await expect(
      cell(page, 'default', 'resting', 'md').locator('.ui-combobox__search-icon'),
    ).toHaveCount(0);
    await expect(cell(page, 'default', 'resting', 'md').getByRole('combobox')).toHaveAccessibleName(
      'default resting md',
    );
  });

  test('UIC-COMBOBOX-8.3 submits a typed city and commits it on Enter', async ({ page, lab }) => {
    await lab.open('combobox', { section: 'Required typed city in a form' });
    const area = labSection(page, 'Required typed city in a form');
    const input = area.getByRole('combobox', { name: /City/ });
    await area.getByRole('button', { name: 'Submit' }).click();
    await expect(input).toHaveAttribute('aria-invalid', 'true');
    await input.fill('Paris');
    await input.press('Escape');
    await input.press('Enter');
    await expect(area.locator('[data-lab-output="Committed city"]')).toHaveText('text Paris');
    await expect(input).not.toHaveAttribute('aria-invalid');
    await area.getByRole('button', { name: 'Submit' }).click();
    await expect(area.locator('[data-lab-output="Trip submitted"]')).toHaveText('city=Paris');
  });

  test('UIC-COMBOBOX-5.6 closes an open list for good when the field is disabled', async ({
    page,
    lab,
  }) => {
    await page.clock.install();
    await lab.open('combobox', { section: 'Locked while open' });
    await page.clock.pauseAt(Date.now() + 1000);
    const demo = page.locator('[data-lab-case="lock-while-open"]');
    await demo.getByRole('button', { name: 'Disable in a second' }).click();
    await demo.getByRole('combobox').click();
    await page.keyboard.press('ArrowDown');
    await page.clock.runFor(100);
    await expect(page.getByRole('listbox')).toBeVisible();
    await page.clock.runFor(1000);
    await expect(demo.getByRole('combobox')).toBeDisabled();
    await expect(page.getByRole('listbox')).toHaveCount(0);
    await expect(demo.locator('[data-lab-output="open"]')).toHaveText('false');
    await demo.getByRole('button', { name: 'Enable' }).click();
    await expect(demo.getByRole('combobox')).toBeEnabled();
    await expect(page.getByRole('listbox')).toHaveCount(0);
  });

  test('UIC-COMBOBOX-1.3 shows disabled, read-only, invalid and loading states', async ({
    page,
    lab,
  }) => {
    await lab.open('combobox', { section: 'Variants, sizes and states' });
    await expect(cell(page, 'default', 'disabled', 'md').getByRole('combobox')).toBeDisabled();
    await expect(
      cell(page, 'default', 'disabled', 'md').locator('.ui-combobox__clear'),
    ).toHaveCount(0);
    const readOnly = cell(page, 'default', 'read-only', 'md');
    await expect(readOnly.getByRole('combobox')).toHaveAttribute('readonly', '');
    await expect(readOnly.locator('.ui-combobox__field')).toHaveCSS('border-top-style', 'dashed');
    await expect(cell(page, 'default', 'invalid', 'md').getByRole('combobox')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    const loading = cell(page, 'search', 'loading', 'md');
    await expect(loading.getByRole('combobox')).toHaveAttribute('aria-busy', 'true');
    await expect(loading.locator('.ui-combobox__spinner')).toBeVisible();
  });

  test('UIC-COMBOBOX-1.4 clears the text and keeps focus in the input', async ({ page, lab }) => {
    await lab.open('combobox', { section: 'Variants, sizes and states' });
    const field = cell(page, 'default', 'with value', 'md');
    const input = field.getByRole('combobox');
    await expect(input).toHaveValue('Apple');
    await field.getByRole('button', { name: 'Clear' }).click();
    await expect(input).toHaveValue('');
    await expect(input).toBeFocused();
    await expect(field.locator('.ui-combobox__clear')).toHaveCount(0);
  });

  test('UIC-COMBOBOX-2.1 UIC-COMBOBOX-2.3 UIC-COMBOBOX-2.4 UIC-COMBOBOX-2.7 filters, highlights and picks by keyboard', async ({
    page,
    lab,
  }) => {
    await lab.open('combobox', { section: 'Picking' });
    const area = labSection(page, 'Picking');
    const input = area.getByRole('combobox', { name: 'Fruit' });
    await input.click();
    await page.keyboard.type('e');
    const listbox = page.getByRole('listbox');
    await expect(listbox).toBeVisible();
    await expect(listbox.getByRole('option')).toHaveCount(5);
    await expect(listbox.getByRole('group', { name: 'Citrus' })).toBeVisible();
    await expect(listbox.getByRole('option', { name: /^Lime/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    const popover = page.locator('.ui-combobox__popover');
    await expect(popover).toHaveAttribute('data-layer', 'dropdown');
    await expect(popover).toHaveCSS('z-index', '130');
    const fieldBox = await area.locator('.ui-combobox__field').boundingBox();
    const popoverBox = await popover.boundingBox();
    expect(
      Math.abs((popoverBox?.y ?? 0) - ((fieldBox?.y ?? 0) + (fieldBox?.height ?? 0) + 4)),
    ).toBeLessThan(1);
    expect(popoverBox?.width ?? 0).toBeGreaterThanOrEqual((fieldBox?.width ?? 0) - 1);
    await lab.expectAccessible('.ui-combobox__popover');

    await page.keyboard.press('ArrowDown');
    const apple = listbox.getByRole('option', { name: /^Apple/ });
    await expect(input).toHaveAttribute(
      'aria-activedescendant',
      (await apple.getAttribute('id')) ?? '',
    );
    await expect(apple).toHaveAttribute('data-focused', 'true');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(input).toHaveValue('Lemon');
    await expect(input).toBeFocused();
    await expect(page.getByRole('listbox')).toHaveCount(0);
    await expect(area.locator('[data-lab-output="chosen"]')).toHaveText('lemon');
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('listbox')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('listbox')).toHaveCount(0);
    await expect(input).toHaveValue('Lemon');
  });

  test('UIC-COMBOBOX-2.6 shows the empty state when nothing matches', async ({ page, lab }) => {
    await lab.open('combobox', { section: 'Picking' });
    await labSection(page, 'Picking').getByRole('combobox', { name: 'Fruit' }).click();
    await page.keyboard.type('zzz');
    await expect(page.locator('.ui-combobox__empty')).toHaveText('No results');
  });

  test('UIC-COMBOBOX-2.2 shows suggestions the caller fetches, marking the field busy', async ({
    page,
    lab,
  }) => {
    // The whole lab: on a short page the list opens over the button the test presses.
    await lab.open('combobox');
    const area = labSection(page, 'Asynchronous suggestions');
    const input = area.getByRole('combobox', { name: 'City' });
    const deliver = area.locator('[data-lab-action="deliver"]');
    const request = area.locator('[data-lab-output="request"]');
    await input.click();
    await page.keyboard.type('li');
    await expect(request).toHaveText('li');
    await expect(input).toHaveAttribute('aria-busy', 'true');
    await expect(area.locator('.ui-combobox__spinner')).toBeVisible();

    await deliver.click();
    await expect(request).toHaveText('nothing');
    await expect(input).not.toHaveAttribute('aria-busy');
    await expect(area.locator('.ui-combobox__spinner')).toHaveCount(0);
    await input.focus();
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('listbox').getByRole('option')).toHaveText(['Lima', 'Lisbon']);

    await page.keyboard.type('mo');
    await expect(request).toHaveText('limo');
    await deliver.click();
    await input.focus();
    await page.keyboard.press('ArrowDown');
    await expect(page.locator('.ui-combobox__empty')).toBeVisible();
    await page.keyboard.press('Tab');
    await expect(input).toHaveValue('limo');
  });

  test('UIC-COMBOBOX-2.3 opens on focus after Tab scrolls the field into view', async ({
    page,
    lab,
  }) => {
    // The whole lab, so that the field starts out of view.
    await lab.open('combobox');
    const input = labSection(page, 'Open on focus').getByRole('combobox', {
      name: 'Fruit on focus',
    });
    const previous = labSection(page, 'Custom options').getByRole('combobox', { name: 'Capital' });
    await previous.evaluate((element) => element.focus({ preventScroll: true }));
    await expect(input).not.toBeInViewport();
    await page.keyboard.press('Tab');
    await expect(input).toBeFocused();
    await expect(input).toHaveAttribute('aria-expanded', 'true');
    const list = page.getByRole('listbox');
    await expect(list).toBeVisible();
    const scroll = await page.evaluate(() => scrollY);
    await page.keyboard.press('ArrowDown');
    const first = list.getByRole('option', { name: /^Apple/ });
    await expect(first).toHaveAttribute('data-focused', 'true');
    await expect(input).toHaveAttribute(
      'aria-activedescendant',
      requireDefined(await first.getAttribute('id')),
    );
    await expect(async () => expect(await page.evaluate(() => scrollY)).toBe(scroll)).toPass();
    await page.keyboard.press('Escape');
    await expect(list).toBeHidden();
  });

  test('UIC-COMBOBOX-1.3 stays accessible in the dark theme with the list open', async ({
    page,
    lab,
  }) => {
    await lab.open('combobox', { section: 'Picking', theme: 'dark' });
    await labSection(page, 'Picking').getByRole('combobox', { name: 'Fruit' }).click();
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('listbox')).toBeVisible();
    await lab.expectAccessible('.ui-combobox__popover');
  });

  test('UIC-COMBOBOX-2.9 UIC-COMBOBOX-3.1 picks several cities from a generator as removable chips', async ({
    page,
    lab,
  }) => {
    await lab.open('combobox', { section: 'Multiple selection' });
    const area = labSection(page, 'Multiple selection');
    const output = area.locator('[data-lab-output="cities"]');
    const chips = area.getByRole('grid', { name: 'Cities selected values' });
    await expect(chips.getByRole('row')).toHaveText(['Lima', 'Oslo']);
    const input = area.getByRole('combobox', { name: 'Cities' });
    await input.focus();
    await page.keyboard.type('par');
    await page.getByRole('option', { name: 'Paris' }).click();
    await expect(output).toHaveText('lima, oslo, paris');
    await expect(input).toHaveValue('');
    await expect(page.getByRole('listbox')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(chips.getByRole('row')).toHaveText(['Lima', 'Oslo', 'Paris']);
    const field = await boxOf(area.locator('.ui-combobox__field'));
    const group = await boxOf(area.locator('.ui-combobox__chips'));
    expect(group.y).toBeGreaterThanOrEqual(field.y);
    expect(group.y + group.height).toBeLessThanOrEqual(field.y + field.height);
    await lab.expectAccessible();
    await chips.getByRole('row', { name: 'Lima' }).getByRole('button').click();
    await expect(output).toHaveText('oslo, paris');
    await chips.getByRole('row', { name: 'Oslo' }).focus();
    await page.keyboard.press('Backspace');
    await expect(output).toHaveText('paris');
  });

  test('UIC-COMBOBOX-3.2 adds a city that is not listed', async ({ page, lab }) => {
    await lab.open('combobox', { section: 'Adding an option' });
    const area = labSection(page, 'Adding an option');
    const input = area.getByRole('combobox', { name: 'Destination' });
    await input.focus();
    await page.keyboard.type('Kyoto');
    const create = page.getByRole('option', { name: 'Add “Kyoto”' });
    await expect(create).toHaveClass(/ui-combobox__create/);
    await lab.expectAccessible('.ui-combobox__popover');
    // The row ends the list: Arrow Up from no highlight reaches it.
    await page.keyboard.press('ArrowUp');
    await expect(create).toHaveAttribute('data-focused', 'true');
    await page.keyboard.press('Enter');
    await expect(area.locator('[data-lab-output="destination"]')).toHaveText('kyoto');
    await expect(input).toHaveValue('Kyoto');
    await expect(page.getByRole('listbox')).toHaveCount(0);
    await page.keyboard.press('Control+A');
    await page.keyboard.type('ky');
    await expect(page.getByRole('option')).toHaveText([
      'Paris',
      'Lima',
      'Oslo',
      'Cairo',
      'Quito',
      'Zu\u0308rich',
      'Kyoto',
      'Add “ky”',
    ]);
    // Zürich is written with a combining mark; typed composed, it is already listed.
    await page.keyboard.press('Control+A');
    await page.keyboard.type('ZÜRICH');
    await expect(input).toHaveValue('ZÜRICH');
    await expect(page.getByRole('listbox')).toBeVisible();
    await expect(page.locator('.ui-combobox__create')).toHaveCount(0);
  });

  test('UIC-COMBOBOX-3.4 keeps the caret of an edit inside the text', async ({ page, lab }) => {
    await lab.open('combobox', { section: 'Typing aids' });
    const input = matrixCell(page, 'aid=inline completion').getByRole('combobox');
    await input.fill('cery');
    await input.press('End');
    for (let step = 0; step < 3; step += 1) await input.press('ArrowLeft');
    await page.keyboard.type('h');
    await expect(input).toHaveValue('chery');
    const selection = () =>
      input.evaluate((element: HTMLInputElement) => [element.selectionStart, element.selectionEnd]);
    expect(await selection()).toEqual([2, 2]);
    await input.fill('');
    await page.keyboard.type('che');
    await expect(input).toHaveValue('cherry');
    expect(await selection()).toEqual([3, 6]);
  });

  test('UIC-COMBOBOX-3.3 UIC-COMBOBOX-3.4 UIC-COMBOBOX-4.3 highlights, completes and marks typed text', async ({
    page,
    lab,
  }) => {
    await lab.open('combobox', { section: 'Typing aids' });
    const aid = (name: string) => matrixCell(page, `aid=${name}`).getByRole('combobox');

    await aid('highlight matches').focus();
    await page.keyboard.type('an');
    await expect(page.locator('.ui-combobox__option-label mark.ui-text-match')).toHaveText([
      'anan',
      'an',
    ]);
    await lab.expectAccessible('.ui-combobox__popover');
    await page.keyboard.press('Escape');

    const autoHighlight = aid('auto highlight');
    await autoHighlight.focus();
    await page.keyboard.type('an');
    await expect(page.getByRole('option', { name: 'Banana' })).toHaveAttribute(
      'data-focused',
      'true',
    );
    await page.keyboard.press('Enter');
    await expect(autoHighlight).toHaveValue('Banana');

    const inline = aid('inline completion');
    await inline.focus();
    await page.keyboard.type('ch');
    await expect(inline).toHaveValue('cherry');
    expect(
      await inline.evaluate((node: HTMLInputElement) => [node.selectionStart, node.selectionEnd]),
    ).toEqual([2, 6]);
    await expect(inline).toHaveAttribute('aria-autocomplete', 'both');
    await page.keyboard.press('Enter');
    await expect(inline).toHaveValue('Cherry');
  });

  test('UIC-COMBOBOX-4.1 renders a long list virtualized', async ({ page, lab }) => {
    await lab.open('combobox', { section: 'Virtualized list' });
    const input = labSection(page, 'Virtualized list').getByRole('combobox', { name: 'Any city' });
    await input.scrollIntoViewIfNeeded();
    await input.focus();
    await page.keyboard.press('ArrowDown');
    const listbox = page.getByRole('listbox');
    await expect(listbox.getByRole('option', { name: 'Paris 1', exact: true })).toHaveAttribute(
      'aria-setsize',
      '5000',
    );
    for (let step = 0; step < 24; step += 1) await page.keyboard.press('ArrowDown');
    // The highlight scrolls the list, which renders only the options near the view.
    const reached = listbox.getByRole('option', { name: 'Paris 25', exact: true });
    await expect(reached).toHaveAttribute('data-focused', 'true');
    await expect(reached).toBeInViewport();
    expect(await listbox.getByRole('option').count()).toBeLessThan(100);
    await expect(listbox.getByRole('option', { name: 'Paris 1', exact: true })).toHaveCount(0);
    await page.keyboard.type('5000');
    await expect(listbox.getByRole('option')).toHaveText(['Perth 5000']);
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(input).toHaveValue('Perth 5000');
  });

  test('UIC-COMBOBOX-4.1 shows the chosen and the last option of a long list with descriptions', async ({
    page,
    lab,
  }) => {
    await lab.open('combobox', { section: 'Long list with descriptions' });
    const input = labSection(page, 'Long list with descriptions').getByRole('combobox', {
      name: 'Described place',
    });
    await input.scrollIntoViewIfNeeded();
    await input.focus();
    await page.keyboard.press('ArrowDown');
    const listbox = page.getByRole('listbox');
    await expect(listbox.getByRole('option', { name: 'Place 251' })).toBeInViewport({
      ratio: 0.95,
    });
    await page.keyboard.press('End');
    await expect(listbox.getByRole('option', { name: 'Place 300' })).toBeInViewport({
      ratio: 0.95,
    });
  });

  test('UIC-COMBOBOX-4.1 keeps the reader in place as pages bring the list past 100 options', async ({
    page,
    lab,
  }) => {
    await lab.open('combobox', { section: 'Pages past 100' });
    const input = labSection(page, 'Pages past 100').getByRole('combobox', { name: 'Paged place' });
    await input.scrollIntoViewIfNeeded();
    await input.focus();
    // Any text searches; this source answers every query with the same pages.
    await page.keyboard.type('p');
    const listbox = page.getByRole('listbox');
    await expect(listbox.getByRole('option', { name: 'Place 1', exact: true })).toBeVisible();
    await listbox.hover();
    const offset = () => listbox.evaluate((element) => element.scrollTop);
    for (const last of [60, 110, 160]) {
      const row = listbox.getByRole('option', { name: `Place ${last}`, exact: true });
      let before = await offset();
      await expect(async () => {
        await page.mouse.wheel(0, 300);
        // oxlint-disable-next-line playwright/no-wait-for-timeout -- lets the wheel's scroll land, so the read tells a list that jumped back from one that moved on
        await page.waitForTimeout(50);
        const now = await offset();
        expect(now).toBeGreaterThanOrEqual(before);
        before = now;
        expect(await row.count()).toBe(1);
      }).toPass();
    }
  });

  test('UIC-COMBOBOX-4.2 loads more cities as the end of the list comes into view', async ({
    page,
    lab,
  }) => {
    await page.clock.install();
    await lab.open('combobox', { section: 'Loading more' });
    const area = labSection(page, 'Loading more');
    const input = area.getByRole('combobox', { name: 'Paged city' });
    await input.focus();
    await input.press('ArrowDown');
    await expect(page.getByRole('option', { name: 'Paris 1', exact: true })).toBeVisible();
    // Pause only once the list is open: the popover needs running timers to appear.
    await page.clock.pauseAt(Date.now() + 1000);
    // A list whose end is already within a screen of view loads a page on opening; count from here.
    const loaded = area.locator('[data-lab-output="loaded"]');
    const before = Number(await loaded.textContent());
    await page.locator('.ui-combobox__listbox').evaluate((listbox) => {
      listbox.scrollTop = listbox.scrollHeight;
    });
    await expect(page.locator('.ui-combobox__load-more')).toHaveText('Loading');
    await page.clock.runFor(500);
    await expect(loaded).toHaveText(String(before + 20));
    await expect(page.getByRole('option', { name: 'Hanoi 30', exact: true })).toBeAttached();
    await page.clock.resume();
  });

  test('UIC-COMBOBOX-4.4 draws custom option content', async ({ page, lab }) => {
    await lab.open('combobox', { section: 'Custom options' });
    const input = labSection(page, 'Custom options').getByRole('combobox', { name: 'Capital' });
    await input.scrollIntoViewIfNeeded();
    await input.focus();
    await page.keyboard.press('ArrowDown');
    const paris = page.getByRole('option', { name: /^Paris · France/ });
    await expect(paris).toHaveClass(/ui-combobox__option/);
    await expect(paris.locator('[data-lab-option] strong')).toHaveText('Paris');
    await expect(paris).toContainText('←');
    await page.keyboard.press('Enter');
    await expect(input).toHaveValue('Paris');
  });

  test('UIC-COMBOBOX-5.1 UIC-COMBOBOX-5.2 UIC-COMBOBOX-5.5 searches remotely with filters in the list header', async ({
    page,
    lab,
  }) => {
    await lab.open('combobox', { section: 'Remote search' });
    const area = labSection(page, 'Remote search');
    const input = area.getByRole('combobox', { name: 'Search city' });
    await input.click();
    await page.keyboard.press('ArrowDown');
    const listbox = page.getByRole('listbox');
    await expect(listbox.getByRole('group', { name: 'Recently used' })).toBeVisible();
    await expect(listbox.getByRole('option')).toHaveText(['Paris', 'Lima']);
    await page.keyboard.type('li');
    await expect(listbox.getByRole('option')).toHaveText(['Lima', 'Lisbon']);
    await expect(input).not.toHaveAttribute('aria-busy');
    const header = page.locator('.ui-combobox__list-header');
    await header.getByRole('button', { name: 'Americas' }).click();
    await expect(input).toBeFocused();
    await expect(listbox.getByRole('option')).toHaveText(['Lima']);
    await expect(page.locator('.ui-combobox__popover')).not.toHaveAttribute('data-entering');
    await lab.expectAccessible('.ui-combobox__popover');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(input).toHaveValue('Lima');
    await expect(area.locator('[data-lab-output="remote"]')).toHaveText('lima');
    await lab.expectAccessible();
  });

  test('UIC-COMBOBOX-3.7 UIC-COMBOBOX-5.1 keeps naming its own pick after a later search and reopens unsearched', async ({
    page,
    lab,
  }) => {
    await lab.open('combobox', { section: 'Remote search' });
    const area = labSection(page, 'Remote search');
    const input = area.getByRole('combobox', { name: 'Search city' });
    const listbox = page.getByRole('listbox');
    await input.click();
    // In one edit: keys apart by more than the search delay would search each part.
    await input.fill('par');
    await listbox.getByRole('option', { name: 'Paris' }).click();
    await expect(input).toHaveValue('Paris');
    await input.fill('li');
    await expect(listbox.getByRole('option')).toHaveText(['Lima', 'Lisbon']);
    await page.keyboard.press('Escape');
    await expect(input).toHaveValue('Paris');
    await expect(area.getByRole('button', { name: 'Clear' })).toBeVisible();
    await expect(area.locator('[data-lab-output="remote"]')).toHaveText('paris');
    // Opening again searches the empty text, which is too short: the recently used cities list.
    await page.keyboard.press('ArrowDown');
    await expect(listbox.getByRole('option')).toHaveText(['Paris', 'Lima']);
    await expect(area.locator('[data-lab-output="searches"]')).toHaveText('par, li');
  });

  test('UIC-COMBOBOX-5.1 UIC-COMBOBOX-5.3 merges overlapping remote pages on an initially open list', async ({
    page,
    lab,
  }) => {
    await lab.open('combobox', { section: 'Overlapping remote pages' });
    await page.getByRole('button', { name: 'Mount remote combobox' }).click();
    const list = page.getByRole('group', { name: 'Matching cities' });
    await expect(list.getByRole('option')).toHaveText(['Lima', 'Lisbon']);
    await list.getByRole('option', { name: 'Lisbon' }).click();
    await expect(page.getByRole('combobox', { name: 'City pages' })).toHaveValue('Lisbon');
  });

  test('UIC-COMBOBOX-5.1 UIC-COMBOBOX-5.2 UIC-COMBOBOX-5.4 says why a remote list is empty', async ({
    page,
    lab,
  }) => {
    await lab.open('combobox', { section: 'Remote search' });
    const input = labSection(page, 'Remote search').getByRole('combobox', { name: 'Search city' });
    await input.click();
    await page.keyboard.type('o');
    const listbox = page.getByRole('listbox');
    // Too short to search: the recently used cities stay listed.
    await expect(listbox.getByRole('option')).toHaveText(['Paris', 'Lima']);
    const empty = page.locator('.ui-combobox__empty');
    await page.keyboard.type('ffline');
    await expect(empty).toHaveText('Search is unavailable.');
    await input.fill('zz');
    await expect(empty).toHaveText('No city matches; try another region.');
  });

  test('UIC-COMBOBOX-3.5 draws each chip with its option icon', async ({ page, lab }) => {
    await lab.open('combobox', { section: 'Chips with icons' });
    const chips = labSection(page, 'Chips with icons').getByRole('grid', {
      name: 'Types selected values',
    });
    await expect(chips.getByRole('row')).toHaveText(['Notes', 'Events']);
    const icon = chips.getByRole('row', { name: 'Events' }).locator('.ui-combobox__chip-icon');
    await expect(icon).toBeVisible();
    await expect(icon.locator('[data-glyph="calendar"]')).toHaveCount(1);
    expect((await icon.boundingBox())?.width).toBe(14);
  });
  test('UIC-COMBOBOX-3.1 UIC-COMBOBOX-3.5 remembers the latest chip icon after filtering', async ({
    page,
    lab,
  }) => {
    await lab.open('combobox', { section: 'Remembered chips' });
    const demo = page.locator('[data-lab-demo="remembered-chips"]');
    const chips = demo.getByRole('grid', { name: 'Saved types selected values' });
    const icon = chips.locator('.ui-combobox__chip-icon');
    await expect(icon).toHaveAttribute('data-glyph', 'document');
    await demo.getByRole('button', { name: 'Change icon' }).click();
    await expect(icon).toHaveAttribute('data-glyph', 'folder');
    await demo.getByRole('button', { name: 'Hide suggestions' }).click();
    await expect(chips.getByRole('row', { name: 'Notes' })).toBeVisible();
    await expect(icon).toHaveAttribute('data-glyph', 'folder');
    await lab.expectAccessible('[data-lab-demo="remembered-chips"]');
  });

  test('UIC-COMBOBOX-2.1 draws and reads an option description of zero', async ({ page, lab }) => {
    await lab.open('combobox', { section: 'Numeric labels' });
    const demo = page.locator('[data-lab-demo="zero"]');
    const input = demo.getByRole('combobox', { name: 'Zero', exact: true });
    await input.click();
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('option', { name: 'Pears 0' })).toBeVisible();
  });

  test('UIC-COMBOBOX-5.5 keeps focus in a text filter in the list header', async ({
    page,
    lab,
  }) => {
    await lab.open('combobox', { section: 'Filter in the list header' });
    const input = labSection(page, 'Filter in the list header').getByRole('combobox', {
      name: 'City by first letters',
    });
    await input.click();
    await page.keyboard.press('ArrowDown');
    const listbox = page.getByRole('listbox');
    await expect(listbox.getByRole('option')).toHaveCount(12);
    const filter = page.getByRole('textbox', { name: 'Starts with' });
    await filter.click();
    await page.keyboard.type('pa');
    await expect(filter).toBeFocused();
    await expect(filter).toHaveValue('pa');
    await expect(input).toHaveValue('');
    await expect(listbox.getByRole('option')).toHaveText(['Paris']);
    // The text field keeps its own keys: its Escape puts back an unconfirmed filter and keeps the
    // list open, and Enter confirms the filter.
    await page.keyboard.press('Escape');
    await expect(filter).toBeFocused();
    await expect(listbox).toBeVisible();
    await page.keyboard.type('pa');
    await page.keyboard.press('Enter');
    await expect(filter).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(listbox).toHaveCount(0);
    await expect(input).toBeFocused();
  });
});

for (const [device, viewport] of [
  ['desktop', { width: 1440, height: 900 }],
  ['phone', { width: 390, height: 664 }],
] as const) {
  test(`UIC-COMBOBOX-1.5 keeps the field inside a narrow row on a ${device} screen`, async ({
    page,
    lab,
  }) => {
    await page.setViewportSize(viewport);
    await lab.open('combobox', { section: 'Narrow rows' });
    for (const name of ['flex, empty', 'flex, chosen', 'grid, empty', 'grid, chosen']) {
      const row = page.locator(`[data-lab-row="${name}"]`);
      await row.scrollIntoViewIfNeeded();
      const combobox = row.locator('.ui-combobox');
      const rootBox = await boxOf(combobox);
      const fieldBox = await boxOf(combobox.locator('.ui-combobox__field'));
      const noteBox = await boxOf(row.getByRole('textbox', { name: `Note (${name})` }));
      expect(fieldBox.x + fieldBox.width).toBeLessThanOrEqual(rootBox.x + rootBox.width + 0.5);
      expect(fieldBox.x + fieldBox.width).toBeLessThanOrEqual(noteBox.x);
      const toggle = combobox.locator('.ui-combobox__button');
      await expect(toggle).toBeVisible();
      const toggleBox = await toggle.boundingBox();
      expect((toggleBox?.x ?? 0) + (toggleBox?.width ?? 0)).toBeLessThanOrEqual(
        fieldBox.x + fieldBox.width + 0.5,
      );
      if (name.endsWith('chosen')) {
        await expect(combobox.getByRole('button', { name: 'Clear' })).toBeInViewport({
          ratio: 1,
        });
      }
      const input = combobox.getByRole('combobox');
      await input.click();
      await input.fill('Ch');
      await expect(page.getByRole('option', { name: 'Cherry' })).toBeVisible();
      await page.keyboard.press('Escape');
      await page.keyboard.press('Escape');
    }
  });
}

test('UIC-COMBOBOX-3.1 UIC-PORTAL-1.8 names chips from aria-labelledby inside a shadow root', async ({
  page,
  lab,
}) => {
  await lab.open('combobox', { section: 'Inside a shadow root' });
  const demo = page.locator('[data-lab-demo="shadow-combobox"]');
  await demo.scrollIntoViewIfNeeded();
  await expect(demo.getByRole('grid', { name: 'Cities to visit selected values' })).toBeVisible();
});

test('UIC-COMBOBOX-1.1 keeps the list button at the trailing edge, centred, beside wrapping chips', async ({
  page,
  lab,
}) => {
  await lab.open('combobox', { section: 'Chips by size' });
  const section = page.locator('[data-lab-section="Chips by size"]');
  const measure = () =>
    section.locator('.ui-combobox__field').evaluateAll((fields) =>
      fields.map((field) => {
        const frame = field.getBoundingClientRect();
        const button = field.querySelector('.ui-combobox__button')?.getBoundingClientRect();
        const isRtl = getComputedStyle(field).direction === 'rtl';
        const trailingGap = isRtl
          ? (button?.left ?? 0) - frame.left
          : frame.right - (button?.right ?? 0);
        const middle = (button?.top ?? 0) + (button?.height ?? 0) / 2;
        return {
          label: field.querySelector('input')?.getAttribute('aria-label') ?? '',
          trailingGap,
          offCentre: Math.abs(middle - (frame.top + frame.height / 2)),
          tall: frame.height,
        };
      }),
    );
  const fields = await measure();
  expect(fields).toHaveLength(16);
  for (const field of fields) {
    expect(field.trailingGap, field.label).toBeCloseTo(fields[0]?.trailingGap ?? 0, 0);
    expect(field.offCentre, field.label).toBeLessThan(1);
  }
  // Four chips wrap in the narrow column, and the button still keeps its place.
  const many = fields.filter(({ label }) => label.startsWith('Cities many'));
  expect(many.some(({ tall }) => tall > 40)).toBe(true);
  // Typed text adds the clear button beside the list button, both inside the frame.
  const input = page.getByRole('combobox', { name: 'Cities many md' });
  await input.fill('Qu');
  const field = section.locator('.ui-combobox__field').filter({ has: input });
  const boxes = await field.evaluate((element) => {
    const frame = element.getBoundingClientRect();
    const clear = element.querySelector('.ui-combobox__clear')?.getBoundingClientRect();
    const button = element.querySelector('.ui-combobox__button')?.getBoundingClientRect();
    return { frame: frame.right, clear: clear?.right ?? 0, button: button?.left ?? 0 };
  });
  expect(boxes.clear).toBeLessThanOrEqual(boxes.button + 0.5);
  await input.press('Escape');
  await lab.expectAccessible();
});

test('UIC-COMBOBOX-5.5 ends the list header 6px below its field, populated or empty', async ({
  page,
  lab,
}) => {
  await lab.open('combobox', { section: 'Filter in the list header' });
  const input = labSection(page, 'Filter in the list header').getByRole('combobox', {
    name: 'City by first letters',
  });
  await input.click();
  await page.keyboard.press('ArrowDown');
  const header = page.locator('.ui-combobox__list-header');
  const gapBelow = () =>
    header.evaluate((element) => {
      const control = element.querySelector('.ui-field__control')?.getBoundingClientRect();
      const box = element.getBoundingClientRect();
      // The header's bottom border is 1px.
      return box.bottom - 1 - (control?.bottom ?? 0);
    });
  expect(await gapBelow()).toBeCloseTo(6, 0);
  // No city starts with "x": the empty list keeps the same header.
  await page.getByRole('textbox', { name: 'Starts with' }).fill('x');
  await expect(page.getByRole('listbox').getByRole('option', { name: 'Paris' })).toHaveCount(0);
  await expect(header).toBeVisible();
  expect(await gapBelow()).toBeCloseTo(6, 0);
});

test('UIC-COMBOBOX-1.5 keeps its height in a grid row beside a taller field', async ({
  page,
  lab,
}) => {
  await lab.open('combobox', { section: 'Narrow rows' });
  const fields = page.locator('[data-lab-row^="grid"] .ui-combobox__field');
  await expect(fields).toHaveCount(2);
  for (const field of await fields.all()) {
    expect((await boxOf(field)).height).toBe(await controlHeight(page, 'md'));
  }
});

test('UIC-COMBOBOX-1.1 UIC-LABS-3.5 writes its prompt in the muted color', async ({
  page,
  lab,
}) => {
  for (const [name, input] of [
    ['combobox', '.ui-combobox__input[placeholder]'],
    ['text-field', '.ui-text-field__input[placeholder]'],
  ] as const) {
    await lab.open(name, { stylesheet: 'shadcn', theme: 'dark' });
    const [prompt, muted] = await page
      .locator(input)
      .first()
      .evaluate((node) => {
        node.style.borderColor = 'var(--ref-muted)';
        return [getComputedStyle(node, '::placeholder').color, getComputedStyle(node).borderColor];
      });
    expect(prompt, name).toBe(muted);
  }
});

test('UIC-COMBOBOX-5.9 goes from the input into the list header and back with Tab', async ({
  page,
  lab,
}) => {
  await lab.open('combobox');
  const section = labSection(page, 'Filter in the list header');
  const input = section.getByRole('combobox', { name: 'City by first letters' });
  await input.click();
  await page.keyboard.press('ArrowDown');
  const listbox = page.getByRole('listbox');
  await expect(listbox).toBeVisible();
  await page.keyboard.press('Tab');
  const filter = page.getByRole('textbox', { name: 'Starts with' });
  await expect(filter).toBeFocused();
  await page.keyboard.type('P');
  await expect(listbox.getByRole('option', { name: 'Paris' })).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(input).toBeFocused();
  await expect(listbox).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(listbox).toHaveCount(0);
  await expect(input).not.toBeFocused();
});

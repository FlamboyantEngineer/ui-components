import type { Locator, Page } from '@playwright/test';
import { pasteText } from './clipboard.js';
import { cellSelector, expect, familySelector, labSection, matrixCell, test } from './fixtures.js';
import { boxOf, characterLefts, drag } from './rects.js';

function cell(page: Page, wrap: string, state: string, size: string): Locator {
  return page.locator(
    `${familySelector('surface')} ${cellSelector(`wrap=${wrap} state=${state} size=${size}`)}`,
  );
}

function editor(page: Page, name: string): Locator {
  return page.locator(`${familySelector('surface')} [data-lab-editor="${name}"]`);
}

const metrics = (locator: Locator) =>
  locator.evaluate((node) => {
    const style = getComputedStyle(node);
    return [style.fontSize, style.lineHeight, style.paddingTop, style.paddingLeft];
  });

test.describe('Code Editor lab', () => {
  test('UIC-CODE-EDITOR-12.1 colors no part of a word with accents', async ({ page, lab }) => {
    await lab.open('code-editor', {
      section: ['Names with accents', 'Editing keys, search and completion sources'],
    });
    const colored = page.locator('[data-lab-editor="accents"] [data-token]');
    await expect(colored).toHaveText(['const', '"ripe"', 'if', '3']);
    const editing = editor(page, 'editing');
    await editing.getByRole('textbox', { name: 'Editable source' }).fill('ifé + é1 + if');
    await expect(editing.locator('[data-token="keyword"]')).toHaveText(['if']);
    await expect(editing.locator('[data-token="number"]')).toHaveCount(0);
  });

  test('UIC-CODE-EDITOR-6.3 keeps outdented endpoints on their line and replaces a selection within one line', async ({
    page,
    lab,
  }) => {
    await lab.open('code-editor', { section: 'Editing keys, search and completion sources' });
    const input = editor(page, 'editing').getByRole('textbox', { name: 'Editable source' });
    await input.fill('one\n    two');
    await input.evaluate((element: HTMLTextAreaElement) => element.setSelectionRange(6, 6));
    await input.press('Shift+Tab');
    await expect(input).toHaveValue('one\ntwo');
    expect(
      await input.evaluate((element: HTMLTextAreaElement) => [
        element.selectionStart,
        element.selectionEnd,
      ]),
    ).toEqual([4, 4]);
    await input.evaluate((element: HTMLTextAreaElement) => element.setSelectionRange(4, 7));
    await input.press('Tab');
    await expect(input).toHaveValue('one\n    ');
    expect(
      await input.evaluate((element: HTMLTextAreaElement) => [
        element.selectionStart,
        element.selectionEnd,
      ]),
    ).toEqual([8, 8]);
  });
  test('UIC-CODE-EDITOR-4.2 suspends suggestions throughout input-method composition', async ({
    page,
    lab,
  }) => {
    await lab.open('code-editor', { section: 'Completions' });
    const completing = editor(page, 'completions');
    const input = completing.getByRole('textbox', { name: 'Source with completions' });
    const suggestions = page.getByRole('listbox', { name: 'Suggestions' });
    await input.fill('fruit.');
    await expect(suggestions).toBeVisible();
    await input.dispatchEvent('compositionstart');
    await expect(suggestions).toBeHidden();
    await input.fill('fruit.r');
    await input.dispatchEvent('keydown', { key: 'Enter', isComposing: true });
    await expect(input).toHaveValue('fruit.r');
    await expect(suggestions).toBeHidden();
    await expect(
      page.locator(`${familySelector('surface')} [data-lab-output="completions"]`),
    ).toHaveText('fruit.r');
    await input.dispatchEvent('compositionend', { data: 'r' });
    await expect(suggestions.getByRole('option', { selected: true })).toHaveText(
      'fruit.ripe Whether the fruit is ripe',
    );
    await expect(input).toBeFocused();
    expect(await input.evaluate((element: HTMLTextAreaElement) => element.selectionStart)).toBe(7);
    await input.dispatchEvent('compositionstart');
    await expect(suggestions).toBeHidden();
    await input.dispatchEvent('compositionend', { data: '' });
    await expect(suggestions).toBeVisible();
    await input.press('Tab');
    await expect(input).toHaveValue('fruit.ripe');
    await expect(input).toBeFocused();
    await expect(suggestions).toBeHidden();
  });

  test('UIC-CODE-EDITOR-4.2 keeps completions while a controlled table cell updates', async ({
    page,
    lab,
  }) => {
    await lab.open('code-editor', { section: 'Completions in a table cell' });
    const source = page.getByRole('textbox', { name: 'Cell expression', exact: true });
    await source.fill('');
    await source.pressSequentially('fru');
    await expect(source).toHaveValue('fru');
    await expect(source).toBeFocused();
    await expect(page.getByRole('option', { name: 'fruit.count', exact: true })).toBeVisible();
    await source.press('Tab');
    await expect(source).toHaveValue('fruit.count');
    await expect(source).toBeFocused();
  });

  test('UIC-CODE-EDITOR-7.2 UIC-CODE-EDITOR-7.3 replaces literal Unicode ranges without shifting source offsets', async ({
    page,
    lab,
  }) => {
    await lab.open('code-editor', { section: 'Source boundaries' });
    const target = editor(page, 'boundaries');
    const input = target.getByRole('textbox', { name: 'Boundary source' });
    await input.press('Control+f');
    await target.getByRole('searchbox', { name: 'Find' }).fill('apple');
    await expect
      .poll(async () => (await target.locator('.ui-code-editor__match').allTextContents()).join(''))
      .toBe('appleAPPLE');
    await target.getByRole('textbox', { name: 'Replace with' }).fill('pear');
    await target.getByRole('button', { name: 'Replace all', exact: true }).click();
    await expect(input).toHaveValue('İ pear pear\n([})');
  });

  test('UIC-CODE-EDITOR-6.5 rejects a mismatched pair nested inside the bracket at the caret', async ({
    page,
    lab,
  }) => {
    await lab.open('code-editor', { section: 'Source boundaries' });
    const target = editor(page, 'boundaries');
    const input = target.getByRole('textbox', { name: 'Boundary source' });
    await input.focus();
    await input.press('Control+End');
    await expect(target.locator('.ui-code-editor__bracket')).toHaveText([')']);
    await expect(target.locator('.ui-code-editor__bracket')).toHaveAttribute(
      'data-unmatched',
      'true',
    );
  });

  test('UIC-CODE-EDITOR-1.1 UIC-CODE-EDITOR-1.2 lays the transparent text area exactly over the highlighted copy', async ({
    page,
    lab,
  }) => {
    await lab.open('code-editor', { section: 'Sizes, wrapping and states' });
    const target = cell(page, 'soft', 'resting', 'md');
    const input = target.getByRole('textbox', { name: 'Source' });
    const highlight = target.locator('.ui-code-editor__highlight');
    expect(await boxOf(input)).toEqual(await boxOf(highlight));
    await expect(input).toHaveCSS('color', 'rgba(0, 0, 0, 0)');
    const keyword = target.locator('.ui-code-editor__token[data-token="keyword"]').first();
    await expect(keyword).toHaveText('let');
    await expect(keyword).toHaveCSS('color', 'rgb(9, 105, 218)');
    await input.click();
    await page.keyboard.press('Control+Home');
    await page.keyboard.type('let ');
    await expect(highlight).toContainText('let // Pick a basket');
    const first = target.locator('.ui-code-editor__token').first();
    await expect(first).toHaveText('let');
    await lab.expectAccessible();
  });

  test('UIC-CODE-EDITOR-1.3 keeps the gutter and the highlighting at the input scroll offset', async ({
    page,
    lab,
  }) => {
    await lab.open('code-editor', { section: 'Long source' });
    const long = editor(page, 'long');
    const input = long.getByRole('textbox', { name: 'Long source' });
    await input.evaluate((element) => {
      element.scrollTop = 240;
      element.scrollLeft = 30;
    });
    const highlight = long.locator('.ui-code-editor__highlight');
    await expect.poll(() => highlight.evaluate((element) => element.scrollTop)).toBe(240);
    expect(await highlight.evaluate((element) => element.scrollLeft)).toBe(30);
    const gutter = long.locator('.ui-code-editor__gutter');
    expect(await gutter.evaluate((element) => element.scrollTop)).toBe(240);
    // The first row below the scrolled-off part, whatever the size's line height.
    const lineHeight = await input.evaluate((element) =>
      Number.parseFloat(getComputedStyle(element).lineHeight),
    );
    const row = long.locator('.ui-code-editor__line').nth(Math.ceil(240 / lineHeight));
    const line = await boxOf(row);
    const surface = await boxOf(long.locator('.ui-code-editor__surface'));
    expect(line.y).toBeGreaterThanOrEqual(surface.y);
  });

  test('UIC-CODE-EDITOR-1.4 sets the starting height by size and scrolls long lines only without wrapping', async ({
    page,
    lab,
  }) => {
    await lab.open('code-editor', { section: 'Sizes, wrapping and states' });
    const heights = [];
    for (const size of ['sm', 'md', 'lg']) {
      heights.push(
        (await boxOf(cell(page, 'soft', 'resting', size).locator('.ui-code-editor__surface')))
          .height,
      );
    }
    expect(heights).toEqual([120, 180, 280]);
    const overflow = (wrap: string) =>
      cell(page, wrap, 'resting', 'md')
        .getByRole('textbox')
        .evaluate((element) => element.scrollWidth > element.clientWidth);
    expect(await overflow('soft')).toBe(false);
    expect(await overflow('off')).toBe(true);
  });

  test('UIC-CODE-EDITOR-2.1 UIC-CODE-EDITOR-2.2 numbers lines and keeps one number for a wrapped line', async ({
    page,
    lab,
  }) => {
    await lab.open('code-editor', { section: 'Toolbar' });
    const toolbar = editor(page, 'toolbar');
    const input = toolbar.getByRole('textbox', { name: 'Sample source' });
    const gutter = toolbar.locator('.ui-code-editor__gutter');
    const width = await input.evaluate((element) => element.clientWidth);
    await expect(gutter).toHaveCSS('--ui-code-editor-text-width', `${width}px`);
    await expect(toolbar.locator('.ui-code-editor__line-number')).toHaveText(['1', '2', '3', '4']);
    const wrapped = toolbar.locator('.ui-code-editor__line').nth(3);
    expect((await boxOf(wrapped)).height).toBeGreaterThanOrEqual(36);
    const fourthToken = toolbar.locator('.ui-code-editor__token', { hasText: 'orchard' });
    const tokenBottom = (await boxOf(fourthToken)).y + (await boxOf(fourthToken)).height;
    const rowBottom = (await boxOf(wrapped)).y + (await boxOf(wrapped)).height;
    expect(Math.abs(tokenBottom - rowBottom)).toBeLessThanOrEqual(3);
    await toolbar.getByRole('button', { name: 'Wrap' }).click();
    await expect(toolbar).toHaveAttribute('data-wrap', 'off');
    await expect.poll(async () => (await boxOf(wrapped)).height).toBe(18);
    await expect(toolbar.locator('[data-lab-output="lines"]')).toHaveText('4 lines');
  });

  test('UIC-CODE-EDITOR-2.3 numbers an excerpt from its first line and marks the lines its diagnostics name', async ({
    page,
    lab,
  }) => {
    await lab.open('code-editor', { section: 'Excerpt' });
    const excerpt = editor(page, 'excerpt');
    const numbers = excerpt.locator('.ui-code-editor__line-number');
    await expect(numbers.first()).toHaveText('41');
    await expect(numbers.last()).toHaveText('45');
    await expect(excerpt.locator('.ui-code-editor__line[data-severity="warning"]')).toHaveCount(1);
    await expect(
      excerpt.locator(
        '.ui-code-editor__line[data-severity="warning"] .ui-code-editor__line-number',
      ),
    ).toHaveText('43');
    await expect(excerpt.locator('.ui-code-editor__mark')).toHaveText(['baskit']);
    await expect(excerpt.locator('.ui-code-editor__diagnostic')).toHaveText([
      '43:27 Unknown name "baskit".',
    ]);
    const input = excerpt.getByRole('textbox', { name: 'Excerpt' });
    await input.focus();
    await page.keyboard.press('F8');
    await expect(page.getByRole('tooltip')).toContainText('Unknown name "baskit".');
  });

  test('UIC-CODE-EDITOR-3.1 UIC-CODE-EDITOR-3.2 lists live diagnostics and clears them when fixed', async ({
    page,
    lab,
  }) => {
    await lab.open('code-editor', { section: 'Live diagnostics' });
    const checked = editor(page, 'diagnostics');
    const input = checked.getByRole('textbox', { name: 'Checked source' });
    await expect(checked).toHaveAttribute('data-invalid', 'true');
    await expect(input).toHaveAttribute('aria-invalid', 'true');
    await expect(checked.locator('.ui-code-editor__diagnostic')).toHaveText(['1:13 Unclosed "(".']);
    await expect(checked.locator('.ui-code-editor__diagnostic')).toHaveCSS(
      'color',
      'rgb(207, 34, 46)',
    );
    await expect(checked.locator('.ui-code-editor__line').first()).toHaveAttribute(
      'data-severity',
      'error',
    );
    await expect(input).toHaveAccessibleDescription('1:13 Unclosed "(".');
    await input.click();
    await page.keyboard.press('Control+End');
    await page.keyboard.type(')');
    await expect(checked.locator('.ui-code-editor__diagnostic')).toHaveCount(0);
    await expect(checked).not.toHaveAttribute('data-invalid');
    await expect(input).not.toHaveAttribute('aria-invalid');
  });

  test('UIC-CODE-EDITOR-4.2 UIC-CODE-EDITOR-4.3 UIC-CODE-EDITOR-4.4 UIC-CODE-EDITOR-4.5 completes the word at the caret', async ({
    page,
    lab,
  }) => {
    await lab.open('code-editor', { section: 'Completions' });
    const completing = editor(page, 'completions');
    const input = completing.getByRole('textbox', { name: 'Source with completions' });
    await input.click();
    await page.keyboard.press('End');
    await page.keyboard.type('fruit.');
    const list = page.getByRole('listbox', { name: 'Suggestions' });
    await expect(list).toBeVisible();
    await expect(list.getByRole('option')).toHaveCount(3);
    await expect(list.getByRole('option').first()).toHaveAttribute('aria-selected', 'true');
    const caret = await boxOf(completing.locator('.ui-code-editor__caret'));
    const popover = await boxOf(page.locator('.ui-code-editor__popover'));
    expect(popover.y).toBeGreaterThanOrEqual(caret.y + caret.height);
    expect(popover.y - (caret.y + caret.height)).toBeLessThan(8);
    expect(Math.abs(popover.x - caret.x)).toBeLessThan(12);
    await page.keyboard.press('ArrowDown');
    await expect(list.getByRole('option', { selected: true })).toContainText('fruit.ripe');
    await page.keyboard.press('Enter');
    await expect(list).toBeHidden();
    await expect(input).toBeFocused();
    await expect(
      page.locator(`${familySelector('surface')} [data-lab-output="completions"]`),
    ).toHaveText('let total = fruit.ripe');
    await page.keyboard.type(' and b');
    await expect(list.getByRole('option')).toHaveText([
      'basket The chosen basket',
      'fruit.bruised Whether any fruit is bruised',
    ]);
    await page.keyboard.press('Escape');
    await expect(list).toBeHidden();
    await expect(input).toHaveValue('let total = fruit.ripe and b');
  });

  test('UIC-CODE-EDITOR-6.1 UIC-CODE-EDITOR-6.2 UIC-CODE-EDITOR-6.3 UIC-CODE-EDITOR-6.4 UIC-CODE-EDITOR-6.5 edits with indentation, pairs and undo', async ({
    page,
    lab,
  }) => {
    await lab.open('code-editor', { section: 'Editing keys, search and completion sources' });
    const editing = editor(page, 'editing');
    const input = editing.getByRole('textbox', { name: 'Editable source' });
    const start = 'let basket = pick(fruit.ripe, "pears", "plums")\nif (fruit.count > 12) {\n';
    await input.click();
    await page.keyboard.press('Control+End');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('End');
    await page.keyboard.press('Enter');
    await expect(input).toHaveValue(`${start}  return basket\n  \n}`);
    await page.keyboard.press('Control+z');
    await expect(input).toHaveValue(`${start}  return basket\n}`);
    await page.keyboard.press('Control+End');
    await page.keyboard.press('Enter');
    await page.keyboard.type('pick(');
    await expect(input).toHaveValue(`${start}  return basket\n}\npick()`);
    await expect(editing.locator('.ui-code-editor__bracket')).toHaveText(['(', ')']);
    await page.keyboard.type('"a")');
    await expect(input).toHaveValue(`${start}  return basket\n}\npick("a")`);
    await page.keyboard.press('Home');
    await page.keyboard.press('Tab');
    await expect(input).toHaveValue(`${start}  return basket\n}\n    pick("a")`);
    await page.keyboard.press('Shift+Tab');
    await expect(input).toHaveValue(`${start}  return basket\n}\npick("a")`);
    await expect(input).toBeFocused();
    await page.keyboard.press('Escape');
    await page.keyboard.press('Tab');
    await expect(
      page.locator(`${familySelector('surface')} [data-lab-after="editing"]`),
    ).toBeFocused();
  });

  test('UIC-CODE-EDITOR-4.6 UIC-CODE-EDITOR-4.7 UIC-CODE-EDITOR-4.8 completes from a source with kinds, documentation and snippets', async ({
    page,
    lab,
  }) => {
    await lab.open('code-editor', { section: 'Editing keys, search and completion sources' });
    const editing = editor(page, 'editing');
    const input = editing.getByRole('textbox', { name: 'Editable source' });
    await input.click();
    await page.keyboard.press('Control+End');
    await page.keyboard.press('Enter');
    await page.keyboard.type('let n = fruit.');
    const list = page.getByRole('listbox', { name: 'Suggestions' });
    await expect(list.getByRole('option')).toHaveCount(4);
    await expect(list.getByRole('option').first()).toHaveAttribute('data-kind', 'property');
    const documentation = page.locator('.ui-completion-list__documentation');
    await expect(documentation).toHaveText(/How many fruit are in the basket/);
    await expect(list.getByRole('option').first()).toHaveAccessibleDescription(/How many fruit/);
    await page.keyboard.type('we');
    await expect(list.getByRole('option')).toHaveText(['weigh weigh(unit)']);
    await page.keyboard.press('Enter');
    await page.keyboard.type('kg');
    await expect(input).toHaveValue(/\nlet n = fruit\.weigh\(kg\)$/);
    await page.keyboard.press('Control+End');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Control+Space');
    await expect(list.getByRole('option')).toHaveCount(4);
    await page.keyboard.type('pi');
    await expect(list.getByRole('option')).toHaveText(['pick pick(test, yes, no)']);
    await page.keyboard.press('Enter');
    await expect(input).toHaveValue(/\npick\(test, yes, no\)$/);
    await page.keyboard.type('ripe');
    await page.keyboard.press('Tab');
    await page.keyboard.type('1');
    await page.keyboard.press('Tab');
    await page.keyboard.type('2');
    await expect(input).toHaveValue(/\npick\(ripe, 1, 2\)$/);
    await lab.expectAccessible();
  });

  test('UIC-CODE-EDITOR-4.2 UIC-CODE-EDITOR-4.3 UIC-CODE-EDITOR-4.4 tours autocomplete from a word list', async ({
    page,
    lab,
  }) => {
    await lab.open('code-editor', { section: 'Autocomplete' });
    const words = editor(page, 'autocomplete-words');
    const input = words.getByRole('textbox', { name: 'Autocomplete from a word list' });
    const list = page.getByRole('listbox', { name: 'Suggestions' });
    await input.click();
    await page.keyboard.press('End');
    await page.keyboard.press('Control+Space');
    await expect(list.getByRole('option').first()).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(list).toBeHidden();
    await page.keyboard.type('ba');
    await list.getByRole('option', { name: /basket/ }).click();
    await expect(list).toBeHidden();
    await expect(input).toBeFocused();
    await expect(
      page.locator(`${familySelector('surface')} [data-lab-output="autocomplete-words"]`),
    ).toHaveText('let total = basket');
  });

  test('UIC-CODE-EDITOR-4.6 UIC-CODE-EDITOR-4.8 tours autocomplete from an asynchronous source with a snippet', async ({
    page,
    lab,
  }) => {
    await lab.open('code-editor', { section: 'Autocomplete' });
    const market = editor(page, 'autocomplete-market');
    const input = market.getByRole('textbox', { name: 'Autocomplete from an asynchronous source' });
    const list = page.getByRole('listbox', { name: 'Suggestions' });
    await input.click();
    await page.keyboard.press('Control+End');
    await page.keyboard.type('p');
    await expect(list.getByRole('option')).toHaveText([
      'plums Stall 4',
      'pears Stall 2',
      'peaches Stall 7',
    ]);
    await page.keyboard.press('Escape');
    await page.keyboard.press('Backspace');
    await page.keyboard.type('or');
    await expect(list.getByRole('option')).toHaveText(['order order(stall, crates)']);
    await page.keyboard.press('Enter');
    await page.keyboard.type('plums');
    await page.keyboard.press('Tab');
    await page.keyboard.type('3');
    await expect(input).toHaveValue('// Ask the market\norder(plums, 3)');
  });

  test('UIC-CODE-EDITOR-4.5 keeps the list below the caret near the viewport bottom when it must not flip', async ({
    page,
    lab,
  }) => {
    // The whole lab, for a page long enough to put the field at the viewport's bottom.
    await lab.open('code-editor');
    const viewport = page.viewportSize();
    if (!viewport) throw new Error('no viewport');
    const openNearBottom = async (name: string, label: string) => {
      const surface = editor(page, name);
      const input = surface.getByRole('textbox', { name: label });
      await input.evaluate((node) => node.scrollIntoView({ block: 'end' }));
      await page.evaluate(() => window.scrollBy(0, -24));
      await input.focus();
      await page.keyboard.press('End');
      await page.keyboard.press('Control+Space');
      await expect(page.getByRole('listbox', { name: 'Suggestions' })).toBeVisible();
      const caret = await boxOf(surface.locator('.ui-code-editor__caret'));
      const popover = await boxOf(page.locator('.ui-code-editor__popover'));
      await page.keyboard.press('Escape');
      return { caret, popover };
    };
    const flipping = await openNearBottom('autocomplete-words', 'Autocomplete from a word list');
    expect(flipping.popover.y + flipping.popover.height).toBeLessThanOrEqual(flipping.caret.y + 1);
    await expect(async () => {
      const { caret, popover } = await openNearBottom(
        'autocomplete-below',
        'Autocomplete below the caret only',
      );
      expect(popover.y).toBeGreaterThanOrEqual(caret.y + caret.height - 1);
      expect(popover.y + popover.height).toBeLessThanOrEqual(viewport.height + 1);
    }).toPass();
  });

  for (const size of ['sm', 'md', 'lg'] as const) {
    test(`UIC-CODE-EDITOR-4.5 keeps the list open at the caret after the ${size} editor scrolls`, async ({
      page,
      lab,
    }) => {
      await lab.open('code-editor', { section: 'Autocomplete' });
      const scrolled = editor(page, `autocomplete-${size}`);
      const input = scrolled.getByRole('textbox', { name: `Autocomplete at size ${size}` });
      const list = page.getByRole('listbox', { name: 'Suggestions' });
      await input.click();
      await page.keyboard.press('Control+End');
      await page.keyboard.type(' ba');
      await expect(list).toBeVisible();
      expect(await input.evaluate((node) => node.scrollTop)).toBeGreaterThan(0);
      // Still open a moment later, after the layers followed the text area's scroll.
      // oxlint-disable-next-line playwright/no-wait-for-timeout -- proves the list stays open after the layers follow the scroll
      await page.waitForTimeout(200);
      await expect(list).toBeVisible();
      const caret = await boxOf(scrolled.locator('.ui-code-editor__caret'));
      const popover = await boxOf(page.locator('.ui-code-editor__popover'));
      const below = popover.y - (caret.y + caret.height);
      const above = caret.y - (popover.y + popover.height);
      expect(Math.min(Math.abs(below), Math.abs(above))).toBeLessThan(8);
      expect(Math.abs(popover.x - caret.x)).toBeLessThan(12);
      await page.keyboard.press('Enter');
      await expect(input).toHaveValue(/ basket$/);
    });
  }

  test('UIC-CODE-EDITOR-4.8 ends snippet stepping after an undo and on Escape then Tab', async ({
    page,
    lab,
  }) => {
    await lab.open('code-editor', { section: 'Editing keys, search and completion sources' });
    const input = editor(page, 'editing').getByRole('textbox', { name: 'Editable source' });
    const selection = () =>
      input.evaluate((area: HTMLTextAreaElement) =>
        area.value.slice(area.selectionStart, area.selectionEnd),
      );
    await input.click();
    await page.keyboard.press('Control+End');
    await page.keyboard.press('Enter');
    // Enter inserts only once the list is on screen for the current lookup (UIC-COMPLETION-LIST-2.8):
    // wait for that list's option, not one in a list still leaving from an earlier lookup.
    const shownOption = page
      .locator('.ui-code-editor__popover:not([data-exiting])')
      .getByRole('option', { name: /pick/ });
    await page.keyboard.press('Control+Space');
    await page.keyboard.type('pi');
    await expect(shownOption).toBeVisible();
    await page.keyboard.press('Enter');
    await expect(input).toHaveValue(/\npick\(test, yes, no\)$/);
    await expect(shownOption).toHaveCount(0);
    await page.keyboard.press('Control+z');
    await expect(input).not.toHaveValue(/pick\(test/);
    expect(await selection()).toBe('pi');
    // Tab replaces the restored single-line selection, rather than stepping an undone snippet.
    await page.keyboard.press('Tab');
    await expect(input).toHaveValue(/\n {4}$/);
    expect(await selection()).toBe('');
    expect(await input.evaluate((area: HTMLTextAreaElement) => area.selectionStart)).toBe(
      (await input.inputValue()).length,
    );
    await page.keyboard.press('End');
    await page.keyboard.press('Control+Space');
    await page.keyboard.type('pi');
    await expect(shownOption).toBeVisible();
    await page.keyboard.press('Enter');
    await expect(input).toHaveValue(/pick\(test, yes, no\)$/);
    await page.keyboard.press('Escape');
    await page.keyboard.press('Tab');
    await expect(input).not.toBeFocused();
  });

  test('UIC-CODE-EDITOR-7.1 UIC-CODE-EDITOR-7.2 UIC-CODE-EDITOR-7.3 UIC-CODE-EDITOR-7.4 finds and replaces in the source', async ({
    page,
    lab,
  }) => {
    await lab.open('code-editor', { section: 'Editing keys, search and completion sources' });
    const editing = editor(page, 'editing');
    const input = editing.getByRole('textbox', { name: 'Editable source' });
    await input.click();
    await page.keyboard.press('Control+Home');
    await page.keyboard.press('Control+f');
    const find = editing.getByRole('searchbox', { name: 'Find' });
    await expect(find).toBeFocused();
    await expect(editing.locator('.ui-code-editor__search')).toHaveClass(/ui-find-bar/);
    await page.keyboard.type('BASKET');
    const status = editing.locator('.ui-find-bar__status');
    await expect(status).toHaveText('1 of 2');
    await expect(editing.locator('.ui-code-editor__match')).toHaveCount(2);
    await expect(editing.locator('.ui-code-editor__match[data-current]')).toHaveCSS(
      'outline-style',
      'solid',
    );
    await page.keyboard.press('Enter');
    await expect(status).toHaveText('2 of 2');
    await lab.expectAccessible();
    await editing.getByRole('textbox', { name: 'Replace with' }).fill('crate');
    await editing.getByRole('button', { name: 'Replace all' }).click();
    await expect(input).toHaveValue(/^let crate = [^]*return crate\n\}$/);
    await expect(status).toHaveText('No results');
    await find.press('Escape');
    await expect(editing.locator('.ui-code-editor__search')).toHaveCount(0);
    await expect(input).toBeFocused();
  });

  test('UIC-CODE-EDITOR-6.1 UIC-CODE-EDITOR-7.4 undoes and redoes replacements made from the search bar', async ({
    page,
    lab,
  }) => {
    await lab.open('code-editor', { section: 'Editing keys, search and completion sources' });
    const editing = editor(page, 'editing');
    const input = editing.getByRole('textbox', { name: 'Editable source' });
    const original = await input.inputValue();
    await input.click();
    await page.keyboard.press('Control+End');
    await page.keyboard.type(' // ok');
    const typed = `${original} // ok`;
    await expect(input).toHaveValue(typed);

    await page.keyboard.press('Control+f');
    const find = editing.getByRole('searchbox', { name: 'Find' });
    await page.keyboard.type('basket');
    await editing.getByRole('textbox', { name: 'Replace with' }).fill('crate');
    const replace = editing.getByRole('button', { name: 'Replace', exact: true });
    await replace.click();
    const once = typed.replace('basket', 'crate');
    await expect(input).toHaveValue(once);
    await expect(replace).toBeFocused();
    const replaceAll = editing.getByRole('button', { name: 'Replace all' });
    await replaceAll.click();
    const all = typed.replaceAll('basket', 'crate');
    await expect(input).toHaveValue(all);
    // Nothing is left to replace, so the disabled buttons hand focus to the find box.
    await expect(replaceAll).toBeDisabled();
    await expect(find).toBeFocused();
    await expect(find).toHaveValue('basket');

    await find.press('Escape');
    await expect(input).toBeFocused();
    await page.keyboard.press('Control+z');
    await expect(input).toHaveValue(once);
    await page.keyboard.press('Control+z');
    await expect(input).toHaveValue(typed);
    await page.keyboard.press('Control+Shift+z');
    await expect(input).toHaveValue(once);
    await page.keyboard.press('Control+Shift+z');
    await expect(input).toHaveValue(all);
  });

  test('UIC-CODE-EDITOR-1.1 UIC-CODE-EDITOR-6.1 UIC-CODE-EDITOR-7.4 edits imported line endings at native offsets', async ({
    page,
    lab,
  }) => {
    await lab.open('code-editor', { section: 'Imported line endings' });
    const imported = editor(page, 'line-endings');
    const input = imported.getByRole('textbox', { name: 'Imported source' });
    const find = imported.getByRole('searchbox', { name: 'Find' });
    const original = 'first\nbasket here\nbasket end';
    await expect(imported.locator('.ui-code-editor__line-number')).toHaveCount(3);
    await expect(input).toHaveValue(original);
    await input.press('Control+Home');
    await input.press('Control+f');
    await find.fill('basket');
    await find.press('Escape');
    await expect(input).toBeFocused();
    expect(
      await input.evaluate((node: HTMLTextAreaElement) =>
        node.value.slice(node.selectionStart, node.selectionEnd),
      ),
    ).toBe('basket');
    await input.press('Control+f');
    await imported.getByRole('textbox', { name: 'Replace with' }).fill('crate');
    await imported.getByRole('button', { name: 'Replace', exact: true }).click();
    await expect(input).toHaveValue('first\ncrate here\nbasket end');
    await imported.getByRole('button', { name: 'Replace all' }).click();
    await expect(input).toHaveValue('first\ncrate here\ncrate end');
    await find.press('Escape');
    await input.press('Control+z');
    await expect(input).toHaveValue('first\ncrate here\nbasket end');
    await input.press('Control+z');
    await expect(input).toHaveValue(original);
    await page.getByRole('button', { name: 'Load CR source' }).click();
    await expect(imported.locator('.ui-code-editor__line-number')).toHaveCount(3);
    await input.press('Control+Home');
    await input.press('Control+f');
    await find.fill('basket');
    await imported.getByRole('button', { name: 'Replace all' }).click();
    await expect(input).toHaveValue('first\ncrate here\ncrate end');
  });

  test('UIC-CODE-EDITOR-3.4 UIC-CODE-EDITOR-3.5 UIC-CODE-EDITOR-3.6 underlines problems with hover tips and F8', async ({
    page,
    lab,
  }) => {
    await lab.open('code-editor', { section: 'Problems and hover tips' });
    const problems = editor(page, 'problems');
    const input = problems.getByRole('textbox', { name: 'Source with problems' });
    const marks = problems.locator('.ui-code-editor__mark');
    await expect(marks).toHaveText(['"apples"', 'baskit']);
    await problems.scrollIntoViewIfNeeded();
    await expect(marks.nth(1)).toHaveCSS('text-decoration-style', 'wavy');
    const mark = await boxOf(marks.nth(1));
    await page.mouse.move(mark.x + mark.width / 2, mark.y + mark.height / 2);
    const tip = page.getByRole('tooltip');
    await expect(tip).toHaveText('Unknown name "baskit". Did you mean "basket"?');
    const popover = await boxOf(page.locator('.ui-code-editor__tooltip'));
    expect(popover.y + popover.height).toBeLessThanOrEqual(mark.y + 1);
    await lab.expectAccessible();
    const word = await boxOf(problems.locator('.ui-code-editor__token', { hasText: /^basket$/ }));
    await page.mouse.move(word.x + 4, word.y + word.height / 2);
    await expect(tip).toHaveText('basket: the chosen basket, a text.');
    await page.mouse.move(0, 0);
    await expect(tip).toBeHidden();
    await input.click({ position: { x: 4, y: 4 } });
    await page.keyboard.press('F8');
    await expect(problems.locator('.ui-code-editor__announcement')).toHaveText(
      'A text is always true.',
    );
    await expect(tip).toHaveText('A text is always true.');
    const selected = await input.evaluate((element: HTMLTextAreaElement) =>
      element.value.slice(element.selectionStart, element.selectionEnd),
    );
    expect(selected).toBe('"apples"');
    await page.keyboard.press('F8');
    await expect(tip).toHaveText(/Unknown name "baskit"/);
    await page.keyboard.press('Escape');
    await expect(tip).toBeHidden();
    await page.keyboard.type('x');
    await expect(problems.locator('.ui-code-editor__mark')).toHaveCount(0);
  });

  test('UIC-CODE-EDITOR-1.1 submits the source with its form under its name', async ({
    page,
    lab,
  }) => {
    await lab.open('code-editor', { section: 'In a form' });
    const form = page.locator(`${familySelector('surface')} [data-lab-demo="form"]`);
    const source = form.getByRole('textbox', { name: 'Query source' });
    await source.focus();
    await page.keyboard.press('End');
    await page.keyboard.type(' // ok');
    await form.getByRole('button', { name: 'Submit' }).click();
    await expect(form.locator('[data-lab-output="form"]')).toHaveText(
      'Submitted: let basket = pick(fruit.ripe) // ok',
    );
  });

  test('UIC-CODE-EDITOR-6.3 leaves the editor backwards with Shift+Tab right after Escape', async ({
    page,
    lab,
  }) => {
    await lab.open('code-editor', { section: 'Editing keys, search and completion sources' });
    const source = editor(page, 'editing').getByRole('textbox');
    await source.focus();
    const before = await source.inputValue();
    await page.keyboard.press('Escape');
    await page.keyboard.press('Shift+Tab');
    await expect(source).not.toBeFocused();
    await expect(source).toHaveValue(before);
  });

  test('UIC-CODE-EDITOR-1.1 passes axe in the dark theme', async ({ page, lab }) => {
    await lab.open('code-editor', { section: 'Completions', theme: 'dark' });
    await editor(page, 'completions').getByRole('textbox').click();
    await page.keyboard.press('End');
    await page.keyboard.type('fruit.');
    await expect(page.getByRole('listbox')).toBeVisible();
    await lab.expectAccessible();
    await lab.expectAccessible('.ui-code-editor__popover');
  });
  test('UIC-CODE-EDITOR-10.1 keeps the host toolbar as locking and the language drop Format', async ({
    page,
    lab,
  }) => {
    await lab.open('code-editor', { section: 'JSON: Locking and switching language' });
    const demo = page.locator('[data-lab-editor="lockable"]');
    const count = demo.getByRole('button', { name: /^Count/ });
    await count.click();
    await expect(count).toHaveText('Count 1');
    const element = await count.elementHandle();
    await demo.getByRole('checkbox', { name: 'Lock' }).check();
    await expect(demo.getByRole('button', { name: 'Format' })).toHaveCount(0);
    await demo.getByRole('checkbox', { name: 'Lock' }).uncheck();
    await expect(demo.getByRole('button', { name: 'Format' })).toBeVisible();
    await demo.getByRole('checkbox', { name: 'JSON' }).uncheck();
    await expect(demo.getByRole('button', { name: 'Format' })).toHaveCount(0);
    expect(await element?.evaluate((node) => node.isConnected)).toBe(true);
    await expect(count).toHaveText('Count 1');
  });

  test('UIC-CODE-EDITOR-6.3 indents a blank first line from the very start of the text', async ({
    page,
    lab,
  }) => {
    await lab.open('code-editor', { section: 'Blank first line' });
    const input = editor(page, 'blank-first').getByRole('textbox', { name: 'Blank first line' });
    await input.click();
    await page.keyboard.press('Control+Home');
    await page.keyboard.press('Tab');
    await expect(input).toHaveValue('  \nreturn basket');
    await page.keyboard.press('Enter');
    await expect(input).toHaveValue('  \n  \nreturn basket');
  });

  test('UIC-CODE-EDITOR-4.8 completes text an input method composed, once', async ({
    page,
    lab,
  }) => {
    await lab.open('code-editor', { section: 'Editing keys, search and completion sources' });
    const input = editor(page, 'editing').getByRole('textbox', { name: 'Editable source' });
    await input.click();
    await page.keyboard.press('Control+End');
    await page.keyboard.press('Enter');
    const session = await page.context().newCDPSession(page);
    await session.send('Input.imeSetComposition', {
      text: 'pi',
      selectionStart: 2,
      selectionEnd: 2,
    });
    await session.send('Input.insertText', { text: 'pi' });
    await expect(page.getByRole('listbox', { name: 'Suggestions' })).toBeVisible();
    await page.keyboard.press('Enter');
    await expect(input).toHaveValue(/\npick\(test, yes, no\)$/);
  });
  test('UIC-CODE-EDITOR-2.1 keeps the frame corners whole where the gutter meets them', async ({
    page,
    lab,
  }) => {
    await lab.open('code-editor', { section: 'Sizes, wrapping and states' });
    for (const wrap of ['soft', 'off']) {
      for (const size of ['sm', 'md', 'lg']) {
        const editor = matrixCell(page, `wrap=${wrap} state=numbered size=${size}`).locator(
          '.ui-code-editor',
        );
        await editor.scrollIntoViewIfNeeded();
        // Just inside the frame's box but outside its rounded corners, the gutter paints nothing.
        const shot = (await editor.screenshot()).toString('base64');
        const corners = await page.evaluate(async (data) => {
          const image = new Image();
          image.src = `data:image/png;base64,${data}`;
          await image.decode();
          const canvas = document.createElement('canvas');
          canvas.width = image.width;
          canvas.height = image.height;
          const context = canvas.getContext('2d');
          if (!context) return [];
          context.drawImage(image, 0, 0);
          const pixel = (x: number, y: number) => [...context.getImageData(x, y, 1, 1).data].join();
          const gutter = pixel(6, image.height - 8);
          return [pixel(1, 1), pixel(1, image.height - 2)].map((corner) => corner !== gutter);
        }, shot);
        expect(corners, `${wrap} ${size}`).toEqual([true, true]);
      }
    }
  });
  test('UIC-CODE-EDITOR-1.4 UIC-CODE-EDITOR-1.3 scales the source text with the size and keeps the layers level', async ({
    page,
    lab,
  }) => {
    await lab.open('code-editor', { section: 'Sizes, wrapping and states' });
    const sizes: number[] = [];
    for (const size of ['sm', 'md', 'lg']) {
      for (const wrap of ['soft', 'off']) {
        const target = cell(page, wrap, 'numbered', size);
        await target.scrollIntoViewIfNeeded();
        const input = target.getByRole('textbox', { name: 'Source' });
        const highlight = target.locator('.ui-code-editor__highlight');
        const inputMetrics = await metrics(input);
        expect(await metrics(highlight)).toEqual(inputMetrics);
        expect(await boxOf(input)).toEqual(await boxOf(highlight));
        const gutter = target.locator('.ui-code-editor__gutter');
        expect(await gutter.evaluate((node) => getComputedStyle(node).fontSize)).toBe(
          inputMetrics[0],
        );
        // The gutter's numbers stay level with the lines they number.
        const rows = target.locator('.ui-code-editor__line-number');
        const lines = target.locator('.ui-code-editor__highlight');
        const firstRow = await boxOf(rows.first());
        const text = await boxOf(lines);
        expect(
          Math.abs(firstRow.y - (text.y + Number.parseFloat(inputMetrics[2] ?? '0'))),
        ).toBeLessThanOrEqual(1);
        if (wrap === 'soft') sizes.push(Number.parseFloat(inputMetrics[0] ?? '0'));
      }
    }
    expect(sizes[0]).toBeLessThan(sizes[1] ?? 0);
    expect(sizes[1]).toBeLessThan(sizes[2] ?? 0);
  });
  test('UIC-CODE-EDITOR-1.8 resizes the surface sideways within its container and keeps the layers together', async ({
    page,
    lab,
  }) => {
    await lab.open('code-editor', { section: 'Resizing sideways' });
    const demo = page.locator('[data-lab-demo="resize"]');
    const resizable = demo.locator('[data-lab-editor="resize-both"]');
    await resizable.scrollIntoViewIfNeeded();
    const surface = resizable.locator('.ui-code-editor__surface');
    const input = resizable.getByRole('textbox', { name: 'Resizable source' });
    const dragCorner = async (target: Locator, dx: number, dy = 0) => {
      const from = await boxOf(target);
      const x = from.x + from.width - 3;
      const y = from.y + from.height - 3;
      await drag(page, { x, y }, { x: x + dx, y: y + dy }, 5);
    };
    await input.click();
    await page.keyboard.press('Control+End');
    await page.keyboard.type(' // kept');
    const value = await input.inputValue();
    const start = await boxOf(surface);
    expect(start.width).toBe(418);
    await dragCorner(surface, 150, 30);
    const wider = await boxOf(surface);
    expect(wider.width).toBeCloseTo(568, 0);
    expect(wider.height).toBeGreaterThan(start.height);
    expect((await boxOf(resizable)).width).toBeCloseTo(wider.width + 2, 0);
    expect((await boxOf(resizable.locator('.ui-code-editor__toolbar'))).width).toBeCloseTo(
      wider.width,
      0,
    );
    expect((await boxOf(resizable.locator('.ui-code-editor__diagnostics'))).width).toBeCloseTo(
      wider.width,
      0,
    );
    expect(await boxOf(input)).toEqual(
      await boxOf(resizable.locator('.ui-code-editor__highlight')),
    );
    await expect(input).toHaveValue(value);

    // Never past the room the container gives it, never below a usable width.
    const room = await demo.evaluate((node) => node.clientWidth - 8);
    await dragCorner(surface, 600);
    expect((await boxOf(resizable)).width).toBeLessThanOrEqual(room + 0.5);
    await dragCorner(surface, -900);
    expect((await boxOf(surface)).width).toBe(200);
    expect(await boxOf(input)).toEqual(
      await boxOf(resizable.locator('.ui-code-editor__highlight')),
    );
    await expect(input).toHaveValue(value);

    const field = demo.locator('[data-lab-editor="resize-field"]');
    const fieldSurface = field.locator('.ui-code-editor__surface');
    await dragCorner(fieldSurface, 120);
    expect((await boxOf(field)).width).toBeLessThanOrEqual(room + 0.5);
    expect((await boxOf(field.locator('.ui-field__control > .ui-code-editor'))).width).toBeCloseTo(
      (await boxOf(fieldSurface)).width + 2,
      0,
    );

    for (const [name, resize] of [
      ['resize-vertical', 'vertical'],
      ['resize-single', 'none'],
    ] as const) {
      const other = demo.locator(`[data-lab-editor="${name}"]`);
      await expect(other).toHaveAttribute('data-resize', resize);
      await expect(other.locator('.ui-code-editor__surface')).toHaveCSS('resize', resize);
    }
    await lab.expectAccessible('[data-lab-demo="resize"]');
  });
});

test('UIC-CODE-EDITOR-1.9 submits current source with command Enter', async ({ page, lab }) => {
  await lab.open('code-editor', { section: 'In a form' });
  const form = page.getByRole('form', { name: 'Saved query' });
  const input = form.getByRole('textbox', { name: 'Query source' });
  await input.fill('select title');
  await input.press('Control+Enter');
  await expect(form.locator('output')).toHaveText('Submitted: select title');
  await expect(input).toHaveValue('select title');
});

test('UIC-CODE-EDITOR-1.10 types into thousands of lines, drawing only the lines near the viewport', async ({
  page,
  lab,
}, testInfo) => {
  await lab.open('code-editor', { section: 'Large source' });
  const demo = page.locator('[data-lab-demo="large"]');
  await demo.getByRole('button', { name: 'Show the large source' }).click();
  const input = demo.getByRole('textbox', { name: 'Large source' });
  await input.click();
  await input.evaluate((element: HTMLTextAreaElement) => {
    const middle = Math.floor(element.value.length / 2);
    element.setSelectionRange(middle, middle);
    element.blur();
    element.focus();
  });
  // From each key down to the end of the frame that shows it: after its animation frame, a task.
  await page.evaluate(() => {
    const keys: number[] = [];
    Object.assign(window, { labKeyTimes: keys });
    window.addEventListener(
      'keydown',
      () => {
        const start = performance.now();
        requestAnimationFrame(() => setTimeout(() => keys.push(performance.now() - start), 0));
      },
      true,
    );
  });
  // A typist's pace: a key every 50 ms.
  await page.keyboard.type('basket of pears', { delay: 50 });
  await expect.poll(() => page.evaluate(() => window.labKeyTimes?.length)).toBe(15);
  const times = await page.evaluate(() => (window.labKeyTimes ?? []).toSorted((a, b) => a - b));
  // Measured, not asserted: the time is the runner's, and the lines drawn below are the mechanism.
  const median = times[Math.floor(times.length / 2)] ?? 0;
  testInfo.annotations.push({ type: 'median key time', description: `${Math.round(median)} ms` });
  await expect(input).toHaveValue(/basket of pears/);
  // Only the chunks near the viewport are drawn line by line; the rest stay plain text.
  const drawnLines = await demo.locator('.ui-code-editor__highlight > div > div').count();
  expect(drawnLines).toBeGreaterThan(0);
  expect(drawnLines).toBeLessThan(1000);
});

/** Whether every chunk in view is drawn line by line, and the gutter as tall as the text. */
function readDrawnChunks(element: HTMLElement): string {
  const area = element.querySelector('textarea');
  const copy = element.querySelector('.ui-code-editor__highlight');
  const gutter = element.querySelector('.ui-code-editor__gutter');
  if (!area || !copy || !gutter) return 'missing';
  const view = area.getBoundingClientRect();
  const shown = [...copy.children].filter((chunk) => {
    const box = chunk.getBoundingClientRect();
    return box.bottom > view.top && box.top < view.bottom;
  });
  const isDrawn = shown.length > 0 && shown.every((chunk) => chunk.querySelector('div'));
  const isLevel = Math.abs(gutter.scrollHeight - area.scrollHeight) < 2;
  return `drawn ${isDrawn}, level ${isLevel}`;
}

test('UIC-CODE-EDITOR-1.10 draws the chunks in view and keeps the gutter level under an ancestor scale', async ({
  page,
  lab,
}) => {
  await lab.open('code-editor', { section: 'Large source' });
  const demo = page.locator('[data-lab-demo="large"]');
  await demo.getByRole('button', { name: 'Show the large source' }).click();
  const input = demo.getByRole('textbox', { name: 'Large source' });
  await demo.evaluate((element: HTMLElement) => {
    element.style.transform = 'scale(0.5)';
    element.style.transformOrigin = 'top left';
  });
  await input.evaluate((element: HTMLTextAreaElement) => {
    element.scrollTop = element.scrollHeight / 2;
  });
  // The chunks in view have their lines drawn, and the gutter, whose plain chunks take their
  // measured heights, is as tall as the text it numbers.
  await expect.poll(() => demo.evaluate(readDrawnChunks)).toBe('drawn true, level true');
});

test('UIC-CODE-EDITOR-1.10 draws the lines that come into view as the editor grows, and keeps them while hidden', async ({
  page,
  lab,
}) => {
  await lab.open('code-editor', { section: 'Large source' });
  const demo = page.locator('[data-lab-demo="large"]');
  await demo.getByRole('button', { name: 'Show the large source' }).click();
  await expect.poll(() => demo.evaluate(readDrawnChunks)).toBe('drawn true, level true');
  // The next chunk starts just past the part drawn ahead of the view.
  await demo.evaluate((element: HTMLElement) => {
    const area = element.querySelector('textarea');
    const chunk = element.querySelector('.ui-code-editor__highlight')?.children[6];
    if (!area || !chunk) throw new Error('No sixth chunk to scroll to');
    const top = chunk.getBoundingClientRect().top - area.getBoundingClientRect().top;
    area.scrollTop += top - 2 * area.clientHeight - 30;
  });
  await expect.poll(() => demo.evaluate(readDrawnChunks)).toBe('drawn true, level true');
  const surface = demo.locator('.ui-code-editor__surface');
  await surface.evaluate((element: HTMLElement) => {
    element.style.height = `${element.offsetHeight * 4}px`;
  });
  await expect.poll(() => demo.evaluate(readDrawnChunks)).toBe('drawn true, level true');
  // Hidden, nothing is laid out: the chunks drawn stay as they are instead of all being drawn.
  const lines = demo.locator('.ui-code-editor__highlight > div > div');
  const drawn = await lines.count();
  await demo.evaluate((element: HTMLElement) => {
    element.style.display = 'none';
  });
  await page.evaluate(
    () =>
      new Promise((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(resolve));
      }),
  );
  expect(await lines.count()).toBe(drawn);
});

test('UIC-CODE-EDITOR-1.7 keeps the caret after lines pasted into the middle of a single line', async ({
  page,
  lab,
}) => {
  await lab.open('code-editor', { section: 'Resizing sideways' });
  const input = page.getByRole('textbox', { name: 'Single line' });
  await input.click();
  await input.evaluate((element: HTMLTextAreaElement) => element.setSelectionRange(5, 5));
  await pasteText(input, 'a\r\nb\nc');
  await expect(input).toHaveValue('pick(a b cfruit.ripe)');
  expect(await input.evaluate((element: HTMLTextAreaElement) => element.selectionStart)).toBe(10);
});

test('UIC-CODE-EDITOR-1.11 keeps the source left to right on a right-to-left page', async ({
  page,
  lab,
}) => {
  await lab.open('code-editor', { section: 'Right-to-left page' });
  const demo = page.locator('[data-lab-demo="rtl"]');
  const editor = demo.getByRole('textbox', { name: 'Source' });
  expect(await editor.evaluate((element) => getComputedStyle(element).direction)).toBe('ltr');
  const highlight = demo.locator('.ui-code-editor__highlight');
  expect(await highlight.evaluate((element) => getComputedStyle(element).direction)).toBe('ltr');
  const lefts = await highlight.evaluate(characterLefts, 'function total(items) {');
  expect(lefts?.first).toBeLessThan(lefts?.last ?? 0);
  // The gutter stays at the left of the text.
  const gutter = await demo.locator('.ui-code-editor__gutter').boundingBox();
  const text = await editor.boundingBox();
  expect(gutter?.x ?? 0).toBeLessThan(text?.x ?? 0);
});

test('UIC-CODE-EDITOR-2.1 shows every digit of the numbers of a long source', async ({
  page,
  lab,
}) => {
  await lab.open('code-editor', { section: 'Large source' });
  await page.getByRole('button', { name: 'Show the large source' }).click();
  const surface = labSection(page, 'Large source').locator('.ui-code-editor__surface');
  const input = surface.getByRole('textbox');
  await input.evaluate((node) => node.scrollTo({ top: node.scrollHeight }));
  const last = surface.locator('.ui-code-editor__line-number').last();
  await expect(last).toHaveText(/^\d{4}$/);
  await expect(last).toBeInViewport();
  const room = await last.evaluate((node) => {
    const range = document.createRange();
    range.selectNodeContents(node);
    const digits = range.getBoundingClientRect();
    const gutter = node.closest('.ui-code-editor__gutter')?.getBoundingClientRect();
    return [digits.left - (gutter?.left ?? 0), (gutter?.right ?? 0) - digits.right];
  });
  for (const side of room) expect(Math.round(side)).toBeGreaterThanOrEqual(6);
});

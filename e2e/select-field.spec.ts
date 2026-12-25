import type { Locator, Page } from '@playwright/test';
import { requireDefined } from '../src/utils/require-defined.js';
import {
  cellSelector,
  controlHeight,
  expect,
  familySelector,
  test,
  themeSegment,
} from './fixtures.js';
import { boxOf } from './rects.js';

function cell(page: Page, state: string, layout: string): Locator {
  return page.locator(
    `${familySelector('list')} ${cellSelector(`state=${state} layout=${layout}`)}`,
  );
}

function modeCell(page: Page, state: string, mode: string): Locator {
  return page.locator(`${familySelector('list')} ${cellSelector(`state=${state} mode=${mode}`)}`);
}

function field(page: Page, name: string): Locator {
  return page.locator(`${familySelector('list')} [data-lab-field="${name}"]`);
}

function output(page: Page, name: string): Locator {
  return page.locator(`${familySelector('list')} [data-lab-output="${name}"]`);
}

async function width(locator: Locator): Promise<number> {
  const rect = await boxOf(locator);
  return rect.width;
}

test.describe('Select Field lab', () => {
  test('UIC-SELECT-FIELD-1.2 UIC-SELECT-FIELD-1.3 accepts a remote empty-text ID as a required choice', async ({
    page,
    lab,
  }) => {
    await lab.open('select-field', { section: 'Required remote choice' });
    const form = page.getByRole('form', { name: 'Required category' });
    const trigger = form.getByRole('button', { name: /Category/ });
    const submit = form.getByRole('button', { name: 'Save category' });
    const status = form.locator('[data-lab-output="Category submission"]');
    await trigger.click();
    await page.getByRole('option', { name: 'Unassigned' }).click();
    await submit.click();
    await expect(status).toHaveText('Saved');
    await trigger.click();
    await page.getByRole('option', { name: 'No selection' }).click();
    await submit.click();
    await expect(status).toHaveText('Not saved');
    await expect(form.getByText('A value is required.')).toBeVisible();
  });

  test('UIC-SELECT-FIELD-3.4 mixed summaries retain checked common options', async ({
    page,
    lab,
  }) => {
    await lab.open('select-field', { section: 'Bulk memberships' });
    const demo = page.locator('[data-lab-demo="bulk-memberships"]');
    const summarySwitch = demo.getByRole('switch', { name: 'Summarize mixed memberships' });
    await summarySwitch.focus();
    await summarySwitch.press('Space');
    await expect(summarySwitch).toBeChecked();
    const trigger = demo.getByRole('button', { name: 'Mixed values Shared fruit' });
    await expect(demo.locator('.ui-select-field__chips')).toHaveCount(0);
    await expect(demo.locator('input[name="shared-fruit"]')).toHaveValue('apple');
    await trigger.click();
    await expect(page.getByRole('option', { name: 'Apple' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    const pear = page.getByRole('option', { name: 'Pear Crisp and sweet' });
    await expect(pear).toHaveAttribute('aria-selected', 'false');
    await pear.click();
    await expect(pear).toHaveAttribute('aria-selected', 'true');
    await expect(trigger).toHaveAccessibleName('Mixed values Shared fruit');
    await lab.expectAccessible('.ui-select-field__popover');
    await page.keyboard.press('Escape');
    await summarySwitch.focus();
    await summarySwitch.press('Space');
    await expect(summarySwitch).not.toBeChecked();
    await expect(demo.locator('.ui-select-field__chip-label')).toHaveText(['Apple', 'Pear']);
  });

  test('UIC-SELECT-FIELD-3.1 UIC-SELECT-FIELD-3.4 UIC-SELECT-FIELD-13.1 opens without edits and cycles bulk memberships', async ({
    page,
    lab,
  }) => {
    await lab.open('select-field', { section: 'Bulk memberships' });
    const demo = page.locator('[data-lab-demo="bulk-memberships"]');
    const trigger = demo.getByRole('button', { name: /selected Shared fruit$/ });
    const changes = demo.locator('[data-lab-output="Membership changes"]');
    const preview = demo.locator('[data-lab-output="Preview memberships"]');
    const original =
      '[{"name":"First","memberships":["apple","pear","plum"]},{"name":"Second","memberships":["apple"]}]';
    await expect(preview).toHaveText(original);
    await expect(trigger).toHaveAccessibleName('1 selected Shared fruit');
    await trigger.scrollIntoViewIfNeeded();
    await trigger.hover();
    await page.mouse.down();
    const pear = page.getByRole('option', { name: 'Pear Crisp and sweet' });
    const indicator = pear.locator('.ui-select-field__option-check');
    await pear.hover();
    await page.mouse.up();
    await expect(demo.locator('[data-lab-output="Membership value"]')).toHaveText('["apple"]');
    await expect(demo.locator('[data-lab-output="Membership change events"]')).toHaveText('[]');
    await expect(demo.locator('[data-lab-output="Membership commits"]')).toHaveText('[]');
    await expect(changes).toHaveText('{"added":[],"removed":[],"retained":["pear","plum"]}');
    await expect(preview).toHaveText(original);
    await expect(demo.locator('input[name="shared-fruit"]')).toHaveCount(1);
    await expect(demo.locator('input[name="shared-fruit"]')).toHaveValue('apple');
    await expect(demo.locator('.ui-select-field__chip-label')).toHaveText('Apple');
    await expect(trigger).toHaveAccessibleName('1 selected Shared fruit');
    await expect(pear).toHaveAttribute('aria-selected', 'false');
    await expect(pear).toHaveAccessibleDescription('Selected for some records');
    await expect(indicator).toHaveAttribute('data-indeterminate', 'true');
    await expect(indicator.locator('[data-glyph="minus"]')).toBeVisible();
    await expect(page.getByRole('option', { name: 'Plum' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    await lab.expectAccessible('.ui-select-field__popover');
    await page.getByRole('searchbox').fill('crisp');
    await pear.click();
    await expect(demo.locator('[data-lab-output="Membership change events"]')).toHaveText(
      '[["apple","pear"]]',
    );
    await expect(demo.locator('[data-lab-output="Membership commits"]')).toHaveText(
      '[["apple","pear"]]',
    );
    await expect(changes).toHaveText('{"added":["pear"],"removed":[],"retained":["plum"]}');
    await expect(pear).toHaveAttribute('aria-selected', 'true');
    await expect(indicator).not.toHaveAttribute('data-indeterminate');
    await expect(indicator.locator('[data-glyph="check"]')).toBeVisible();
    await expect(pear).toHaveAccessibleDescription('');
    await expect(
      demo.locator('.ui-select-field__chip-label').filter({ hasText: 'Pear' }),
    ).toHaveCount(1);
    await expect(preview).toHaveText(
      '[{"name":"First","memberships":["apple","pear","plum"]},{"name":"Second","memberships":["apple","pear"]}]',
    );
    await page.keyboard.press('Enter');
    await expect(changes).toHaveText('{"added":[],"removed":["pear"],"retained":["plum"]}');
    await expect(pear).toHaveAttribute('aria-selected', 'false');
    await expect(indicator.locator('[data-glyph="minus"]')).toHaveCount(0);
    await expect(preview).toHaveText(
      '[{"name":"First","memberships":["apple","plum"]},{"name":"Second","memberships":["apple"]}]',
    );
    await page.keyboard.press('Enter');
    await expect(changes).toHaveText('{"added":[],"removed":[],"retained":["pear","plum"]}');
    await expect(pear).toHaveAccessibleDescription('Selected for some records');
    await expect(indicator).toHaveAttribute('data-indeterminate', 'true');
    await expect(preview).toHaveText(original);
    await page.keyboard.press('Escape');
    await expect(trigger).toBeFocused();
    await expect(trigger).toHaveAccessibleName('1 selected Shared fruit');
    await demo.getByRole('button', { name: 'Clear Shared fruit' }).click();
    await expect(changes).toHaveText('{"added":[],"removed":["apple"],"retained":["pear","plum"]}');
    await expect(preview).toHaveText(
      '[{"name":"First","memberships":["pear","plum"]},{"name":"Second","memberships":[]}]',
    );
    await demo.getByRole('button', { name: 'Retain original memberships' }).click();
    await expect(preview).toHaveText(original);
  });
  test('UIC-SELECT-FIELD-2.3 UIC-FIELD-1.13 places the saved value inline or stacked without overlap', async ({
    page,
    lab,
  }) => {
    await lab.open('select-field', {
      section: ['Changes against the saved value', 'Changes in narrow columns'],
    });
    const changeCell = (edit: string, change: string) =>
      page.locator(`${familySelector('list')} ${cellSelector(`edit=${edit} change=${change}`)}`);
    for (const edit of ['changed', 'emptied', 'long']) {
      const inline = changeCell(edit, 'inline');
      const stacked = changeCell(edit, 'stacked');
      const inlinePrevious = await boxOf(inline.locator('.ui-select-field__previous'));
      const inlineTrigger = await boxOf(inline.locator('.ui-select-field__trigger'));
      // Inline: before the trigger on its row.
      expect(inlinePrevious.x + inlinePrevious.width).toBeLessThanOrEqual(inlineTrigger.x + 1);
      expect(
        Math.abs(
          inlinePrevious.y +
            inlinePrevious.height / 2 -
            (inlineTrigger.y + inlineTrigger.height / 2),
        ),
      ).toBeLessThan(2);
      // Stacked: on its own line above the trigger.
      const stackedPrevious = await boxOf(stacked.locator('.ui-select-field__previous'));
      const stackedTrigger = await boxOf(stacked.locator('.ui-select-field__trigger'));
      expect(stackedPrevious.y + stackedPrevious.height).toBeLessThanOrEqual(stackedTrigger.y + 1);
    }
    // An empty saved value shows no previous value; a multiple value lists its removed values.
    await expect(changeCell('filled', 'stacked').locator('.ui-select-field__previous')).toHaveCount(
      0,
    );
    await expect(
      changeCell('added-removed', 'stacked').locator('.ui-select-field__removed'),
    ).toHaveText(['Apple', 'Quince']);
    // Long values in a 240px column stay inside it and apart, whatever the size and label layout.
    const fits = page.locator(
      `${familySelector('list')} table[data-lab-matrix="size layout change"] td[data-lab-cell]`,
    );
    await expect(fits).toHaveCount(12);
    for (const fit of await fits.all()) {
      const column = await boxOf(fit.locator('.ui-field'));
      const previous = await boxOf(fit.locator('.ui-select-field__previous'));
      const trigger = await boxOf(fit.locator('.ui-select-field__trigger'));
      for (const part of [previous, trigger]) {
        expect(part.x).toBeGreaterThanOrEqual(column.x - 1);
        expect(part.x + part.width).toBeLessThanOrEqual(column.x + column.width + 1);
      }
      const apart =
        previous.x + previous.width <= trigger.x + 1 ||
        previous.y + previous.height <= trigger.y + 1;
      expect(apart).toBe(true);
    }
  });

  test('UIC-SELECT-FIELD-12.1 forwards caller popup attributes and restores focus on dismissal', async ({
    page,
    lab,
  }) => {
    await lab.open('select-field', { section: 'Width' });
    const field = page.locator('[data-lab-field="short"]');
    const trigger = field.locator('.ui-select-field__trigger');
    await trigger.click();
    const popup = page.locator('.ui-select-field__popover[data-popup-density="compact"]');
    await expect(popup).toBeVisible();
    await expect(field).not.toHaveAttribute('data-popup-density');
    await page.keyboard.press('Escape');
    await expect(popup).toBeHidden();
    await expect(trigger).toBeFocused();
  });

  test('UIC-SELECT-FIELD-1.1 UIC-SELECT-FIELD-1.3 UIC-SELECT-FIELD-2.1 UIC-SELECT-FIELD-2.3 draws every layout and state', async ({
    page,
    lab,
  }) => {
    await lab.open('select-field', { section: ['Layouts and states', 'Selection modes'] });
    const cells = page.locator(
      `${familySelector('list')} table[data-lab-matrix="state layout"] td[data-lab-cell]`,
    );
    expect(await cells.count()).toBe(8 * 4);
    const resting = cell(page, 'resting', 'label-control');
    await expect(resting.getByRole('button', { name: 'Apple Fruit' })).toHaveAttribute(
      'aria-haspopup',
      'listbox',
    );
    await expect(resting.locator('.ui-select-field__trigger')).toHaveCSS(
      'height',
      `${await controlHeight(page, 'md')}px`,
    );
    await expect(
      cell(page, 'required', 'label-control').locator('.ui-select-field__value'),
    ).toHaveAttribute('data-placeholder', 'true');
    await expect(
      cell(page, 'disabled', 'label-control').locator('.ui-select-field__trigger'),
    ).toBeDisabled();
    await expect(
      cell(page, 'read-only', 'label-control').locator('.ui-select-field__trigger'),
    ).toHaveCSS('border-top-style', 'dashed');
    await expect(
      cell(page, 'invalid', 'label-control').locator('.ui-select-field__trigger'),
    ).toHaveCSS('border-top-color', 'rgb(207, 34, 46)');
    const dirty = cell(page, 'dirty', 'label-control');
    await expect(dirty.locator('.ui-select-field__previous del')).toHaveText('Pear');
    await expect(dirty.getByRole('button', { name: 'Restore Fruit' })).toBeVisible();
    await expect(
      modeCell(page, 'dirty', 'multiple').locator('.ui-select-field__removed del'),
    ).toHaveText('Pear');
    await lab.expectAccessible();
  });

  test('UIC-SELECT-FIELD-1.3 passes axe in the dark theme, with the list open', async ({
    page,
    lab,
  }) => {
    await lab.open('select-field', { theme: 'dark', section: 'Chips' });
    await field(page, 'multiple').getByRole('button', { name: '2 selected Basket' }).click();
    await expect(page.getByRole('listbox')).toBeVisible();
    await lab.expectAccessible('.ui-select-field__popover');
  });

  test('UIC-SELECT-FIELD-2.2 fits the trigger to its widest option, capped at the column', async ({
    page,
    lab,
  }) => {
    await lab.open('select-field', { section: 'Width' });
    await expect(field(page, 'short').locator('.ui-select-field__select')).toHaveCSS(
      '--ui-select-field-label-width',
      /\d+px/,
    );
    const short = field(page, 'short').locator('.ui-select-field__trigger');
    const long = field(page, 'long').locator('.ui-select-field__trigger');
    const shortWidth = await width(short);
    expect(shortWidth).toBeLessThan(200);
    const control = await width(field(page, 'long').locator('.ui-field__control'));
    expect(await width(long)).toBeLessThanOrEqual(control);
    expect(await width(long)).toBeGreaterThan(shortWidth);
    await field(page, 'short').getByRole('button').first().click();
    await page.getByRole('option', { name: 'Pear' }).click();
    expect(await width(short)).toBe(shortWidth);
  });

  for (const stylesheet of ['reference', 'shadcn']) {
    test(`UIC-SELECT-FIELD-2.2 measures again when the chosen value is drawn in its own font (${stylesheet})`, async ({
      page,
      lab,
    }) => {
      await lab.open('select-field', { stylesheet, section: 'Value drawn in its own font' });
      const demo = page.locator('[data-lab-demo="styled-value"]');
      const select = demo.locator('.ui-select-field__select');
      const label = demo.locator('.ui-select-field__value-label');
      await demo.scrollIntoViewIfNeeded();
      await expect(select).toHaveCSS('--ui-select-field-label-width', /\d+px/);
      // The value has the room of the widest name, in each stylesheet's padding.
      const room = () =>
        select.evaluate(
          (element) =>
            (element.querySelector('.ui-select-field__value')?.getBoundingClientRect().width ?? 0) -
            Number.parseFloat(element.style.getPropertyValue('--ui-select-field-label-width')),
        );
      const overflow = () => label.evaluate((element) => element.scrollWidth - element.clientWidth);
      await page.evaluate(() => document.fonts.ready);
      expect(await room()).toBeGreaterThanOrEqual(0);
      const before = await select.evaluate((element) =>
        element.style.getPropertyValue('--ui-select-field-label-width'),
      );
      await demo.getByRole('button', { name: /Paragraph style$/ }).click();
      await page.getByRole('option', { name: 'Heading' }).click();
      await expect(label).toHaveText('Heading');
      await expect(select).not.toHaveCSS('--ui-select-field-label-width', before);
      // The bold, larger name fits whole: its box is as wide as its text.
      await expect.poll(overflow).toBeLessThanOrEqual(0);
      expect(await room()).toBeGreaterThanOrEqual(0);
    });
  }

  test('UIC-SELECT-FIELD-3.1 UIC-SELECT-FIELD-3.2 UIC-SELECT-FIELD-3.3 picks from the keyboard below the trigger', async ({
    page,
    lab,
  }) => {
    await lab.open('select-field', { section: 'Picking' });
    const trigger = field(page, 'single').getByRole('button', { name: /Fruit$/ });
    await trigger.focus();
    await page.keyboard.press('Enter');
    const listbox = page.getByRole('listbox');
    await expect(listbox).toBeVisible();
    const popover = page.locator('.ui-select-field__popover');
    await expect(popover).toHaveAttribute('data-placement', 'bottom');
    const triggerBox = await trigger.boundingBox();
    const popoverBox = await popover.boundingBox();
    expect(requireDefined(popoverBox).y).toBeGreaterThanOrEqual(
      requireDefined(triggerBox).y + requireDefined(triggerBox).height,
    );
    await expect(page.getByRole('option', { name: 'Apple Crisp and sweet' })).toBeVisible();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('option', { name: 'Fig' })).toHaveAttribute('data-focused', 'true');
    await page.keyboard.press('Enter');
    await expect(listbox).toBeHidden();
    await expect(output(page, 'Committed')).toHaveText('fig');
    await expect(trigger).toBeFocused();
    await expect(trigger).toHaveAccessibleName('Fig Fruit');
  });

  test('UIC-SELECT-FIELD-2.2 reveals the full truncated choice on hover without opening its list', async ({
    page,
    lab,
  }) => {
    await lab.open('select-field', { section: 'Width' });
    const long = field(page, 'long');
    const trigger = long.locator('.ui-select-field__trigger');
    await trigger.scrollIntoViewIfNeeded();
    await page.evaluate(
      () =>
        new Promise<void>((resolve) => {
          requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
        }),
    );
    await trigger.click();
    const text = 'A considerably longer option label than the column';
    await page.getByRole('option', { name: text, exact: true }).click();
    const label = long.locator('.ui-select-field__value-label');
    await expect(label).toHaveText(text);
    await expect(async () =>
      expect(await label.evaluate((node) => node.scrollWidth > node.clientWidth)).toBe(true),
    ).toPass();
    await expect(label).toHaveCSS('text-overflow', 'ellipsis');
    await label.hover();
    await expect(page.getByRole('tooltip')).toHaveText(text);
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByRole('listbox')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('tooltip')).toHaveCount(0);
    await expect(trigger).toHaveAccessibleName(`${text} Long`);
  });

  test('UIC-SELECT-FIELD-3.1 locks page scrolling while open and closes on an outside press', async ({
    page,
    lab,
  }) => {
    await lab.open('select-field');
    await field(page, 'single')
      .getByRole('button', { name: /Fruit$/ })
      .click();
    await expect(page.getByRole('listbox')).toBeVisible();
    const before = await page.evaluate(() => window.scrollY);
    await page.mouse.wheel(0, 400);
    await expect(page.getByRole('listbox')).toBeVisible();
    expect(await page.evaluate(() => window.scrollY)).toBe(before);
    await page.mouse.click(5, 5);
    await expect(page.getByRole('listbox')).toBeHidden();
  });

  test('UIC-SELECT-FIELD-3.4 UIC-SELECT-FIELD-4.1 UIC-SELECT-FIELD-4.2 UIC-SELECT-FIELD-4.3 toggles, removes and restores chips', async ({
    page,
    lab,
  }) => {
    await lab.open('select-field', { section: 'Chips' });
    const basket = field(page, 'multiple');
    const chips = basket.getByRole('grid', { name: 'Basket selected values' });
    await expect(chips.getByRole('row', { name: 'Fig' })).toHaveAttribute('data-change', 'added');
    await expect(basket.locator('.ui-select-field__removed del')).toHaveText('Apple');
    await chips.getByRole('button', { name: 'Remove Pear' }).click();
    await expect(output(page, 'Value')).toHaveText('fig');
    await basket.getByRole('button', { name: 'Restore Apple' }).click();
    await expect(output(page, 'Value')).toHaveText('apple, fig');
    await basket.getByRole('button', { name: '2 selected Basket' }).click();
    await page.getByRole('option', { name: 'Quince' }).click();
    await expect(page.getByRole('listbox')).toBeVisible();
    await page.getByRole('option', { name: 'Pear' }).click();
    await expect(output(page, 'Value')).toHaveText('apple, pear, fig, quince');
    await page.keyboard.press('Escape');
    await chips.getByRole('row', { name: 'Quince' }).focus();
    await page.keyboard.press('Backspace');
    await expect(output(page, 'Value')).toHaveText('apple, pear, fig');
    await expect(page.getByRole('listbox')).toBeHidden();
  });

  test('UIC-SELECT-FIELD-3.2 marks the option the keyboard is on among chosen ones', async ({
    page,
    lab,
  }) => {
    await lab.open('select-field', { section: 'Chips' });
    await field(page, 'multiple').getByRole('button', { name: '2 selected Basket' }).focus();
    await page.keyboard.press('Enter');
    const chosen = page.locator('.ui-select-field__option[data-selected]');
    const focused = page.locator('.ui-select-field__option[data-focus-visible]');
    await expect(focused).toHaveAttribute('data-selected', 'true');
    await expect(focused).toHaveCSS('box-shadow', /inset/);
    await expect(chosen.and(page.locator(':not([data-focus-visible])')).first()).toHaveCSS(
      'box-shadow',
      'none',
    );
  });

  test('UIC-SELECT-FIELD-3.1 UIC-SELECT-FIELD-3.5 cancels a seeded filter with one Escape', async ({
    page,
    lab,
  }) => {
    await lab.open('select-field', { section: 'Filtering' });
    const trigger = field(page, 'filter').getByRole('button', { name: 'Kiwi Orchard' });
    await trigger.focus();
    await page.keyboard.type('m');
    const search = page.getByRole('searchbox', { name: 'Search' });
    await expect(search).toBeFocused();
    await expect(search).toHaveValue('m');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('listbox')).toHaveCount(0);
    await expect(trigger).toHaveAccessibleName('Kiwi Orchard');
    await expect(trigger).toBeFocused();
    await trigger.click();
    await expect(search).toHaveValue('');
  });

  test('UIC-SELECT-FIELD-3.5 UIC-SELECT-FIELD-3.6 filters from a key typed on the closed trigger', async ({
    page,
    lab,
  }) => {
    await lab.open('select-field', { section: 'Filtering' });
    const trigger = field(page, 'filter').getByRole('button', { name: /Orchard$/ });
    await trigger.focus();
    await page.keyboard.type('m');
    const search = page.getByRole('searchbox', { name: 'Search' });
    await expect(search).toBeFocused();
    await expect(search).toHaveValue('m');
    await page.keyboard.type('an');
    await expect(page.locator('.ui-select-field__listbox').getByRole('option')).toHaveText([
      'Mango',
    ]);
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(trigger).toHaveAccessibleName('Mango Orchard');
    await trigger.click();
    await expect(page.getByRole('searchbox')).toHaveValue('');
  });

  test('UIC-SELECT-FIELD-7.1 lists grouped options under headings and filters them', async ({
    page,
    lab,
  }) => {
    await lab.open('select-field', { section: 'Groups' });
    const trigger = field(page, 'groups').locator('.ui-select-field__trigger');
    await trigger.click();
    const listbox = page.getByRole('listbox');
    const groups = listbox.getByRole('group');
    await expect(groups).toHaveCount(3);
    await expect(groups.nth(0)).toHaveAccessibleName('Fruit');
    await expect(groups.nth(1)).toHaveAccessibleName('Vegetables');
    await expect(groups.nth(1)).toHaveCSS('border-top-style', 'solid');
    await expect(listbox.getByRole('option', { name: 'Kale Leafy' })).toBeFocused();
    await page.keyboard.press('ArrowUp');
    await expect(listbox.getByRole('option', { name: 'Pear' })).toBeFocused();
    await lab.expectAccessible('.ui-select-field__popover');
    await page.keyboard.press('Enter');
    await expect(output(page, 'Group committed')).toHaveText('pear');
    await field(page, 'groups-filter').locator('.ui-select-field__trigger').click();
    await page.keyboard.type('sal');
    await expect(page.getByRole('listbox').getByRole('option')).toHaveText(['Salt']);
    await expect(page.getByRole('listbox').getByRole('group')).toHaveCount(1);
    await page.keyboard.press('Escape');
  });

  test('UIC-SELECT-FIELD-7.2 draws options through renderOption', async ({ page, lab }) => {
    await lab.open('select-field', { section: 'Custom options' });
    const trigger = field(page, 'custom').locator('.ui-select-field__trigger');
    await expect(trigger).toHaveAccessibleName('Jon Berg Owner');
    await trigger.click();
    const option = page.getByRole('option', { name: /Lena Ortiz — Support/ });
    await expect(option.locator('[data-lab-option="lena"] strong')).toHaveText('LO');
    await expect(page.getByRole('option', { name: /Jon Berg/ })).toContainText('✓');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(trigger).toHaveAccessibleName('Lena Ortiz Owner');
    await lab.expectAccessible();
  });

  test('UIC-SELECT-FIELD-7.3 virtualizes a long list and reaches its end from the keyboard', async ({
    page,
    lab,
  }) => {
    await lab.open('select-field', { section: 'Virtualized' });
    const trigger = field(page, 'virtualized').locator('.ui-select-field__trigger');
    await trigger.click();
    const listbox = page.getByRole('listbox');
    await expect(listbox.getByRole('option', { name: 'Item 1', exact: true })).toBeVisible();
    expect(await listbox.getByRole('option').count()).toBeLessThan(60);
    await expect(listbox.getByRole('option', { name: 'Item 1', exact: true })).toBeFocused();
    // Rows laid out to the list's width never widen the popover they sit in.
    const popover = page.locator('.ui-select-field__popover');
    const width = (await popover.boundingBox())?.width;
    // Ten frames: each pass of the loop this guards against widened the popover again.
    await page.evaluate(async () => {
      for (let frame = 0; frame < 10; frame += 1) {
        await new Promise((resolve) => {
          requestAnimationFrame(resolve);
        });
      }
    });
    expect((await popover.boundingBox())?.width).toBe(width);
    await expect(listbox).toHaveAttribute('data-virtualized', 'true');
    await page.keyboard.press('End');
    const last = listbox.getByRole('option', { name: 'Item 5000' });
    await expect(last).toBeFocused();
    await expect(last).toBeInViewport();
    expect(await listbox.getByRole('option').count()).toBeLessThan(60);
    await lab.expectAccessible('.ui-select-field__popover');
    await page.keyboard.press('Enter');
    await expect(trigger).toHaveAccessibleName('Item 5000 Number');
  });

  test('UIC-SELECT-FIELD-7.3 opens a long list with descriptions at the chosen option', async ({
    page,
    lab,
  }) => {
    await lab.open('select-field', { section: 'Long list with descriptions' });
    for (const name of ['long-described', 'long-described-plain']) {
      await field(page, name).locator('.ui-select-field__trigger').click();
      const listbox = page.getByRole('listbox');
      await expect(listbox.getByRole('option', { name: 'Place 251' })).toBeInViewport({
        ratio: 0.95,
      });
      await expect(listbox.getByRole('option', { name: 'Place 251' })).toHaveAttribute(
        'data-focused',
        'true',
      );
      await page.keyboard.press('End');
      await expect(listbox.getByRole('option', { name: 'Place 300' })).toBeInViewport({
        ratio: 0.95,
      });
      await page.keyboard.press('Escape');
      await expect(listbox).toHaveCount(0);
    }
  });

  test('UIC-SELECT-FIELD-8.1 UIC-SELECT-FIELD-8.2 clears in one press and caps the values', async ({
    page,
    lab,
  }) => {
    await lab.open('select-field', { section: 'Clearing and limits' });
    const clearable = field(page, 'clearable');
    await clearable.getByRole('button', { name: 'Clear Snack' }).click();
    const trigger = clearable.locator('.ui-select-field__trigger');
    await expect(trigger).toHaveAccessibleName('Select an option Snack');
    await expect(trigger).toBeFocused();
    await expect(clearable.getByRole('button', { name: 'Clear Snack' })).toHaveCount(0);
    await expect(page.getByRole('listbox')).toHaveCount(0);

    const limited = field(page, 'limited');
    await limited.locator('.ui-select-field__trigger').click();
    await page.getByRole('option', { name: 'Pear' }).click();
    await expect(output(page, 'Basket')).toHaveText('apple, pear');
    const fig = page.getByRole('option', { name: 'Fig' });
    await expect(fig).toHaveAttribute('aria-disabled', 'true');
    // oxlint-disable-next-line playwright/no-force-option -- proves a press on the disabled option picks nothing
    await fig.click({ force: true });
    await expect(output(page, 'Basket')).toHaveText('apple, pear');
    await page.keyboard.press('Escape');
    await limited.getByRole('button', { name: 'Clear Two fruits' }).click();
    await expect(output(page, 'Basket')).toHaveText('none');
    await lab.expectAccessible();
  });

  test('UIC-SELECT-FIELD-5.4 loads the next page of results at the end of the list', async ({
    page,
    lab,
  }) => {
    await lab.open('select-field', { section: 'Paged search' });
    await field(page, 'paged').locator('.ui-select-field__trigger').click();
    const listbox = page.getByRole('listbox');
    await expect(listbox.getByRole('option')).toHaveCount(20);
    await expect(output(page, 'Pages')).toHaveText('1');
    await listbox.evaluate((node) => node.scrollTo(0, node.scrollHeight));
    await expect(listbox.getByRole('option')).toHaveCount(40);
    await listbox.evaluate((node) => node.scrollTo(0, node.scrollHeight));
    await expect(listbox.getByRole('option')).toHaveCount(60);
    await listbox.evaluate((node) => node.scrollTo(0, node.scrollHeight));
    await expect(output(page, 'Pages')).toHaveText('3');
    await page.keyboard.type('1');
    await expect(listbox.getByRole('option')).toHaveCount(15);
  });

  test('UIC-SELECT-FIELD-5.4 offers no earlier page after a failed search', async ({
    page,
    lab,
  }) => {
    await lab.open('select-field', { section: 'Paged search' });
    await field(page, 'paged').locator('.ui-select-field__trigger').click();
    const listbox = page.getByRole('listbox');
    await expect(listbox.getByRole('option')).toHaveCount(20);
    await page.keyboard.type('offline');
    await expect(listbox).toContainText('Search is unavailable.');
    await expect(output(page, 'Last request')).toHaveText('towns: "offline" from the start');
    await expect(
      listbox.getByRole('option').filter({ hasNotText: 'Search is unavailable.' }),
    ).toHaveCount(0);
    await expect(page.locator('.ui-select-field__load-more')).toHaveCount(0);
    await expect(output(page, 'Last request')).toHaveText('towns: "offline" from the start');
  });

  test('UIC-SELECT-FIELD-5.4 searches a new list from its first page', async ({ page, lab }) => {
    await lab.open('select-field', { section: 'Paged search' });
    const trigger = field(page, 'paged').locator('.ui-select-field__trigger');
    await trigger.click();
    const listbox = page.getByRole('listbox');
    await expect(listbox.getByRole('option')).toHaveCount(20);
    await listbox.evaluate((node) => node.scrollTo(0, node.scrollHeight));
    await expect(output(page, 'Last request')).toHaveText('towns: "" from 20');
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Search villages' }).click();
    await expect(output(page, 'Last request')).toHaveText('villages: "" from the start');
    await trigger.click();
    await expect(listbox.getByRole('option')).toHaveCount(20);
    await expect(listbox.getByRole('option').first()).toHaveText('Village 01');
    await listbox.evaluate((node) => node.scrollTo(0, node.scrollHeight));
    await expect(output(page, 'Last request')).toHaveText('villages: "" from 20');
    await expect(listbox.getByRole('option')).toHaveCount(40);
  });
});

test('UIC-LABS-3.8 tells a changed field from one with a warning in dark shadcn', async ({
  page,
  lab,
}) => {
  await lab.open('select-field', { stylesheet: 'shadcn', theme: 'dark' });
  const hues = await page.evaluate(() => {
    const style = getComputedStyle(document.documentElement);
    return ['--ref-dirty', '--ref-warning'].map((name) =>
      Number(/oklch\(\S+ \S+ ([\d.]+)/.exec(style.getPropertyValue(name))?.[1]),
    );
  });
  const [dirty = Number.NaN, warning = Number.NaN] = hues;
  expect(Math.abs(dirty - warning)).toBeGreaterThan(90);
});

test.describe('Select Field trigger ref', () => {
  test('UIC-SELECT-FIELD-2.4 returns focus to the trigger through its ref', async ({
    page,
    lab,
  }) => {
    await lab.open('select-field', { section: 'Trigger ref' });
    const demo = page.locator('[data-lab-demo="trigger-ref"]');
    const back = demo.getByRole('button', { name: 'Back to the size' });
    await back.scrollIntoViewIfNeeded();
    await back.click();
    await expect(demo.getByRole('button', { name: /Size$/ })).toBeFocused();
  });

  test('UIC-SELECT-FIELD-1.3 closes an open select that locks and leaves it closed', async ({
    page,
    lab,
  }) => {
    await lab.open('select-field', { section: 'Locking while open' });
    await page.clock.install();
    await page.getByRole('button', { name: 'Lock in 1 s' }).click();
    const lockable = field(page, 'lockable');
    await lockable.getByRole('button', { name: /Lockable$/ }).click();
    await expect(page.getByRole('listbox')).toBeVisible();
    await page.clock.runFor(1000);
    await expect(page.getByRole('listbox')).toHaveCount(0);
    await expect(output(page, 'Open changes')).toHaveText('true, false');
    await page.getByRole('button', { name: 'Unlock' }).click();
    await expect(page.getByRole('listbox')).toHaveCount(0);
    await expect(output(page, 'Open changes')).toHaveText('true, false');
  });

  test('UIC-SELECT-FIELD-8.2 keeps a missing committed value from passing the limit', async ({
    page,
    lab,
  }) => {
    await lab.open('select-field', { section: 'Clearing and limits' });
    const limited = field(page, 'limited-missing');
    const restore = limited.getByRole('button', { name: 'Restore retired' });
    await expect(restore).toBeDisabled();
    await limited.getByRole('button', { name: 'Remove Apple' }).click();
    await expect(restore).toBeEnabled();
  });

  test('UIC-SELECT-FIELD-5.1 settles a remote search once the query stops changing', async ({
    page,
    lab,
  }) => {
    await page.clock.install();
    await lab.open('select-field', { section: 'Search' });
    const cities = field(page, 'search');
    const searches = output(page, 'Searches');
    await cities.getByRole('button').first().click();
    const search = page.getByRole('searchbox');
    await search.fill('li');
    await expect(page.getByRole('option', { name: 'Lisbon' })).toBeVisible();
    const settled = Number(await searches.textContent());
    expect(settled).toBeGreaterThanOrEqual(1);
    await page.clock.runFor(1500);
    await expect(searches).toHaveText(String(settled));
    await search.fill('oslo');
    await expect(page.getByRole('option', { name: 'Oslo' })).toBeVisible();
    await expect(page.getByRole('option', { name: 'Lisbon' })).toHaveCount(0);
    const next = Number(await searches.textContent());
    expect(next).toBeGreaterThan(settled);
    await page.clock.runFor(1500);
    await expect(searches).toHaveText(String(next));
  });

  test('UIC-SELECT-FIELD-4.4 UIC-LABS-3.8 marks a chips-inside frame dirty, invalid or warning in both themes', async ({
    page,
    lab,
  }) => {
    await lab.open('select-field', { section: 'Selection modes' });
    for (const theme of ['light', 'dark'] as const) {
      await themeSegment(page, theme).click();
      const tokens = await page.evaluate(() => {
        const probe = document.createElement('div');
        document.body.append(probe);
        const read = (token: string) => {
          probe.style.borderColor = `var(${token})`;
          return getComputedStyle(probe).borderTopColor;
        };
        const values = {
          border: read('--ref-field-border'),
          dirty: read('--ref-dirty'),
          invalid: read('--ref-danger'),
          warning: read('--ref-warning'),
        };
        probe.remove();
        return values;
      });
      const expected = {
        resting: tokens.border,
        dirty: tokens.dirty,
        invalid: tokens.invalid,
        warning: tokens.warning,
      };
      for (const [state, color] of Object.entries(expected)) {
        const frame = modeCell(page, state, 'chips-inside').locator('.ui-select-field__chip-frame');
        await expect(frame, `${theme} ${state}`).toHaveCSS('border-top-color', color);
        // Below-chip selects keep marking the trigger.
        const trigger = modeCell(page, state, 'multiple').locator('.ui-select-field__trigger');
        await expect(trigger, `${theme} ${state}`).toHaveCSS('border-top-color', color);
      }
      expect(new Set(Object.values(expected)).size).toBe(4);
    }
  });

  test('UIC-FIELD-11.2 shows option shortcuts at the trailing edge', async ({ page, lab }) => {
    await lab.open('select-field', { section: 'Shortcuts' });
    await field(page, 'shortcuts')
      .getByRole('button', { name: /Paragraph style/ })
      .click();
    const heading = page.getByRole('option', { name: /^Heading 1 Chapter titles/ });
    const shortcut = heading.locator('.ui-select-field__option-shortcut');
    await expect(shortcut).toBeVisible();
    const [row, chord, label] = await Promise.all([
      heading.boundingBox(),
      shortcut.boundingBox(),
      heading.locator('.ui-select-field__option-label').boundingBox(),
    ]);
    expect(
      (row?.x ?? 0) + (row?.width ?? 0) - ((chord?.x ?? 0) + (chord?.width ?? 0)),
    ).toBeLessThan(16);
    expect(Math.abs((chord?.y ?? 0) - (label?.y ?? 0))).toBeLessThan(8);
    await expect(page.getByRole('option', { name: 'Quote' })).toBeVisible();
  });

  test('UIC-FIELD-11.3 shows an option hint beside the hovered row', async ({ page, lab }) => {
    await lab.open('select-field', { section: 'Shortcuts' });
    await field(page, 'shortcuts')
      .getByRole('button', { name: /Paragraph style/ })
      .click();
    const heading = page.getByRole('option', { name: /^Heading 2/ });
    await heading.hover();
    const hint = page.getByRole('tooltip');
    await expect(hint).toHaveText('Heading 2 (Ctrl+Alt+2)');
    const [row, box] = await Promise.all([heading.boundingBox(), hint.boundingBox()]);
    // Beside the row, not over it.
    expect(box?.x ?? 0).toBeGreaterThanOrEqual((row?.x ?? 0) + (row?.width ?? 0) - 1);
    await page.getByRole('option', { name: 'Quote' }).hover();
    await expect(hint).toBeHidden();
  });
});

for (const stylesheet of ['reference', 'shadcn']) {
  test(`UIC-SELECT-FIELD-4.4 draws one box around the chips inside it, on one line, in ${stylesheet}`, async ({
    page,
    lab,
  }) => {
    await lab.open('select-field', { stylesheet, theme: 'dark', section: 'Selection modes' });
    for (const state of ['resting', 'dirty', 'invalid', 'read-only', 'disabled']) {
      const box = modeCell(page, state, 'chips-inside');
      const trigger = box.locator('.ui-select-field__trigger');
      await expect(trigger, state).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
      await expect(trigger, state).toHaveCSS('box-shadow', 'none');
      const chips = box.locator('.ui-select-field__chip-frame .ui-select-field__chip');
      await expect(chips).toHaveCount(2);
      const [first, second] = [await boxOf(chips.first()), await boxOf(chips.last())];
      expect(second.y, state).toBe(first.y);
    }
  });
}

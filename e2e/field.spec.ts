import type { Locator, Page } from '@playwright/test';
import { expect, labField, matrixCell, test } from './fixtures.js';
import { boxOf } from './rects.js';

function cell(page: Page, state: string, layout: string): Locator {
  return matrixCell(page, `state=${state} layout=${layout}`);
}

test.describe('Field lab', () => {
  test('UIC-FIELD-1.12 fits compact text and select fields in a row of small buttons', async ({
    page,
    lab,
  }) => {
    await lab.open('field', { section: 'Compact rows' });
    const compact = page.locator('[data-lab-filter-row="compact"]');
    const roomy = page.locator('[data-lab-filter-row="default"]');
    const apply = await boxOf(compact.getByRole('button', { name: 'Apply' }));
    for (const name of ['Search', 'Owner']) {
      const fieldBox = await boxOf(
        compact.locator('.ui-field').filter({ has: page.getByRole('textbox', { name }) }),
      );
      expect(fieldBox.height, name).toBeLessThanOrEqual(apply.height + 1);
      expect(Math.abs(fieldBox.y - apply.y), name).toBeLessThanOrEqual(1);
    }
    const roomyOwner = await boxOf(roomy.locator('.ui-field').nth(2));
    expect(roomyOwner.height).toBeGreaterThan(apply.height + 8);

    const status = compact.locator('.ui-field').nth(1);
    expect((await boxOf(status)).height).toBeLessThanOrEqual(apply.height + 1);
    await status.getByRole('button').first().click();
    await page.getByRole('option', { name: 'Open' }).click();
    await expect(status).toHaveAttribute('data-dirty', 'true');
    await expect(status.getByRole('button', { name: 'Restore Status' })).toBeVisible();
    expect((await boxOf(status)).height).toBeLessThanOrEqual(apply.height + 1);

    const owner = compact.locator('.ui-field').nth(2);
    const ownerWidth = (await boxOf(owner)).width;
    await owner.getByRole('textbox', { name: 'Owner' }).fill('Maria 2');
    await expect(owner.locator('.ui-field__message')).toHaveText('Names have no digits.');
    expect((await boxOf(owner)).height).toBeGreaterThan(apply.height + 4);
    expect((await boxOf(owner)).width).toBeLessThanOrEqual(ownerWidth + 30);
    await owner.getByRole('button', { name: 'Restore Owner' }).press('Enter');
    await expect(owner.locator('.ui-field__message')).toBeEmpty();

    const narrow = page.locator('[data-lab-filter-row="compact-narrow"]');
    const row = await boxOf(narrow);
    const parts = narrow.locator('.ui-field, .ui-button');
    await expect(parts).toHaveCount(5);
    for (const part of await parts.all()) {
      const rect = await boxOf(part);
      expect(rect.x + rect.width).toBeLessThanOrEqual(row.x + row.width + 1);
    }
  });

  test('UIC-FIELD-1.1 UIC-FIELD-1.2 places the label for each layout and names the control', async ({
    page,
    lab,
  }) => {
    await lab.open('field', { section: 'Layouts and states' });
    const stacked = cell(page, 'resting', 'label-control');
    const label = await boxOf(stacked.locator('.ui-field__label'));
    const input = await boxOf(stacked.getByRole('textbox', { name: 'Fruit' }));
    expect(label.y + label.height).toBeLessThanOrEqual(input.y);

    const colon = cell(page, 'resting', 'label-colon-control');
    await expect(colon.locator('.ui-field__colon')).toHaveText(':');
    const colonLabel = await boxOf(colon.locator('.ui-field__label'));
    const colonInput = await boxOf(colon.getByRole('textbox', { name: 'Fruit' }));
    expect(colonLabel.x + colonLabel.width).toBeLessThanOrEqual(colonInput.x);
    expect(
      Math.abs(colonLabel.y + colonLabel.height / 2 - (colonInput.y + colonInput.height / 2)),
    ).toBeLessThan(2);

    const after = cell(page, 'resting', 'control-label');
    const afterInput = await boxOf(after.getByRole('textbox', { name: 'Fruit' }));
    expect(afterInput.x + afterInput.width).toBeLessThanOrEqual(
      (await boxOf(after.locator('.ui-field__label'))).x,
    );

    const only = cell(page, 'resting', 'control-only');
    await expect(only.locator('.ui-field__label')).toHaveCount(0);
    await expect(only.getByRole('textbox', { name: 'Fruit' })).toBeVisible();
    await stacked.locator('.ui-field__label').click();
    await expect(stacked.getByRole('textbox')).toBeFocused();
  });

  test('UIC-FIELD-2.7 keeps a plain input clean while it changes', async ({ page, lab }) => {
    await lab.open('field', { section: 'Plain input' });
    const plain = labField(page, 'plain');
    const input = plain.getByRole('textbox', { name: 'Filter text' });
    await input.fill('Pear');
    await input.press('Enter');
    await expect(page.locator('[data-lab-output="Plain value"]')).toHaveText('Pear');
    await expect(plain).not.toHaveAttribute('data-dirty');
    await expect(plain.getByRole('button', { name: 'Restore Filter text' })).toHaveCount(0);
    await lab.expectAccessible();
  });

  test('UIC-FIELD-3.2 shows each status with its message', async ({ page, lab }) => {
    await lab.open('field', { section: 'Layouts and states' });
    const expected = [
      ['required', 'invalid', 'A value is required.', 'rgb(207, 34, 46)'],
      ['invalid', 'invalid', 'A stone is not a fruit.', 'rgb(207, 34, 46)'],
      ['warning', 'warning', 'Limes are very sour.', 'rgb(135, 108, 0)'],
      ['pending', 'pending', 'Validating', 'rgb(89, 99, 110)'],
    ] as const;
    for (const [state, status, message, color] of expected) {
      const target = cell(page, state, 'label-control');
      await expect(target.locator('.ui-field')).toHaveAttribute('data-validation', status);
      await expect(target.locator('.ui-field__message')).toHaveText(message);
      await expect(target.locator('.ui-field__message')).toHaveCSS('color', color);
    }
    // The empty message keeps its line, so a status never moves what follows the field.
    const resting = cell(page, 'resting', 'label-control').locator('.ui-field__message');
    const invalid = cell(page, 'invalid', 'label-control').locator('.ui-field__message');
    expect((await boxOf(resting)).height).toBe((await boxOf(invalid)).height);
  });

  test('UIC-FIELD-1.4 UIC-FIELD-1.6 shows the help on hover and describes the control with the decoration', async ({
    page,
    lab,
  }) => {
    await lab.open('field', { section: 'Parts' });
    const parts = labField(page, 'parts');
    await expect(parts.getByRole('textbox', { name: 'Variety' })).toHaveAccessibleDescription(
      'The apple variety grown in this orchard. Imported',
    );
    await expect(parts.locator('.ui-field__decoration .ui-badge')).toHaveText('Imported');
    // Keyboard focus opens the tooltip at once: the input, then the restore button, then help.
    await parts.getByRole('textbox').focus();
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await expect(parts.getByRole('button', { name: 'Help for Variety' })).toBeFocused();
    await expect(page.getByRole('tooltip')).toHaveText(
      'Varieties are listed in the orchard catalogue.',
    );
  });

  test('UIC-FIELD-4.1 restores the committed value and keeps focus on the control', async ({
    page,
    lab,
  }) => {
    await lab.open('field', { section: 'Dirty and restore' });
    const section = page.locator('[data-lab-section="Dirty and restore"]');
    const input = section.getByRole('textbox', { name: 'Favourite fruit' });
    await input.fill('Apples');
    await expect(section.locator('.ui-field')).toHaveAttribute('data-dirty', 'true');
    await section.getByRole('button', { name: 'Restore Favourite fruit' }).click();
    await expect(input).toHaveValue('Apple');
    await expect(input).toBeFocused();
    await expect(section.getByRole('button', { name: 'Restore Favourite fruit' })).toHaveCount(0);

    await input.fill('Pear');
    await page.keyboard.press('Tab');
    await expect(section.getByRole('button', { name: 'Restore Favourite fruit' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(input).toHaveValue('Apple');
    await expect(input).toBeFocused();

    await input.fill('Plum');
    await section.getByRole('button', { name: 'Save' }).click();
    await expect(section.locator('[data-lab-output="Committed"]')).toHaveText('Plum');
    await expect(section.locator('.ui-field')).not.toHaveAttribute('data-dirty');
  });

  test('UIC-FIELD-4.1 draws the restore button inside the frame without resizing the control', async ({
    page,
    lab,
  }) => {
    await lab.open('field', { section: 'Restore inside the frame' });
    const section = page.locator('[data-lab-section="Restore inside the frame"]');
    // Each kind and the element that frames its value: the button lies inside it.
    const frames = {
      text: '.ui-text-field__input',
      multiline: '.ui-text-field__input',
      'text with unit': '.ui-text-field__group',
      'select multiple': '.ui-select-field__trigger',
      combobox: '.ui-combobox__field',
      number: '.ui-number-field__group',
      color: '.ui-color-field__trigger',
    };
    for (const [kind, frame] of Object.entries(frames)) {
      for (const width of ['280px', '160px']) {
        const clean = matrixCell(section, `kind=${kind} width=${width} state=clean`);
        const dirty = matrixCell(section, `kind=${kind} width=${width} state=dirty`);
        await dirty.scrollIntoViewIfNeeded();
        await expect(clean.locator('.ui-field-restore-button')).toHaveCount(0);
        const restore = await boxOf(dirty.locator('.ui-field-restore-button'));
        const framed = await boxOf(dirty.locator(frame).first());
        const message = `${kind} at ${width}`;
        expect(restore.x, message).toBeGreaterThanOrEqual(framed.x);
        expect(restore.x + restore.width, message).toBeLessThanOrEqual(framed.x + framed.width);
        expect(restore.y, message).toBeGreaterThanOrEqual(framed.y);
        expect(restore.y + restore.height, message).toBeLessThanOrEqual(framed.y + framed.height);
        const cleanWidth = (await boxOf(clean.locator('.ui-field__control'))).width;
        const dirtyWidth = (await boxOf(dirty.locator('.ui-field__control'))).width;
        expect(Math.abs(cleanWidth - dirtyWidth), message).toBeLessThanOrEqual(1);
      }
    }
  });

  test('UIC-FIELD-5.2 UIC-FIELD-5.3 undoes and redoes only the focused field', async ({
    page,
    lab,
  }) => {
    await lab.open('field', { section: 'Undo and redo' });
    const fruit = labField(page, 'fruit').getByRole('textbox', { name: 'Fruit' });
    const city = labField(page, 'city').getByRole('textbox', { name: 'City' });
    await fruit.fill('Figs');
    await city.fill('Oslox');
    await fruit.focus();
    await page.keyboard.press('ControlOrMeta+z');
    await expect(fruit).toHaveValue('Fig');
    await expect(city).toHaveValue('Oslox');
    await page.keyboard.press('ControlOrMeta+Shift+z');
    await expect(fruit).toHaveValue('Figs');

    await city.focus();
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(city).toHaveValue('Oslo');
    await expect(city).toBeFocused();
    await expect(fruit).toHaveValue('Figs');
    await expect(page.locator('[data-lab-output="Toolbar"]')).toHaveText('undo city');
    await page.getByRole('button', { name: 'Redo' }).click();
    await expect(city).toHaveValue('Oslox');
    await expect(fruit).toHaveValue('Figs');

    // A field in another field's description keeps its chords to itself.
    const dish = labField(page, 'dish').getByRole('textbox', { name: 'Dish' });
    const note = labField(page, 'dish').getByRole('textbox', { name: 'Note' });
    await dish.fill('Soups');
    await note.fill('hot');
    await page.keyboard.press('ControlOrMeta+z');
    await expect(note).toHaveValue('');
    await expect(dish).toHaveValue('Soups');
  });

  test('UIC-FIELD-6.1 UIC-FIELD-6.4 keeps native editing by default and separates custom actions from Clear', async ({
    page,
    lab,
  }) => {
    await lab.open('field', { section: 'Opting in to field menus' });
    const native = page.getByRole('textbox', { name: 'Native editing' });
    await expect(native).toHaveAccessibleDescription(
      'Right-click for the browser’s editing commands.',
    );
    await expect(page.getByText('Right-click for the browser’s editing commands.')).toBeVisible();
    await native.press('Shift+F10');
    await expect(page.getByRole('menu')).toHaveCount(0);
    const search = page.getByRole('textbox', { name: 'Search term' });
    await search.press('Shift+F10');
    await page.getByRole('menuitem', { name: 'Clear recent searches' }).click();
    await expect(search).toHaveValue('Pear');
    await expect(page.locator('[data-lab-output="recent-searches"]')).toHaveText('None');
    await search.press('Shift+F10');
    await page.getByRole('menuitem', { name: 'Clear', exact: true }).click();
    await expect(search).toHaveValue('');
  });

  test('UIC-FIELD-6.3 UIC-FIELD-6.4 opens the field menu from a right click and the keyboard and returns focus to the control', async ({
    page,
    lab,
  }) => {
    await lab.open('field', { section: 'Field menu' });
    const menuField = labField(page, 'menu');
    const input = menuField.getByRole('textbox', { name: 'Fruit' });
    const output = page.locator('[data-lab-output="Menu"]');
    await menuField.locator('.ui-field__label').click({ button: 'right' });
    await expect(page.getByRole('menu', { name: 'Fruit actions' })).toBeVisible();
    await lab.expectAccessible('.ui-menu-popover');
    await page.getByRole('menuitem', { name: 'Clear' }).click();
    await expect(input).toHaveValue('');
    await expect(output).toHaveText('clear');
    // Opened from outside the field, the menu returns focus to its control.
    await expect(input).toBeFocused();

    await input.focus();
    await page.keyboard.press('Shift+F10');
    // Clear is disabled once the field is empty, so focus starts on the next entry.
    await expect(page.getByRole('menuitem', { name: 'Reset' })).toBeFocused();
    await expect(page.getByRole('menuitem', { name: 'Clear' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    await page.keyboard.press('Escape');
    await expect(input).toBeFocused();

    // Reset puts back the committed value, Set to default the default.
    await page.keyboard.press('Shift+F10');
    await page.getByRole('menuitem', { name: 'Reset' }).click();
    await expect(input).toHaveValue('Pear');
    await expect(output).toHaveText('reset');
    await page.keyboard.press('Shift+F10');
    await page.getByRole('menuitem', { name: 'Set to default' }).click();
    await expect(input).toHaveValue('Apple');
    await expect(output).toHaveText('set-default');
    // Focus is back on the control, inside the field, so the chord undoes it.
    await expect(input).toBeFocused();
    await page.keyboard.press('ControlOrMeta+z');
    await expect(input).toHaveValue('Pear');
  });

  test('UIC-FIELD-3.8 settles a check that throws, then checks the next value', async ({
    page,
    lab,
  }) => {
    await page.clock.install();
    await lab.open('field', { section: 'Asynchronous check' });
    const handle = page.locator('[data-lab-field="async"]');
    const input = handle.getByRole('textbox', { name: 'Handle' });
    await input.fill('two words');
    await expect(handle).toHaveAttribute('data-validation', 'pending');
    await page.clock.runFor(300);
    await expect(handle).toHaveAttribute('data-validation', 'invalid');
    await expect(handle.locator('.ui-field__message')).toHaveText(
      'This value could not be checked.',
    );
    await handle.getByRole('button', { name: 'Retry validation for Handle' }).click();
    await expect(input).toBeFocused();
    await expect(input).toHaveValue('two words');
    await expect(handle).toHaveAttribute('data-validation', 'pending');
    await page.clock.runFor(300);
    await expect(handle).toHaveAttribute('data-validation', 'invalid');
    await input.fill('ada');
    await page.clock.runFor(800);
    await expect(handle).toHaveAttribute('data-validation', 'invalid');
    await expect(handle.locator('.ui-field__message')).toHaveText('ada is taken.');
  });

  test('UIC-FIELD-3.2 draws an invalid message in the danger color of the dark theme', async ({
    page,
    lab,
  }) => {
    await lab.open('field', { section: 'Layouts and states', theme: 'dark' });
    await expect(cell(page, 'invalid', 'label-control').locator('.ui-field__message')).toHaveCSS(
      'color',
      'rgb(255, 123, 114)',
    );
  });

  test('UIC-FIELD-3.7 UIC-FIELD-1.9 shows a required field message when its mode allows', async ({
    page,
    lab,
  }) => {
    await lab.open('field', { section: 'Validation modes' });
    const mode = (name: string) => matrixCell(page, `mode=${name}`);
    await expect(mode('immediate').getByRole('textbox')).toHaveAttribute('aria-invalid', 'true');
    const blur = mode('blur');
    await blur.getByRole('textbox').focus();
    await expect(blur.locator('.ui-field')).toHaveAttribute('data-focused', 'true');
    await expect(blur.getByRole('textbox')).not.toHaveAttribute('aria-invalid');
    await page.keyboard.press('Tab');
    await expect(blur.locator('.ui-field')).toHaveAttribute('data-touched', 'true');
    await expect(blur.getByRole('textbox')).toHaveAttribute('aria-invalid', 'true');
    const submit = mode('submit');
    await submit.getByRole('textbox').fill('a');
    await expect(submit.locator('.ui-field')).toHaveAttribute('data-filled', 'true');
    await submit.getByRole('textbox').fill('');
    await expect(submit.getByRole('textbox')).not.toHaveAttribute('aria-invalid');
    await submit.getByRole('button', { name: 'Show messages' }).click();
    await expect(submit.getByRole('textbox')).toHaveAttribute('aria-invalid', 'true');
  });

  test('UIC-FIELD-1.9 UIC-FIELD-3.7 stays untouched while focus moves between its parts and its menu', async ({
    page,
    lab,
  }) => {
    await lab.open('field', { section: 'Moving inside a field' });
    const parts = labField(page, 'blur-parts');
    const input = parts.getByRole('textbox', { name: 'Town' });
    await input.focus();
    await page.keyboard.press('Tab');
    await expect(parts.getByRole('button', { name: 'Help for Town' })).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(input).toBeFocused();
    // A required field leaves Clear out, and Reset waits for an edit, so Help takes focus.
    await page.keyboard.press('Shift+F10');
    await expect(page.getByRole('menuitem', { name: 'Help' })).toBeFocused();
    await expect(parts).toHaveAttribute('data-focused', 'true');
    await page.keyboard.press('Escape');
    await expect(input).toBeFocused();
    await expect(parts).toHaveAttribute('data-focused', 'true');
    await expect(parts).not.toHaveAttribute('data-touched');
    await expect(parts).toHaveAttribute('data-validation', 'valid');
    await input.blur();
    await expect(parts).not.toHaveAttribute('data-focused');
    await expect(parts).toHaveAttribute('data-touched', 'true');
    await expect(parts).toHaveAttribute('data-validation', 'invalid');
  });

  test('UIC-FIELD-3.5 UIC-FIELD-3.6 lists every issue in the message', async ({ page, lab }) => {
    await lab.open('field', { section: 'Several issues' });
    const issues = labField(page, 'issues');
    await expect(issues.locator('.ui-field__message li')).toHaveText([
      'Use 8 characters or more.',
      'Add a digit.',
      'A capital helps.',
    ]);
    await issues.getByRole('textbox').fill('abcdefgh1');
    await expect(issues.locator('.ui-field__message li')).toHaveText(['A capital helps.']);
    await expect(issues).toHaveAttribute('data-validation', 'warning');
  });

  test('UIC-FIELD-3.8 checks a value once it settles and reports the answer', async ({
    page,
    lab,
  }) => {
    // The check waits 300 ms and answers after 500 ms; a paused clock keeps each step observable.
    await page.clock.install();
    await lab.open('field', { section: 'Asynchronous check' });
    const handle = labField(page, 'async');
    const input = handle.getByRole('textbox', { name: 'Handle' });
    await expect(handle).toHaveAttribute('data-validation', 'valid');
    await page.clock.pauseAt(Date.now() + 1000);
    await input.fill('ada');
    await expect(handle).toHaveAttribute('data-validation', 'pending');
    await expect(handle.locator('.ui-field__message')).toHaveText('Validating');
    await page.clock.runFor(799);
    await expect(handle).toHaveAttribute('data-validation', 'pending');
    await page.clock.runFor(1);
    await expect(handle).toHaveAttribute('data-validation', 'invalid');
    await expect(handle.locator('.ui-field__message')).toHaveText('ada is taken.');
  });

  test('UIC-FIELD-3.8 checks a returning value and a replacement validator again', async ({
    page,
    lab,
  }) => {
    await page.clock.install();
    await lab.open('field', { section: 'Asynchronous check' });
    const handle = labField(page, 'async');
    const input = handle.getByRole('textbox', { name: 'Handle' });
    await expect(handle).toHaveAttribute('data-validation', 'valid');
    await page.clock.pauseAt(Date.now() + 1000);
    await input.press('End');
    await input.press('a');
    await input.press('Backspace');
    await expect(input).toHaveValue('lin');
    await expect(handle).toHaveAttribute('data-validation', 'pending');
    await page.clock.runFor(800);
    await expect(handle).toHaveAttribute('data-validation', 'valid');
    await page.getByRole('checkbox', { name: 'Reserve short handles' }).check();
    await expect(handle).toHaveAttribute('data-validation', 'pending');
    await page.clock.runFor(800);
    await expect(handle).toHaveAttribute('data-validation', 'invalid');
    await expect(handle.locator('.ui-field__message')).toHaveText('Short handles are reserved.');
  });

  test('UIC-FIELD-2.1 sends edits to the shown record while the next one loads', async ({
    page,
    lab,
  }) => {
    await page.clock.install();
    await lab.open('field', { section: 'Switching records' });
    await page.clock.pauseAt(Date.now() + 1000);
    await page.getByRole('button', { name: 'Load South' }).click();
    await expect(page.locator('[data-lab-output="Loading"]')).toHaveText('yes');
    const north = page.getByRole('textbox', { name: 'North fruit' });
    await north.fill('Pear');
    await expect(page.locator('[data-lab-output="Edited"]')).toHaveText('North');
    await expect(north).toHaveValue('Pear');
    await page.clock.runFor(2000);
    await expect(page.getByRole('textbox', { name: 'South fruit' })).toHaveValue('Quince');
  });

  test('UIC-FIELD-1.2 starts messages under the control, single or several, either direction', async ({
    page,
    lab,
  }) => {
    await lab.open('field', { section: 'Messages under the control' });
    const names = ['', 'rtl-'].flatMap((prefix) =>
      ['single', 'wrapped', 'several'].map((name) => `${prefix}${name}`),
    );
    const parts = async (name: string) => ({
      root: await boxOf(labField(page, name)),
      control: await boxOf(labField(page, name).locator('.ui-field__control')),
      message: await boxOf(labField(page, name).locator('.ui-field__message')),
    });
    const offsets: number[] = [];
    for (const name of names) {
      await expect(labField(page, name)).toHaveAttribute('data-validation', 'invalid');
      const { root, control, message } = await parts(name);
      if (name.startsWith('rtl-')) {
        expect(Math.abs(message.x + message.width - (control.x + control.width))).toBeLessThan(1);
      } else {
        expect(Math.abs(message.x - control.x)).toBeLessThan(1);
      }
      offsets.push(control.y - root.y);
    }
    // A wrapped message stays in the control's column.
    const wrapped = await parts('wrapped');
    expect(wrapped.message.height).toBeGreaterThan(20);
    expect(wrapped.message.x + wrapped.message.width).toBeLessThanOrEqual(
      wrapped.control.x + wrapped.control.width + 1,
    );
    // Several issues start where one does: the list has no indent and no bullets.
    const items = labField(page, 'several').locator('.ui-field__message li');
    await expect(items).toHaveCount(3);
    const several = await parts('several');
    expect(Math.abs((await boxOf(items.first())).x - several.control.x)).toBeLessThan(1);
    expect(await items.first().evaluate((node) => getComputedStyle(node).listStyleType)).toBe(
      'none',
    );

    // Without errors each control keeps its place in its field.
    await page.getByRole('button', { name: 'Fix the values' }).click();
    for (const [index, name] of names.entries()) {
      await expect(labField(page, name)).toHaveAttribute('data-validation', 'valid');
      const { root, control } = await parts(name);
      expect(Math.abs(control.y - root.y - (offsets[index] ?? 0))).toBeLessThan(1);
    }
    await lab.expectAccessible();
  });

  test('UIC-FIELD-3.13 shows messages in tooltips without moving the layout', async ({
    page,
    lab,
  }) => {
    await lab.open('field', { section: 'Messages in tooltips' });
    // A tooltip still leaving can overlap the next one entering; only the current one counts.
    const tooltip = page.locator('.ui-field__message-tooltip:not([data-exiting])');
    const row = page.locator('[data-lab-tooltip-row]');
    const below = page.locator('[data-lab-below-row]');
    const code = labField(page, 'tooltip-code');
    const input = code.getByRole('textbox', { name: 'Code' });
    const rowBefore = await boxOf(row);
    const belowBefore = await boxOf(below);
    // Invalid, described and announced, with no message drawn in the layout.
    await expect(input).toHaveAttribute('aria-invalid', 'true');
    await expect(input).toHaveAccessibleDescription(/No spaces\./);
    await expect(tooltip).toHaveCount(0);
    await input.focus();
    await expect(tooltip).toBeVisible();
    await expect(tooltip.locator('li')).toHaveText(['No spaces.', 'Capitals read better.']);
    await lab.expectAccessible();
    await page.keyboard.press('Escape');
    await expect(tooltip).toHaveCount(0);
    // Valid: no tooltip; one error again: it comes back.
    await input.fill('ABCD');
    await expect(input).not.toHaveAttribute('aria-invalid');
    await input.fill('AB');
    await expect(tooltip.locator('li')).toHaveText(['Use 4 characters or more.']);
    // Errors on other fields, shown on hover, and the asynchronous check, shown on focus.
    await page.getByRole('button', { name: 'Show errors' }).click();
    await labField(page, 'tooltip-select').locator('.ui-field__label').hover();
    await expect(tooltip).toHaveText('Fix this before saving.');
    await page.mouse.move(0, 0);
    await expect(tooltip).toHaveCount(0);
    await labField(page, 'tooltip-async').getByRole('textbox').focus();
    await expect(tooltip).toHaveText('That name is taken.');
    // Nothing moved while messages came and went.
    const rowAfter = await boxOf(row);
    const belowAfter = await boxOf(below);
    expect(rowAfter.height).toBe(rowBefore.height);
    expect(belowAfter.y - rowAfter.y).toBe(belowBefore.y - rowBefore.y);
  });

  test('UIC-FIELD-6.3 opens the field menu from the text inside every kind of control', async ({
    page,
    lab,
  }) => {
    await lab.open('field', { section: 'Menu everywhere in the field' });
    const area = page.locator('[data-lab-menu-everywhere]');
    const cases = [
      { name: 'Fruit', saved: 'Pear', read: 'value' },
      { name: 'Shopping list', saved: 'Pears\nFigs', read: 'value' },
      { name: 'Quantity', saved: '12', read: 'value' },
      { name: 'Note', saved: 'Pick the pears on Friday.', read: 'text' },
    ] as const;
    for (const { name, saved, read } of cases) {
      const control = area.getByRole('textbox', { name, exact: true });
      const valueOf = () =>
        control.evaluate(
          (node: HTMLInputElement, kind) =>
            kind === 'value' ? node.value : (node.textContent ?? ''),
          read,
        );
      await control.click();
      await page.keyboard.press('ControlOrMeta+End');
      await page.keyboard.type('7');
      // A secondary click right on the control's text opens the field's menu, not the browser's.
      await control.click({ button: 'right' });
      const opened = page.getByRole('menu', { name: `${name} actions` });
      await expect(opened, name).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(opened, name).toBeHidden();
      await expect(control, name).toBeFocused();
      // The unfinished edit stays, uncommitted, so Reset puts back the value the field started with.
      expect(await valueOf(), name).toBe(`${saved}7`);
      await control.click({ button: 'right' });
      await page.getByRole('menuitem', { name: 'Reset' }).click();
      expect(await valueOf(), name).toBe(saved);
      await expect(control, name).toBeFocused();
    }
  });

  test('UIC-FIELD-6.5 opens the help from the menu, with or without the help button', async ({
    page,
    lab,
  }) => {
    await page.clock.install();
    await lab.open('field', { section: 'Help from the menu' });
    const area = page.locator('[data-lab-help-menu]');
    const tooltip = page.locator('.ui-field__help-tooltip');
    const variety = area.getByRole('textbox', { name: 'Variety', exact: true });
    // Pointer: the tooltip points at the help button and stays as focus comes back.
    await variety.click({ button: 'right' });
    await page.getByRole('menuitem', { name: 'Help' }).click();
    await expect(tooltip).toHaveText('Use the name on the label.');
    await expect(variety).toBeFocused();
    await page.clock.runFor(300);
    await expect(tooltip).toBeVisible();
    const button = await area.getByRole('button', { name: 'Help for Variety' }).boundingBox();
    const tip = await tooltip.boundingBox();
    expect(
      Math.abs(
        (tip?.x ?? 0) + (tip?.width ?? 0) / 2 - ((button?.x ?? 0) + (button?.width ?? 0) / 2),
      ),
    ).toBeLessThan(4);
    await page.keyboard.press('Escape');
    await expect(tooltip).toHaveCount(0);
    await expect(variety).toHaveValue('Comice');

    // Keyboard, without a help button: the tooltip sits against the control.
    const grower = area.getByRole('textbox', { name: 'Grower', exact: true });
    await expect(area.getByRole('button', { name: 'Help for Grower' })).toHaveCount(0);
    await expect(grower).toHaveAccessibleDescription('Use the name on the label.');
    await grower.focus();
    await page.keyboard.press('Shift+F10');
    await page.getByRole('menuitem', { name: 'Help' }).focus();
    await page.keyboard.press('Enter');
    await expect(tooltip).toBeVisible();
    const control = await grower.boundingBox();
    const below = await tooltip.boundingBox();
    expect(below?.y ?? 0).toBeGreaterThanOrEqual((control?.y ?? 0) + (control?.height ?? 0) - 1);
    await page.keyboard.press('Tab');
    await expect(tooltip).toHaveCount(0);

    // Read-only fields and number fields offer it too; changed help shows, removed help goes.
    const orchard = area.getByRole('textbox', { name: 'Orchard', exact: true });
    await orchard.click({ button: 'right' });
    await page.getByRole('menuitem', { name: 'Help' }).click();
    await expect(tooltip).toBeVisible();
    await area.getByRole('button', { name: 'Change the help' }).click();
    const crates = area.getByRole('textbox', { name: 'Crates', exact: true });
    await crates.click({ button: 'right' });
    await page.getByRole('menuitem', { name: 'Help' }).click();
    await expect(tooltip).toHaveText('Use the name printed on the crate.');
    await area.getByRole('button', { name: 'Remove the help' }).click();
    await expect(tooltip).toHaveCount(0);
    await crates.click({ button: 'right' });
    await expect(page.getByRole('menuitem', { name: 'Help' })).toHaveCount(0);
    await expect(page.getByRole('menuitem', { name: 'Reset' })).toBeVisible();
    await page.keyboard.press('Escape');
    await lab.expectAccessible();
  });
});

test('UIC-FIELD-8.5 submits, resets and validates fields outside the form they name', async ({
  page,
  lab,
}) => {
  await lab.open('field', { section: 'Form association' });
  const demo = page.locator('[data-lab-demo="form-association"]');
  const output = demo.locator('[data-lab-output="form-association"]');
  await demo.getByRole('button', { name: 'Submit order' }).click();
  await expect(output).toHaveText('reference=A-12, item=Pen, item=Pen, from=9, to=17');
  const reference = demo.getByRole('textbox', { name: 'Reference' });
  await reference.fill('');
  await demo.getByRole('button', { name: 'Submit order' }).click();
  await expect(output).toHaveText('reference=A-12, item=Pen, item=Pen, from=9, to=17');
  expect(await demo.locator('form').evaluate((form: HTMLFormElement) => form.checkValidity())).toBe(
    false,
  );
  await demo.getByRole('button', { name: 'Reset order' }).click();
  await expect(reference).toHaveValue('A-12');
  await reference.fill('B-7');
  await demo.getByRole('button', { name: 'Submit order' }).click();
  await expect(output).toHaveText('reference=B-7, item=Pen, item=Pen, from=9, to=17');
});

for (const stylesheet of ['reference', 'shadcn']) {
  test(`UIC-FIELD-1.4 keeps labels and inputs level beside a taller field in ${stylesheet}`, async ({
    page,
    lab,
  }) => {
    await lab.open('field', { stylesheet, section: 'Help' });
    const fields = page.locator('[data-lab-section="Help"] .ui-field');
    for (const part of ['.ui-field__label', '.ui-field__control']) {
      const first = await boxOf(fields.nth(0).locator(part));
      const second = await boxOf(fields.nth(1).locator(part));
      expect(second.y).toBeCloseTo(first.y, 0);
    }
  });
}

test('UIC-FIELD-1.2 keeps a label after a narrow control beside it', async ({ page, lab }) => {
  for (const [name, control] of [
    ['pin-input', '.ui-pin-input__group'],
    ['select-field', '.ui-select-field__trigger'],
    ['relative-date-field', '.ui-field__control > :last-child'],
  ] as const) {
    await lab.open(name);
    const box = cell(page, 'resting', 'control-label').first();
    const end = await boxOf(box.locator(control));
    const label = await boxOf(box.locator('.ui-field__label'));
    expect(label.x - (end.x + end.width), name).toBeCloseTo(6, 0);
  }
});

import type { Locator, Page } from '@playwright/test';
import {
  controlHeight,
  expect,
  labField,
  labOutput,
  matrixCell,
  test,
  twoFrames,
} from './fixtures.js';
import { boxOf } from './rects.js';

function cell(page: Page, stepper: string, state: string, layout = 'label-control'): Locator {
  return matrixCell(page, `stepper=${stepper} state=${state} layout=${layout}`);
}

test.describe('Number Field lab', () => {
  test('UIC-NUMBER-FIELD-3.1 presses a button in an affix beside the step buttons', async ({
    page,
    lab,
  }) => {
    await lab.open('number-field', { section: 'A control in an affix' });
    const demo = page.locator('[data-lab-demo="unit-switch"]');
    await demo.getByRole('button', { name: 'km' }).click();
    await expect(demo.locator('[data-lab-output="unit"]')).toHaveText('mi');
    await demo.getByRole('button', { name: /^Increase/ }).click();
    await expect(demo.getByRole('textbox', { name: 'Distance' })).toHaveValue('13');
  });

  test('UIC-NUMBER-FIELD-1.3 frames the input between step buttons that step from the keyboard too', async ({
    page,
    lab,
  }) => {
    await lab.open('number-field', { section: 'Layouts and states' });
    const resting = cell(page, 'shown', 'resting');
    const input = resting.getByRole('textbox', { name: 'Weight' });
    const group = await resting.locator('.ui-number-field__group').boundingBox();
    const decrement = await resting.locator('.ui-number-field__decrement').boundingBox();
    const increment = await resting.locator('.ui-number-field__increment').boundingBox();
    const box = await input.boundingBox();
    expect(group?.height).toBe(await controlHeight(page, 'md'));
    expect((decrement?.x ?? 0) + (decrement?.width ?? 0)).toBeLessThanOrEqual(box?.x ?? 0);
    expect(increment?.x ?? 0).toBeGreaterThanOrEqual((box?.x ?? 0) + (box?.width ?? 0));

    await resting.getByRole('button', { name: 'Increase Weight' }).click();
    await expect(input).toHaveValue('5');
    await expect(input).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await expect(input).toHaveValue('3');

    const hidden = cell(page, 'hidden', 'resting');
    await expect(hidden.getByRole('button', { name: 'Increase Weight' })).toHaveCount(0);
    await hidden.getByRole('textbox').focus();
    await page.keyboard.press('ArrowUp');
    await expect(hidden.getByRole('textbox')).toHaveValue('5');
    await expect(cell(page, 'shown', 'invalid').getByRole('textbox')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    await lab.expectAccessible();
  });

  test('UIC-NUMBER-FIELD-2.1 UIC-NUMBER-FIELD-2.2 UIC-FIELD-1.11 commits on leaving, snapping or reporting the value', async ({
    page,
    lab,
  }) => {
    await lab.open('number-field', { section: 'Range and step' });
    const snap = labField(page, 'snap').getByRole('textbox', { name: 'Weight' });
    await snap.fill('12');
    await expect(labOutput(page, 'Committed')).toHaveText('2.5');
    // Tab reads the typed number and reaches the restore button; leaving the field commits.
    await snap.press('Tab');
    await expect(snap).toHaveValue('10');
    await expect(
      labField(page, 'snap').getByRole('button', { name: 'Restore Weight' }),
    ).toBeFocused();
    await expect(labField(page, 'snap')).toHaveAttribute('data-dirty', 'true');
    await expect(labOutput(page, 'Committed')).toHaveText('2.5');
    await page.keyboard.press('Tab');
    await expect(labOutput(page, 'Committed')).toHaveText('10');
    await expect(labField(page, 'snap')).not.toHaveAttribute('data-dirty');
    expect(await page.evaluate(() => document.activeElement?.localName)).not.toBe('body');
    await snap.fill('3.3');
    await snap.press('Enter');
    await expect(snap).toHaveValue('3.5');

    const validate = labField(page, 'validate');
    const length = validate.getByRole('textbox', { name: 'Length' });
    await length.fill('12');
    await length.press('Tab');
    await expect(length).toHaveValue('12');
    await expect(validate.locator('.ui-field__message')).toHaveText('Enter 10 or less.');
    await length.fill('1.7');
    await length.press('Tab');
    await expect(validate.locator('.ui-field__message')).toHaveText(
      'Enter a value in steps of 0.5.',
    );
    await length.fill('2.5');
    await length.press('Tab');
    await expect(validate).toHaveAttribute('data-validation', 'valid');
  });

  test('UIC-NUMBER-FIELD-1.2 formats currency, percent and a German unit', async ({
    page,
    lab,
  }) => {
    await lab.open('number-field', { section: 'Formats and locales' });
    await expect(labField(page, 'currency').getByRole('textbox')).toHaveValue('€1,234.50');
    await expect(labField(page, 'percent').getByRole('textbox')).toHaveValue('25%');
    await expect(labField(page, 'placeholder').getByRole('textbox')).toHaveAttribute(
      'placeholder',
      'No tip',
    );
    const german = labField(page, 'german').getByRole('textbox');
    await expect(german).toHaveValue('1.234,5 km');
    await german.fill('2.000,5');
    await german.press('Tab');
    await expect(german).toHaveValue('2.000,5 km');
  });

  test('UIC-NUMBER-FIELD-1.2 UIC-NUMBER-FIELD-2.1 shows every digit and keeps a value a reader tabs through', async ({
    page,
    lab,
  }) => {
    await lab.open('number-field', { section: 'Precise values' });
    const precise = labField(page, 'precise').getByRole('textbox', { name: 'Ratio' });
    await expect(precise).toHaveValue('1.23456');
    const rate = labField(page, 'capped').getByRole('textbox', { name: 'Rate' });
    await expect(rate).toHaveValue('12%');
    await precise.click();
    await precise.press('Tab');
    await rate.press('Enter');
    await rate.press('Tab');
    await expect(labOutput(page, 'Precise commit')).toHaveText('none');
    await expect(labField(page, 'capped')).not.toHaveAttribute('data-dirty');
    await rate.fill('13');
    await rate.press('Enter');
    await expect(labOutput(page, 'Precise commit')).toHaveText('0.13');
  });

  test('UIC-NUMBER-FIELD-1.2 refuses a German 1.5 instead of reading 15', async ({ page, lab }) => {
    await lab.open('number-field', { section: 'Formats and locales' });
    const german = labField(page, 'german');
    const input = german.getByRole('textbox');
    await input.fill('1.5');
    await input.press('Tab');
    await expect(input).toHaveValue('1.5');
    await expect(input).toHaveAttribute('aria-invalid', 'true');
    await expect(german.locator('.ui-field__message')).toHaveText('Enter a number.');
    await input.fill('1,5');
    await input.press('Enter');
    await expect(input).toHaveValue('1,5 km');
    await expect(input).not.toHaveAttribute('aria-invalid', 'true');
  });

  test('UIC-NUMBER-FIELD-1.2 reads a dot typed in French as the decimal comma', async ({
    page,
    lab,
  }) => {
    await lab.open('number-field', { section: 'Formats and locales' });
    const french = labField(page, 'french').getByRole('textbox', { name: 'Hauteur' });
    await expect(french).toHaveValue('1,5');
    await french.selectText();
    await page.keyboard.type('0.25');
    await expect(french).toHaveValue('0,25');
    await page.keyboard.press('Enter');
    await expect(french).toHaveValue('0,25');
    // A dot typed between digits keeps the caret after it.
    await french.selectText();
    await page.keyboard.type('125');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.type('.');
    await page.keyboard.type('3');
    await expect(french).toHaveValue('1,325');
    await page.keyboard.press('Tab');
    await expect(french).toHaveValue('1,325');
  });

  test('UIC-NUMBER-FIELD-2.3 restores, undoes and clears from the field menu', async ({
    page,
    lab,
  }) => {
    await lab.open('number-field', { section: 'Dirty, restore, undo and the field menu' });
    const dirty = labField(page, 'dirty');
    const input = dirty.getByRole('textbox', { name: 'Servings' });
    await dirty.getByRole('button', { name: 'Increase Servings' }).click();
    await expect(input).toHaveValue('5');
    await expect(dirty).toHaveAttribute('data-dirty', 'true');
    await dirty.getByRole('button', { name: 'Restore Servings' }).click();
    await expect(input).toHaveValue('4');
    await page.keyboard.press('ControlOrMeta+z');
    await expect(input).toHaveValue('5');
    await dirty.locator('.ui-field__label', { hasText: 'Servings' }).click({ button: 'right' });
    await page.getByRole('menuitem', { name: 'Clear' }).click();
    await expect(input).toHaveValue('');
    await dirty.locator('.ui-field__label', { hasText: 'Servings' }).click({ button: 'right' });
    await page.getByRole('menuitem', { name: 'Set to default' }).click();
    await expect(input).toHaveValue('2');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(labOutput(page, 'Saved')).toHaveText('2');
  });

  test('UIC-NUMBER-FIELD-1.3 frames an invalid field in the danger color of the dark theme', async ({
    page,
    lab,
  }) => {
    await lab.open('number-field', { section: 'Layouts and states', theme: 'dark' });
    await expect(cell(page, 'shown', 'invalid').locator('.ui-number-field__group')).toHaveCSS(
      'border-top-color',
      'rgb(255, 123, 114)',
    );
  });

  test('UIC-NUMBER-FIELD-3.1 frames literal affixes and keeps the locale grouping', async ({
    page,
    lab,
  }) => {
    await lab.open('number-field', { section: 'Literal affixes' });
    const rent = labField(page, 'rent');
    const input = rent.getByRole('textbox', { name: 'Rent' });
    await expect(input).toHaveValue('1,250');
    const start = await rent.locator('.ui-number-field__start').boundingBox();
    const box = await input.boundingBox();
    const end = await rent.locator('.ui-number-field__end').boundingBox();
    expect((start?.x ?? 0) + (start?.width ?? 0)).toBeLessThanOrEqual(box?.x ?? 0);
    expect(end?.x ?? 0).toBeGreaterThanOrEqual((box?.x ?? 0) + (box?.width ?? 0));
    await expect(rent.locator('.ui-number-field__end')).toHaveText('/mo');
    await expect(labField(page, 'lakh').getByRole('textbox')).toHaveValue('12,50,000');
  });

  test('UIC-NUMBER-FIELD-3.7 turns an angle up from the start and down from the end', async ({
    page,
    lab,
  }) => {
    await lab.open('number-field', { section: 'Turning steps' });
    const field = labField(page, 'turn');
    const input = field.getByRole('textbox', { name: 'Angle' });
    const counterclockwise = field.getByRole('button', { name: 'Turn counterclockwise Angle' });
    const clockwise = field.getByRole('button', { name: 'Turn clockwise Angle' });
    expect((await boxOf(counterclockwise)).x).toBeLessThan((await boxOf(clockwise)).x);
    await counterclockwise.click();
    await expect(input).toHaveValue('105');
    await clockwise.click({ modifiers: ['Shift'] });
    await expect(input).toHaveValue('60');
    await expect(labOutput(page, 'Angle')).toHaveText('60');
  });

  test('UIC-NUMBER-FIELD-3.2 steps by larger and smaller amounts with Shift and Alt', async ({
    page,
    lab,
  }) => {
    await lab.open('number-field', { section: ['Fast steps', 'Fine steps'] });
    const input = labField(page, 'fast').getByRole('textbox', { name: 'Opacity' });
    await input.focus();
    await page.keyboard.press('Shift+ArrowUp');
    await expect(input).toHaveValue('50');
    await expect(labOutput(page, 'Opacity')).toHaveText('50');
    await page.keyboard.press('Alt+ArrowDown');
    await expect(input).toHaveValue('49.9');
    await page.keyboard.press('ArrowUp');
    await expect(input).toHaveValue('50');
    const fine = labField(page, 'fine').getByRole('textbox', { name: 'Fine increment' });
    await fine.focus();
    await page.keyboard.press('Alt+ArrowUp');
    await expect(fine).toHaveValue('0.0000002');
    await expect(labOutput(page, 'Fine committed')).toHaveText('2e-7');
  });

  test('UIC-NUMBER-FIELD-3.2 steps by the modifier step when a step button is pressed with Shift or Alt', async ({
    page,
    lab,
  }) => {
    await page.clock.install();
    await lab.open('number-field', { section: 'Fast steps' });
    const fast = labField(page, 'fast');
    const input = fast.getByRole('textbox', { name: 'Opacity' });
    const increase = fast.getByRole('button', { name: 'Increase Opacity' });
    const decrease = fast.getByRole('button', { name: 'Decrease Opacity' });
    await increase.click({ modifiers: ['Shift'] });
    await expect(input).toHaveValue('50');
    await expect(labOutput(page, 'Opacity')).toHaveText('50');
    // Held down, a modified press still steps once.
    await increase.hover();
    await page.keyboard.down('Shift');
    await page.mouse.down();
    await page.clock.runFor(600);
    await page.mouse.up();
    await page.keyboard.up('Shift');
    await expect(input).toHaveValue('60');
    await decrease.click({ modifiers: ['Alt'] });
    await expect(input).toHaveValue('59.9');
    // A plain press steps by `step` onto its grid.
    await increase.click();
    await expect(input).toHaveValue('60');
    await expect(labOutput(page, 'Opacity')).toHaveText('60');
  });

  test('UIC-NUMBER-FIELD-3.3 abandons a scrub when the field becomes read-only', async ({
    page,
    lab,
  }) => {
    await lab.open('number-field', { section: 'Lock during a scrub' });
    const demo = page.locator('[data-lab-demo="locked-scrub"]');
    const input = demo.getByRole('textbox', { name: 'Amount' });
    const scrubber = demo.locator('.ui-number-field__scrubber');
    await scrubber.scrollIntoViewIfNeeded();
    await twoFrames(page);
    const handle = await boxOf(scrubber);
    const x = handle.x + handle.width / 2;
    const y = handle.y + handle.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 8, y);
    await expect(input).toHaveValue('6');
    await expect(input).toHaveAttribute('readonly');
    await page.mouse.move(x + 24, y);
    await page.mouse.up();
    await expect(input).toHaveValue('6');
    await expect(labOutput(page, 'Scrub committed')).toHaveText('4');
    await lab.expectAccessible('[data-lab-demo="locked-scrub"]');
  });

  test('UIC-NUMBER-FIELD-3.3 scrubs the value by dragging its handle sideways', async ({
    page,
    lab,
  }) => {
    await lab.open('number-field', { section: 'Fast steps' });
    const fast = labField(page, 'fast');
    const input = fast.getByRole('textbox', { name: 'Opacity' });
    const scrubber = fast.locator('.ui-number-field__scrubber');
    await scrubber.scrollIntoViewIfNeeded();
    const handle = await boxOf(scrubber);
    const x = handle.x + handle.width / 2;
    const y = handle.y + handle.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 20, y, { steps: 4 });
    await expect(input).toHaveValue('45');
    await expect(labOutput(page, 'Opacity')).toHaveText('40');
    await page.mouse.move(x - 4, y, { steps: 2 });
    await expect(input).toHaveValue('39');
    await page.mouse.up();
    await expect(labOutput(page, 'Opacity')).toHaveText('39');
  });
  test('UIC-NUMBER-FIELD-3.5 UIC-NUMBER-FIELD-3.6 steps a font size through its presets', async ({
    page,
    lab,
  }) => {
    await lab.open('number-field', { section: 'Preset steps' });
    const size = labField(page, 'font-size');
    const input = size.getByRole('textbox', { name: 'Font size' });
    const increase = size.getByRole('button', { name: 'Increase Font size' });
    const decrease = size.getByRole('button', { name: 'Decrease Font size' });
    await expect(increase.locator('.ui-glyph')).toHaveAttribute('data-glyph', 'increase-font-size');
    await expect(decrease.locator('.ui-glyph')).toHaveAttribute('data-glyph', 'decrease-font-size');
    await increase.click();
    await expect(input).toHaveValue('12');
    await increase.click();
    await expect(input).toHaveValue('14');
    await expect(labOutput(page, 'Font size')).toHaveText('14');
    await expect(input).toBeFocused();
    await input.fill('13');
    await input.press('Enter');
    await expect(labOutput(page, 'Font size')).toHaveText('13');
    await input.press('ArrowDown');
    await expect(input).toHaveValue('12');
    await input.fill('100');
    await input.press('Enter');
    await expect(increase).toBeDisabled();
    await input.press('ArrowDown');
    await expect(input).toHaveValue('96');
    await expect(
      matrixCell(page, 'state=at last preset').getByRole('button', { name: 'Increase Size' }),
    ).toBeDisabled();
    await lab.expectAccessible('[data-lab-field="font-size"]');
  });
});

test.describe('Number Field lab, Arabic locale', () => {
  test('UIC-NUMBER-FIELD-1.2 reads a decimal point after Latin digits in an Arabic field', async ({
    page,
    lab,
  }) => {
    await lab.open('number-field', { section: 'Formats and locales' });
    const input = labField(page, 'arabic').getByRole('textbox', { name: 'المبلغ' });
    await input.selectText();
    await input.pressSequentially('1234.5');
    await input.press('Enter');
    await expect(input).toHaveValue('1,234.5');
    await input.selectText();
    await input.pressSequentially('٧٫٢٥');
    await input.press('Tab');
    await expect(input).toHaveValue('٧٫٢٥');
  });

  test('UIC-NUMBER-FIELD-1.2 adds Latin digits to a number shown in Arabic ones', async ({
    page,
    lab,
  }) => {
    await lab.open('number-field');
    const input = labField(page, 'arabic').getByRole('textbox', { name: 'المبلغ' });
    await expect(input).toHaveValue('١٢٫٥');
    await input.press('End');
    await input.pressSequentially('5');
    await expect(input).toHaveValue('١٢٫٥٥');
    await input.selectText();
    await input.pressSequentially('.5');
    await input.press('Enter');
    await expect(input).toHaveValue('0.5');
  });
});

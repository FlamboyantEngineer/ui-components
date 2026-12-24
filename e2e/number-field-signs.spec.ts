import type { Locator, Page } from '@playwright/test';
import { expect, labField, labOutput, labTest } from './fixtures.js';

const test = labTest('number-field', { section: ['Formats and locales', 'Range and step'] });

const enDash = '\u2013';
const fullWidthMinus = '\uff0d';

function signedInput(page: Page): Locator {
  return labField(page, 'signed').getByRole('textbox', { name: 'Elevation' });
}

test('UIC-NUMBER-FIELD-1.2 reads a dash typed or inserted as the sign as a minus', async ({
  page,
}) => {
  const input = signedInput(page);
  const output = labOutput(page, 'Elevation committed');
  await input.selectText();
  await page.keyboard.type(`${enDash}5`);
  await expect(input).toHaveValue('-5');
  await page.keyboard.press('Tab');
  await expect(input).toHaveValue('-5');
  await expect(output).toHaveText('-5');
  await input.selectText();
  await page.keyboard.insertText(`${fullWidthMinus}7`);
  await expect(input).toHaveValue('-7');
  await page.keyboard.press('Enter');
  await expect(output).toHaveText('-7');
  // Before digits already typed, with the caret kept after it.
  await input.selectText();
  await page.keyboard.type('12');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.insertText(enDash);
  await page.keyboard.type('3');
  await expect(input).toHaveValue('-312');
});

test('UIC-NUMBER-FIELD-1.2 reads a dash pasted over the whole text and into a part of it', async ({
  page,
}) => {
  const input = signedInput(page);
  const price = labField(page, 'currency').getByRole('textbox', { name: 'Price' });
  // The text to paste comes from another input, as the clipboard itself needs a permission.
  await page.evaluate((text) => {
    const source = document.createElement('input');
    source.setAttribute('aria-label', 'Paste source');
    source.value = text;
    document.body.append(source);
  }, `${enDash}5`);
  await page.getByRole('textbox', { name: 'Paste source' }).selectText();
  await page.keyboard.press('ControlOrMeta+c');
  await input.selectText();
  await page.keyboard.press('ControlOrMeta+v');
  await expect(input).toHaveValue('-5');
  await expect(labOutput(page, 'Elevation committed')).toHaveText('-5');
  await price.selectText();
  await page.keyboard.press('ControlOrMeta+v');
  await expect(price).toHaveValue('-€5.00');
  await input.selectText();
  await page.keyboard.type('12');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ControlOrMeta+v');
  await expect(input).toHaveValue('-512');
});

test('UIC-NUMBER-FIELD-1.2 undoes a rewritten dash as one keystroke', async ({ page }) => {
  const input = signedInput(page);
  await input.selectText();
  await page.keyboard.type('12');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.type(enDash);
  await expect(input).toHaveValue('-12');
  // The browser's own undo, as its Edit menu runs it: the undo chord is the field's.
  await page.evaluate(() => document.execCommand('undo'));
  await expect(input).toHaveValue('12');
});

test('UIC-NUMBER-FIELD-1.2 refuses a dash where a hyphen is refused', async ({ page }) => {
  const input = signedInput(page);
  const weight = page.getByRole('textbox', { name: 'Weight' });
  for (const sign of ['-', enDash]) {
    await input.selectText();
    await page.keyboard.type(`5${sign}7`);
    await expect(input).toHaveValue('57');
    await weight.selectText();
    await page.keyboard.type(`${sign}5`);
    await expect(weight).toHaveValue('5');
  }
  // A refused dash leaves the caret where it was.
  await input.selectText();
  await page.keyboard.type('1234');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.type(`${enDash}0`);
  await expect(input).toHaveValue('12034');
});

test('UIC-NUMBER-FIELD-1.2 reads a full-width minus an input method composes', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'Only the Chromium protocol drives an input method.');
  const input = signedInput(page);
  const session = await page.context().newCDPSession(page);
  const compose = (text: string) =>
    session.send('Input.imeSetComposition', {
      text,
      selectionStart: text.length,
      selectionEnd: text.length,
    });
  await input.fill('');
  await compose(fullWidthMinus);
  await compose(`${fullWidthMinus}5`);
  await expect(input).toHaveValue(`${fullWidthMinus}5`);
  await session.send('Input.insertText', { text: `${fullWidthMinus}5` });
  await expect(input).toHaveValue('-5');
  await page.keyboard.press('Enter');
  await expect(labOutput(page, 'Elevation committed')).toHaveText('-5');
  // Tab leaves an unfinished composition.
  await input.fill('');
  await compose(`${fullWidthMinus}8`);
  await page.keyboard.press('Tab');
  await expect(input).toHaveValue('-8');
  await expect(labOutput(page, 'Elevation committed')).toHaveText('-8');
});

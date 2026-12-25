import type { Locator, Page } from '@playwright/test';
import { controlHeight, expect, labField, labOutput, matrixCell, test } from './fixtures.js';
import { boxOf, drag } from './rects.js';
import { swatchInkCount } from './swatch-ink.js';

function cell(page: Page, state: string, layout = 'label-control'): Locator {
  return matrixCell(page, `state=${state} layout=${layout}`);
}

const hexLabelIn = (dialog: ReturnType<Page['getByRole']>) =>
  dialog.locator('.ui-color-field__hex .ui-color-field__channel-label');

test.describe('Color Field lab', () => {
  test('UIC-COLOR-FIELD-1.2 shows a swatch and the color text for each state and format', async ({
    page,
    lab,
  }) => {
    await lab.open('color-field');
    const trigger = cell(page, 'resting').locator('.ui-color-field__trigger');
    await expect(trigger).toHaveAccessibleName('Accent #336699');
    expect((await trigger.boundingBox())?.height).toBe(await controlHeight(page, 'md'));
    await expect(cell(page, 'resting').locator('.ui-color-swatch')).toHaveCSS(
      'background-color',
      'rgb(51, 102, 153)',
    );
    await expect(cell(page, 'required').locator('.ui-color-field__value')).toHaveText('No color');
    await expect(
      labField(page, 'placeholder').locator('.ui-color-field__trigger'),
    ).toHaveAccessibleName('Border Same as the text');
    const readOnly = cell(page, 'read-only').locator('.ui-color-field__trigger');
    await expect(readOnly).toBeEnabled();
    await readOnly.click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(cell(page, 'disabled').locator('.ui-color-field__trigger')).toBeDisabled();
    const formatValue = (address: string) =>
      matrixCell(page, address).locator('.ui-color-field__value');
    await expect(formatValue('format=rgb transparency=off color=opaque')).toHaveText(
      'rgb(51, 102, 153)',
    );
    await expect(formatValue('format=hsb transparency=off color=opaque')).toHaveText(
      'hsb(210, 66.67%, 60%)',
    );
    await expect(formatValue('format=rgb transparency=off color=translucent')).toHaveText(
      'rgba(51, 102, 153, 0.75)',
    );
    await expect(formatValue('format=hex transparency=allowed color=opaque')).toHaveText(
      '#336699FF',
    );
    await lab.expectAccessible(
      '[data-lab-section="Layouts and states"], [data-lab-section="Picking and clearing"], [data-lab-section="Formats"]',
    );
  });

  test('UIC-COLOR-FIELD-1.3 UIC-COLOR-FIELD-2.1 picks in the popover and commits on close', async ({
    page,
    lab,
  }) => {
    await lab.open('color-field');
    const picking = labField(page, 'picking');
    const trigger = picking.locator('.ui-color-field__trigger');
    await trigger.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog', { name: 'Marker' });
    await expect(dialog).toBeVisible();
    const popover = page.locator('.ui-color-field__popover');
    await expect(popover).toHaveAttribute('data-placement', 'bottom');
    const box = await popover.boundingBox();
    const anchor = await trigger.boundingBox();
    expect(box?.y).toBeGreaterThan((anchor?.y ?? 0) + (anchor?.height ?? 0));
    expect((await page.locator('.ui-color-field__area').boundingBox())?.width).toBe(192);
    await lab.expectAccessible('.ui-color-field__popover');

    await dialog.getByRole('slider', { name: 'Hue' }).focus();
    await page.keyboard.press('ArrowRight');
    await expect(labOutput(page, 'Changed')).toHaveText(/^#[0-9a-f]{6}$/);
    await expect(labOutput(page, 'Committed')).toHaveText('none');
    const hex = dialog.getByRole('textbox', { name: 'Hex color' });
    await hex.fill('#FF8800');
    await hex.press('Enter');
    await expect(labOutput(page, 'Changed')).toHaveText('#ff8800');
    await expect(hex).toBeFocused();
    await expect(hex).toHaveValue('#FF8800');
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(trigger).toBeFocused();
    await expect(labOutput(page, 'Committed')).toHaveText('#ff8800');
    await expect(trigger).toHaveAccessibleName('Marker #FF8800');

    await trigger.evaluate((element) => element.scrollIntoView({ block: 'end' }));
    await trigger.press('Enter');
    await expect(popover).toHaveAttribute('data-placement', 'top');
    const flipped = await boxOf(popover);
    const movedAnchor = await boxOf(trigger);
    expect(flipped.y + flipped.height).toBeLessThan(movedAnchor.y);
    await page.keyboard.press('Escape');
  });

  test('UIC-COLOR-FIELD-3.2 reads rgb() and color names in the hex input and refuses other text', async ({
    page,
    lab,
  }) => {
    await lab.open('color-field');
    const picking = labField(page, 'picking');
    await picking.locator('.ui-color-field__trigger').press('Enter');
    const dialog = page.getByRole('dialog', { name: 'Marker' });
    const hex = dialog.getByRole('textbox', { name: 'Hex color' });
    await hex.fill('rgb(1, 2, 3)');
    await hex.press('Enter');
    await expect(labOutput(page, 'Changed')).toHaveText('#010203');
    await expect(hex).toHaveValue('#010203');
    await hex.fill('rebeccapurple');
    await hex.press('Enter');
    await expect(labOutput(page, 'Changed')).toHaveText('#663399');
    await hex.fill('rgb(1, 2');
    await hex.press('Enter');
    await expect(hex).toHaveValue('rgb(1, 2');
    await expect(hex).toHaveAttribute('aria-invalid', 'true');
    await expect(labOutput(page, 'Changed')).toHaveText('#663399');
    await expect(picking.locator('.ui-field__message')).toHaveText(
      'Enter a color, such as #3366ff.',
    );
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(picking.locator('.ui-field__message')).toHaveText('');
    await expect(labOutput(page, 'Committed')).toHaveText('#663399');
  });

  test('UIC-COLOR-FIELD-1.5 edits the hue on a wheel by keyboard and pointer, keeping the rest', async ({
    page,
    lab,
  }) => {
    await lab.open('color-field');
    const trigger = labField(page, 'hue-wheel').locator('.ui-color-field__trigger');
    await trigger.click();
    const dialog = page.getByRole('dialog', { name: 'Tint' });
    await expect(dialog).toHaveAttribute('data-hue-control', 'wheel');
    const wheel = dialog.locator('.ui-color-field__wheel');
    const box = await boxOf(wheel);
    expect(box.width).toBe(160);
    expect(box.height).toBe(160);
    await expect(dialog).not.toHaveAttribute('data-entering');
    await lab.expectAccessible('.ui-color-field__popover');
    await dialog.getByRole('slider', { name: 'Hue' }).focus();
    await page.keyboard.press('ArrowRight');
    await expect(labOutput(page, 'Tint')).toHaveText('hsba(201, 60%, 70%, 0.8)');
    // Drag the thumb to the ring's top: in React Aria's wheel, 0 degrees sits at 3 o'clock and the
    // hue grows clockwise, so the top of the ring is 270.
    const thumb = wheel.locator('.ui-color-field__thumb');
    const start = await boxOf(thumb);
    await drag(
      page,
      { x: start.x + start.width / 2, y: start.y + start.height / 2 },
      { x: box.x + box.width / 2, y: box.y + 10 },
      6,
    );
    // The pointer lands within a few degrees of the top; saturation, brightness and alpha stay.
    await expect(labOutput(page, 'Tint')).toHaveText(/^hsba\(2(6[5-9]|7[0-5]), 60%, 70%, 0\.8\)$/);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Use a hue slider' }).click();
    await trigger.click();
    await expect(page.getByRole('dialog', { name: 'Tint' })).toHaveAttribute(
      'data-hue-control',
      'slider',
    );
    await expect(page.locator('.ui-color-field__wheel')).toHaveCount(0);
    await page.keyboard.press('Escape');
  });

  test('UIC-COLOR-FIELD-2.2 clears an optional color and keeps a required one', async ({
    page,
    lab,
  }) => {
    await lab.open('color-field');
    const trigger = labField(page, 'picking').locator('.ui-color-field__trigger');
    await trigger.click();
    await page.getByRole('dialog').getByRole('button', { name: 'Clear' }).click();
    await expect(labOutput(page, 'Committed')).toHaveText('empty');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(trigger).toHaveAccessibleName('Marker No color');
    await expect(trigger).toBeFocused();
    await page.keyboard.press('ControlOrMeta+z');
    await expect(trigger).toHaveAccessibleName('Marker #2E8B57');
    await page.keyboard.press('Backspace');
    await expect(trigger).toHaveAccessibleName('Marker No color');

    const required = labField(page, 'required').locator('.ui-color-field__trigger');
    await required.focus();
    await page.keyboard.press('Delete');
    await expect(required).toHaveAccessibleName('Highlight #FFD700');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('dialog').getByRole('button', { name: 'Clear' })).toHaveCount(0);
    await page.keyboard.press('Escape');
  });

  test('UIC-COLOR-FIELD-2.3 restores, undoes and sets the default from the field menu', async ({
    page,
    lab,
  }) => {
    await lab.open('color-field');
    const dirty = labField(page, 'dirty');
    const trigger = dirty.locator('.ui-color-field__trigger');
    await dirty.locator('.ui-field__label', { hasText: 'Theme' }).click({ button: 'right' });
    await page.getByRole('menuitem', { name: 'Set to default' }).click();
    await expect(trigger).toHaveAccessibleName('Theme #000000');
    await expect(dirty).toHaveAttribute('data-dirty', 'true');
    await dirty.getByRole('button', { name: 'Restore Theme' }).click();
    await expect(trigger).toHaveAccessibleName('Theme #336699');
    await expect(trigger).toBeFocused();
    await page.keyboard.press('ControlOrMeta+z');
    await expect(trigger).toHaveAccessibleName('Theme #000000');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(labOutput(page, 'Saved')).toHaveText('#000000');
  });

  test('UIC-COLOR-FIELD-3.1 UIC-COLOR-FIELD-3.2 UIC-COLOR-FIELD-3.3 switches formats and edits channels', async ({
    page,
    lab,
  }) => {
    await lab.open('color-field');
    await expect(
      matrixCell(page, 'format=hex transparency=allowed color=translucent').locator(
        '.ui-color-field__value',
      ),
    ).toHaveText('#336699BF');
    const formats = labField(page, 'formats');
    const trigger = formats.locator('.ui-color-field__trigger');
    await expect(trigger).toHaveAccessibleName('Overlay rgba(51, 102, 153, 0.5)');
    await trigger.click();
    const dialog = page.getByRole('dialog', { name: 'Overlay' });
    await expect(dialog.getByRole('radio', { name: 'RGB' })).toBeChecked();
    const channels = dialog.locator('.ui-color-field__channel');
    await expect(channels).toHaveCount(4);
    const boxes = await channels.evaluateAll((nodes) =>
      nodes.map((node) => node.getBoundingClientRect().top),
    );
    expect(new Set(boxes).size).toBe(1);
    await expect(dialog.getByRole('slider', { name: 'Alpha' })).toBeVisible();
    await lab.expectAccessible('.ui-color-field__popover');
    const red = dialog.getByRole('textbox', { name: 'Red' });
    await red.fill('255');
    await red.press('Enter');
    await expect(trigger).toHaveAccessibleName('Overlay rgba(255, 102, 153, 0.5)');
    await dialog.getByRole('radio', { name: 'HSL' }).click();
    await expect(labOutput(page, 'Format')).toHaveText('hsl');
    await expect(trigger).toHaveAccessibleName('Overlay hsla(340, 100%, 70%, 0.5)');
    await expect(dialog.getByRole('textbox', { name: 'Lightness' })).toBeVisible();
    await dialog.getByRole('radio', { name: 'HEX', exact: true }).click();
    // Transparency is the field's, so the alpha slider stays through the switch.
    await expect(dialog.getByRole('slider', { name: 'Alpha' })).toBeVisible();
    await expect(dialog.getByRole('textbox', { name: 'Hex color' })).toHaveValue('#FF6699');
    await expect(dialog.getByRole('textbox', { name: 'Alpha' })).toHaveValue('50%');
    await page.keyboard.press('Escape');
    await expect(labOutput(page, 'Format committed')).toHaveText('#ff669980');
    await expect(trigger).toHaveAccessibleName('Overlay #FF669980');
  });

  test('UIC-COLOR-FIELD-3.1 adds the alpha slider only with transparency, over a checkerboard', async ({
    page,
    lab,
  }) => {
    await lab.open('color-field');
    const opaque = labField(page, 'opaque').locator('.ui-color-field__trigger');
    await opaque.click();
    let dialog = page.getByRole('dialog', { name: 'Stroke' });
    await expect(dialog.getByRole('slider', { name: 'Hue' })).toBeVisible();
    await expect(dialog.getByRole('slider', { name: 'Alpha' })).toHaveCount(0);
    await expect(dialog.getByRole('textbox', { name: 'Alpha' })).toHaveCount(0);
    await page.keyboard.press('Escape');
    const translucent = labField(page, 'transparency').locator('.ui-color-field__trigger');
    await expect(translucent).toHaveAccessibleName('Fill #336699FF');
    await translucent.click();
    dialog = page.getByRole('dialog', { name: 'Fill' });
    const alpha = dialog.getByRole('slider', { name: 'Alpha' });
    await expect(alpha).toBeVisible();
    const slider = dialog.locator('.ui-color-field__slider[data-channel="alpha"]');
    expect(await slider.evaluate((node) => getComputedStyle(node).backgroundImage)).toContain(
      'conic-gradient',
    );
    await alpha.focus();
    for (let index = 0; index < 5; index += 1) await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('Escape');
    await expect(labOutput(page, 'Transparency committed')).toHaveText('#336699f2');
    await expect(translucent).toHaveAccessibleName('Fill #336699F2');
    await lab.expectAccessible('[data-lab-section="Transparency"]');
  });

  test('UIC-COLOR-FIELD-3.1 UIC-COLOR-FIELD-3.2 offers opacity for a translucent color, with # only beside Alpha', async ({
    page,
    lab,
  }) => {
    await lab.open('color-field');
    // Opaque without transparency: no opacity, no # row, and the hex input sits at the top.
    await labField(page, 'opaque').locator('.ui-color-field__trigger').click();
    let dialog = page.getByRole('dialog', { name: 'Stroke' });
    await expect(dialog.getByRole('textbox', { name: 'Hex color' })).toHaveValue('#336699');
    await expect(hexLabelIn(dialog)).toHaveCount(0);
    const [hex, input] = await Promise.all([
      dialog.locator('.ui-color-field__hex').boundingBox(),
      dialog.locator('.ui-color-field__hex .ui-color-field__input').boundingBox(),
    ]);
    expect(Math.abs((hex?.y ?? 0) - (input?.y ?? 99))).toBeLessThanOrEqual(1);
    await page.keyboard.press('Escape');
    // Translucent without transparency: opacity offered, # above the hex input, level with A.
    const shade = labField(page, 'auto-alpha').locator('.ui-color-field__trigger');
    await shade.click();
    dialog = page.getByRole('dialog', { name: 'Shade' });
    await expect(dialog.getByRole('slider', { name: 'Alpha' })).toBeVisible();
    await expect(hexLabelIn(dialog)).toHaveText('#Hex color');
    const [hexInput, alphaInput] = await Promise.all([
      dialog.getByRole('textbox', { name: 'Hex color' }).boundingBox(),
      dialog.getByRole('textbox', { name: 'Alpha' }).boundingBox(),
    ]);
    expect(Math.abs((hexInput?.y ?? 0) - (alphaInput?.y ?? 99))).toBeLessThanOrEqual(1);
    // Up to opaque with the keyboard: the slider stays and keeps focus.
    const alpha = dialog.getByRole('slider', { name: 'Alpha' });
    await alpha.focus();
    await page.keyboard.press('End');
    await expect(alpha).toBeFocused();
    await expect(dialog.getByRole('textbox', { name: 'Alpha' })).toHaveValue('100%');
    await page.keyboard.press('Home');
    await expect(dialog.getByRole('textbox', { name: 'Alpha' })).toHaveValue('0%');
    await page.keyboard.press('End');
    await page.keyboard.press('Escape');
    await expect(labOutput(page, 'Transparency committed')).toHaveText('#336699');
    // Reopened on an opaque color, it is edited alone again.
    await shade.click();
    dialog = page.getByRole('dialog', { name: 'Shade' });
    await expect(dialog.getByRole('slider', { name: 'Hue' })).toBeVisible();
    await expect(dialog.getByRole('slider', { name: 'Alpha' })).toHaveCount(0);
    await expect(hexLabelIn(dialog)).toHaveCount(0);
    await page.keyboard.press('Escape');
  });

  test('UIC-COLOR-FIELD-3.2 labels each channel and steps the one under the wheel', async ({
    page,
    lab,
  }) => {
    await lab.open('color-field');
    const formats = labField(page, 'formats');
    const trigger = formats.locator('.ui-color-field__trigger');
    await trigger.click();
    const dialog = page.getByRole('dialog', { name: 'Overlay' });
    await expect(
      dialog.locator('.ui-color-field__channel-label > [aria-hidden="true"]'),
    ).toHaveText(['R', 'G', 'B', 'A']);
    const green = dialog.getByRole('textbox', { name: 'Green' });
    await expect(green).toHaveValue('102');
    // The label sits above its input and names it.
    const label = dialog.locator('.ui-color-field__channel-label').nth(1);
    const [labelBox, inputBox] = [await label.boundingBox(), await green.boundingBox()];
    expect(labelBox && inputBox && labelBox.y + labelBox.height <= inputBox.y + 1).toBe(true);
    const scroller = await page.evaluate(() => document.scrollingElement?.scrollTop ?? 0);
    await green.hover();
    await page.mouse.wheel(0, -100);
    await expect(green).toHaveValue('103');
    await page.mouse.wheel(0, -100);
    await page.mouse.wheel(0, 100);
    await page.mouse.wheel(0, 100);
    await page.mouse.wheel(0, 100);
    await expect(green).toHaveValue('101');
    await expect(dialog.getByRole('textbox', { name: 'Red' })).toHaveValue('51');
    await expect(dialog.getByRole('textbox', { name: 'Alpha' })).toHaveValue('50%');
    expect(await page.evaluate(() => document.scrollingElement?.scrollTop ?? 0)).toBe(scroller);
    const alpha = dialog.getByRole('textbox', { name: 'Alpha' });
    await alpha.hover();
    await page.mouse.wheel(0, -100);
    await expect(alpha).toHaveValue('51%');
    await expect(green).not.toBeFocused();
    await page.keyboard.press('Escape');
    await expect(labOutput(page, 'Format committed')).toHaveText('#33659982');
  });

  test('UIC-COLOR-FIELD-3.5 UIC-COLOR-FIELD-2.4 submits each edited alpha byte exactly', async ({
    page,
    lab,
  }) => {
    await lab.open('color-field');
    const demo = page.getByRole('region', { name: 'Alpha scales' });
    const trigger = labField(page, 'alpha-scale').locator('.ui-color-field__trigger');
    const typed = labField(page, 'typed-alpha-scale');
    const dialog = page.getByRole('dialog', { name: 'Sample ink' });
    const alpha = dialog.getByRole('textbox', { name: 'Alpha' });
    for (const [byte, color] of [
      ['1', '#33669901'],
      ['128', '#33669980'],
      ['255', '#336699ff'],
      ['0', '#33669900'],
    ] as const) {
      await trigger.click();
      await alpha.fill(byte);
      await alpha.press('Enter');
      await expect(dialog.getByRole('slider', { name: 'Alpha' })).toHaveAttribute(
        'aria-valuetext',
        byte,
      );
      await alpha.press('Escape');
      await expect(trigger).toContainText(color.toUpperCase());
      await expect(trigger.locator('.ui-color-field__alpha-value')).toHaveText(
        `Alpha: ${byte}/255`,
      );
      await expect(typed.getByRole('textbox', { name: 'Typed sample ink' })).toHaveValue(
        color.toUpperCase(),
      );
      await expect(typed.locator('.ui-color-field__alpha-value')).toHaveText(`Alpha: ${byte}/255`);
      await demo.getByRole('button', { name: 'Read ink form value' }).click();
      await expect(labOutput(page, 'Ink form value')).toHaveText(color);
    }
  });

  test('UIC-COLOR-FIELD-3.5 switches the scale of an open picker and edits alpha by pointer and keyboard', async ({
    page,
    lab,
  }) => {
    await lab.open('color-field');
    const demo = page.locator('[data-lab-section="Alpha scales"]');
    const scale = demo.getByLabel('Alpha scale', { exact: true });
    const trigger = labField(page, 'alpha-scale').locator('.ui-color-field__trigger');
    await trigger.click();
    const dialog = page.getByRole('dialog', { name: 'Sample ink' });
    const input = dialog.getByRole('textbox', { name: 'Alpha' });
    const slider = dialog.getByRole('slider', { name: 'Alpha' });
    await slider.press('Home');
    await slider.press('ArrowRight');
    await expect(input).toHaveValue('1');

    // Change the host prop without an outside pointer press dismissing the popover.
    await scale.selectOption('normalized');
    await expect(input).toHaveValue('0.00');
    await expect(slider).toHaveAttribute('aria-valuetext', '0.00');
    await expect(trigger).toContainText('#33669901');
    await expect(trigger.locator('.ui-color-field__alpha-value')).toHaveText('Alpha: 0.00');
    await scale.selectOption('byte');
    await expect(input).toHaveValue('1');
    const track = dialog.locator('[data-channel="alpha"] .ui-color-field__track');
    await track.click();
    await expect(input).toHaveValue(/^12[6-9]$/);
    const midpoint = Number(await input.inputValue());
    await slider.press('ArrowRight');
    await expect(input).toHaveValue(String(midpoint + 1));

    await scale.selectOption('normalized');
    await input.fill('0.25');
    await input.press('Enter');
    await expect(slider).toHaveAttribute('aria-valuetext', '0.25');
    await input.press('Escape');
    await expect(
      labField(page, 'typed-alpha-scale').getByRole('textbox', { name: 'Typed sample ink' }),
    ).toHaveValue('#33669940');
    await expect(
      labField(page, 'typed-alpha-scale').locator('.ui-color-field__alpha-value'),
    ).toHaveText('Alpha: 0.25');
    await demo.getByRole('button', { name: 'Read ink form value' }).click();
    await expect(labOutput(page, 'Ink form value')).toHaveText('#33669940');
  });

  test('UIC-COLOR-FIELD-3.4 stores the value in its value format', async ({ page, lab }) => {
    await lab.open('color-field');
    const trigger = labField(page, 'value-format').locator('.ui-color-field__trigger');
    await expect(trigger).toHaveAccessibleName('Ink hsl(210, 50%, 40%)');
    await trigger.click();
    const hue = page.getByRole('dialog').getByRole('textbox', { name: 'Hue' });
    await hue.fill('0');
    await hue.press('Enter');
    await page.keyboard.press('Escape');
    await expect(labOutput(page, 'Format committed')).toHaveText('rgb(153, 51, 51)');
  });

  test('UIC-COLOR-FIELD-1.3 UIC-COLOR-FIELD-4.1 UIC-COLOR-FIELD-4.2 picks a preset swatch and samples the screen', async ({
    page,
    lab,
  }) => {
    await page.addInitScript(() => {
      Object.assign(window, {
        // oxlint-disable-next-line unicorn/consistent-function-scoping -- Playwright serializes this callback into the page, so its helpers live inside it
        EyeDropper: function EyeDropper() {
          return { open: () => Promise.resolve({ sRGBHex: '#e69500' }) };
        },
      });
    });
    await lab.open('color-field');
    const trigger = labField(page, 'presets').locator('.ui-color-field__trigger');
    await trigger.click();
    const dialog = page.getByRole('dialog', { name: 'Label color' });
    await expect(dialog).toBeVisible();
    const swatches = dialog.getByRole('listbox', { name: 'Color swatches' });
    const clear = dialog.getByRole('button', { name: 'Clear', exact: true });
    const eyeDropper = dialog.getByRole('button', { name: 'Pick a color from the screen' });
    const clearBox = await clear.boundingBox();
    const eyeBox = await eyeDropper.boundingBox();
    const swatchBox = await swatches.boundingBox();
    const popover = await page.locator('.ui-color-field__popover').boundingBox();
    if (!clearBox || !eyeBox || !swatchBox || !popover)
      throw new Error('picker footer not rendered');
    expect(Math.abs(clearBox.y - eyeBox.y)).toBeLessThan(1);
    expect(clearBox.y).toBeGreaterThan(swatchBox.y + swatchBox.height);
    expect(clearBox.y + clearBox.height).toBeLessThan(popover.y + popover.height);
    expect(eyeBox.y + eyeBox.height).toBeLessThan(popover.y + popover.height);
    await clear.focus();
    await page.keyboard.press('Tab');
    await expect(eyeDropper).toBeFocused();
    await expect(swatches.getByRole('option').nth(3)).toHaveAttribute('aria-selected', 'true');
    await swatches.getByRole('option').nth(3).focus();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    await expect(trigger).toHaveAccessibleName('Label color #7B4FA0');
    await expect(dialog).toBeVisible();
    await eyeDropper.click();
    await expect(trigger).toHaveAccessibleName('Label color #E69500');
    await lab.expectAccessible('.ui-color-field__popover');
    await page.keyboard.press('Escape');
    await expect(labOutput(page, 'Preset committed')).toHaveText('#e69500');
  });

  test('UIC-COLOR-FIELD-4.2 samples, cancels and reports the eye dropper in its lab demo', async ({
    page,
    lab,
  }) => {
    // The first sample is cancelled, the second returns a color.
    await page.addInitScript(() => {
      let calls = 0;
      Object.assign(window, {
        EyeDropper: function EyeDropper() {
          return {
            open: () => {
              calls += 1;
              return calls === 1
                ? Promise.reject(new DOMException('The user canceled the selection.', 'AbortError'))
                : Promise.resolve({ sRGBHex: '#e69500' });
            },
          };
        },
      });
    });
    await lab.open('color-field');
    await expect(labOutput(page, 'Eye dropper')).toHaveText('available');
    const trigger = labField(page, 'eye-dropper').locator('.ui-color-field__trigger');
    await trigger.click();
    const dialog = page.getByRole('dialog', { name: 'Sampled color' });
    const eyeDropper = dialog.getByRole('button', { name: 'Pick a color from the screen' });
    await eyeDropper.click();
    // Cancelled: the color stays.
    await expect(labOutput(page, 'Sampled value')).toHaveText('#336699');
    await expect(trigger).toHaveAccessibleName('Sampled color #336699');
    await eyeDropper.click();
    await expect(labOutput(page, 'Sampled value')).toHaveText('#e69500');
    await page.keyboard.press('Escape');
    await expect(labOutput(page, 'Sampled committed')).toHaveText('#e69500');
    // Off: no button even where the browser has one.
    await labField(page, 'no-eye-dropper').locator('.ui-color-field__trigger').click();
    await expect(
      page
        .getByRole('dialog', { name: 'Unsampled color' })
        .getByRole('button', { name: 'Pick a color from the screen' }),
    ).toHaveCount(0);
  });

  test('UIC-COLOR-FIELD-4.2 explains a missing eye dropper and keeps picking', async ({
    page,
    lab,
  }) => {
    await page.addInitScript(() => {
      Reflect.deleteProperty(window, 'EyeDropper');
    });
    await lab.open('color-field');
    await expect(labOutput(page, 'Eye dropper')).toHaveText(/^unavailable: /);
    const trigger = labField(page, 'eye-dropper').locator('.ui-color-field__trigger');
    await trigger.click();
    const dialog = page.getByRole('dialog', { name: 'Sampled color' });
    await expect(dialog.getByRole('button', { name: 'Pick a color from the screen' })).toHaveCount(
      0,
    );
    const hex = dialog.getByRole('textbox', { name: 'Hex color' });
    await hex.fill('#2e8b57');
    await hex.press('Enter');
    await expect(labOutput(page, 'Sampled value')).toHaveText('#2e8b57');
  });

  test('UIC-COLOR-FIELD-4.1 picks either place of a color listed twice', async ({ page, lab }) => {
    await lab.open('color-field');
    const trigger = labField(page, 'presets').locator('.ui-color-field__trigger');
    await trigger.click();
    const swatches = page
      .getByRole('dialog', { name: 'Label color' })
      .getByRole('listbox', { name: 'Color swatches' });
    const options = swatches.getByRole('option');
    await expect(options).toHaveCount(7);
    await options.nth(6).click();
    await expect(trigger).toHaveAccessibleName('Label color #CC3300');
    await expect(options.nth(6)).toHaveAttribute('aria-selected', 'true');
    await options.nth(2).click();
    await options.nth(0).click();
    await expect(options.nth(0)).toHaveAttribute('aria-selected', 'true');
  });

  test('UIC-COLOR-FIELD-4.2 discards a screen sample once its picker closes', async ({
    page,
    lab,
  }) => {
    await page.addInitScript(() => {
      const samples: Array<(hex: string) => void> = [];
      Object.assign(window, {
        labSamples: samples,
        EyeDropper: function EyeDropper() {
          return {
            open: () =>
              new Promise((resolve) => {
                samples.push((hex) => resolve({ sRGBHex: hex }));
              }),
          };
        },
      });
    });
    await lab.open('color-field');
    const trigger = labField(page, 'presets').locator('.ui-color-field__trigger');
    await trigger.click();
    const dialog = page.getByRole('dialog', { name: 'Label color' });
    await dialog.getByRole('button', { name: 'Pick a color from the screen' }).click();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await page.evaluate(() => {
      window.labSamples?.[0]?.('#ff0000');
    });
    await trigger.click();
    await expect(dialog).toBeVisible();
    await expect(trigger).toHaveAccessibleName('Label color #336699');
    await page.keyboard.press('Escape');
    // Nothing changed, so closing the picker commits nothing.
    await expect(labOutput(page, 'Preset committed')).toHaveText('none');
  });

  test('UIC-COLOR-FIELD-4.3 types a color into the closed field', async ({ page, lab }) => {
    await lab.open('color-field');
    const typing = labField(page, 'typing');
    const input = typing.getByRole('textbox', { name: 'Text color' });
    await expect(input).toHaveValue('#2E8B57');
    const button = typing.getByRole('button', { name: 'Text color picker' });
    const frame = await typing.locator('.ui-color-field__group').boundingBox();
    expect(frame?.height).toBe(await controlHeight(page, 'md'));
    expect((await button.boundingBox())?.y).toBeGreaterThanOrEqual(frame?.y ?? 0);
    await input.fill('hsl(0, 100%, 50%)');
    await input.press('Enter');
    await expect(labOutput(page, 'Typed committed')).toHaveText('#ff0000');
    await expect(input).toHaveValue('#FF0000');
    await expect(input).toBeFocused();
    await input.fill('nonsense');
    await input.press('Tab');
    await expect(input).toHaveValue('#FF0000');
    await input.focus();
    await page.keyboard.press('ControlOrMeta+z');
    await expect(input).toHaveValue('#2E8B57');
    await button.click();
    await expect(page.getByRole('dialog', { name: 'Text color' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(button).toBeFocused();
    await lab.expectAccessible('[data-lab-section="Typing a color"]');
  });

  test('UIC-FIELD-1.11 UIC-COLOR-FIELD-4.3 keeps a typed color uncommitted until focus leaves the field', async ({
    page,
    lab,
  }) => {
    await lab.open('color-field');
    const typing = labField(page, 'typing');
    const input = typing.getByRole('textbox', { name: 'Text color' });
    await input.fill('#ff0000');
    // Leaving the input for the swatch button applies the text; the field stays dirty.
    await page.keyboard.press('Shift+Tab');
    await expect(typing.getByRole('button', { name: 'Text color picker' })).toBeFocused();
    await expect(input).toHaveValue('#FF0000');
    await expect(typing).toHaveAttribute('data-dirty', 'true');
    await page.keyboard.press('Tab');
    await expect(input).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(typing.getByRole('button', { name: 'Restore Text color' })).toBeFocused();
    await expect(labOutput(page, 'Typed committed')).toHaveText('none');
    await page.keyboard.press('Tab');
    await expect(labOutput(page, 'Typed committed')).toHaveText('#ff0000');
    await expect(typing).not.toHaveAttribute('data-dirty');
    await expect(typing).not.toHaveAttribute('data-focused');
  });

  test('UIC-COLOR-FIELD-2.4 submits each named color once in its stored format', async ({
    page,
    lab,
  }) => {
    await lab.open('color-field');
    await page.getByRole('button', { name: 'Submit' }).click();
    await expect(labOutput(page, 'Form')).toHaveText('brand=#336699 highlight=#e69500');
  });

  test('UIC-COLOR-FIELD-1.3 passes axe in the dark theme', async ({ page, lab }) => {
    await lab.open('color-field', { theme: 'dark' });
    await labField(page, 'picking').locator('.ui-color-field__trigger').click();
    await expect(page.locator('.ui-color-field__popover')).toHaveCSS(
      'background-color',
      'rgb(33, 40, 48)',
    );
    await lab.expectAccessible('.ui-color-field__popover');
    await page.keyboard.press('Escape');
    await lab.expectAccessible('[data-lab-field="picking"]');
  });

  test('UIC-COLOR-FIELD-4.3 makes a typed color the value before it commits', async ({
    page,
    lab,
  }) => {
    await lab.open('color-field');
    const input = labField(page, 'typing').getByRole('textbox', { name: 'Text color' });
    await input.fill('#aabbcc');
    await expect(labOutput(page, 'Typed value')).toHaveText('#aabbcc');
    await expect(labOutput(page, 'Typed committed')).toHaveText('none');
    await expect(input).toHaveValue('#aabbcc');
    await input.press('Escape');
    await expect(labOutput(page, 'Typed value')).toHaveText('#2e8b57');
    await expect(input).toHaveValue('#2E8B57');
  });
  test('UIC-COLOR-FIELD-1.2 UIC-COLOR-SWATCH-1.1 shows a checkerboard through translucent swatches', async ({
    page,
    lab,
  }) => {
    await lab.open('color-field');
    for (const size of ['xs', 'sm', 'md', 'lg']) {
      const swatch = (color: string) =>
        matrixCell(page, `color=${color} size=${size}`).locator('.ui-color-swatch');
      expect(await swatchInkCount(page, swatch('opaque')), size).toBe(1);
      expect(await swatchInkCount(page, swatch('half')), size).toBeGreaterThan(1);
      expect(await swatchInkCount(page, swatch('clear')), size).toBeGreaterThan(1);
      await expect(swatch('empty')).toHaveAttribute('data-empty', 'true');
      await expect(swatch('clear')).not.toHaveAttribute('data-empty');
    }
    const field = page.locator('[data-lab-field="translucent-presets"]');
    await field.getByRole('button', { name: /Overlay tint/ }).click();
    const presets = page
      .getByRole('listbox', { name: 'Color swatches' })
      .locator('.ui-color-swatch');
    await expect(presets).toHaveCount(4);
    expect(await swatchInkCount(page, presets.first())).toBe(1);
    expect(await swatchInkCount(page, presets.nth(1))).toBeGreaterThan(1);
    expect(await swatchInkCount(page, presets.nth(3))).toBeGreaterThan(1);
  });

  test('UIC-COLOR-FIELD-1.2 scales the swatch with the field size at one inset', async ({
    page,
    lab,
  }) => {
    await lab.open('color-field');
    const measure = await page
      .locator('[data-lab-section="Sizes"] .ui-color-field')
      .evaluateAll((fields) =>
        fields.map((field) => {
          const frame = field.querySelector(
            ':is(.ui-color-field__group, .ui-color-field__trigger)',
          );
          const swatch = field.querySelector('.ui-color-field__swatch');
          const outer = frame?.getBoundingClientRect();
          const inner = swatch?.getBoundingClientRect();
          return {
            size: inner?.height ?? 0,
            inset: (inner?.top ?? 0) - (outer?.top ?? 0),
          };
        }),
      );
    expect(measure).toHaveLength(8);
    for (const entry of [measure.slice(0, 4), measure.slice(4)]) {
      const sizes = entry.map(({ size }) => size);
      expect(sizes).toEqual([...sizes].sort((a, b) => a - b));
      expect(new Set(sizes).size).toBe(4);
      for (const { inset } of entry) expect(inset).toBeCloseTo(entry[0]?.inset ?? 0, 0);
    }
  });
});

test('UIC-COLOR-FIELD-3.5 keeps the alpha text of a typed field clear of its frame', async ({
  page,
  lab,
}) => {
  await lab.open('color-field');
  const text = page.locator('.ui-color-field__group > .ui-color-field__alpha-value').first();
  await expect(text).toHaveCSS('padding-inline-end', '8px');
});

test('UIC-COLOR-FIELD-1.3 scrolls the picker to its last control on a low screen', async ({
  page,
  lab,
}) => {
  await page.setViewportSize({ width: 640, height: 260 });
  await lab.open('color-field');
  await page.locator('.ui-color-field__trigger').first().click();
  const popover = page.locator('.ui-color-field__popover');
  await expect(popover).toBeVisible();
  const readFrame = () =>
    popover.evaluate((element) => {
      element.scrollTop = element.scrollHeight;
      const last = [...element.querySelectorAll('.ui-color-field__input')].at(-1);
      const past =
        (last?.getBoundingClientRect().bottom ?? Infinity) - element.getBoundingClientRect().bottom;
      return {
        overflows: element.scrollHeight > element.clientHeight,
        fitsAcross: element.scrollWidth <= element.clientWidth,
        reachesEnd: past <= 0,
      };
    });
  await expect.poll(readFrame).toEqual({ overflows: true, fitsAcross: true, reachesEnd: true });
});

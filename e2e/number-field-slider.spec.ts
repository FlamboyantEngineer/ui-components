import type { Locator, Page } from '@playwright/test';
import { expect, labField, labOutput, matrixCell, test } from './fixtures.js';
import { boxOf } from './rects.js';

test('UIC-NUMBER-FIELD-5.2 preserves fractional origins and stays inside off-grid maxima', async ({
  page,
  lab,
}) => {
  await lab.open('number-field', { section: 'Normalized slider value' });
  const scalar = labField(page, 'fractional-origin').getByRole('slider', {
    name: 'Fractional amount',
  });
  const range = labField(page, 'fractional-range');
  const start = range.getByRole('slider', { name: 'Minimum Fractional range' });
  const end = range.getByRole('slider', { name: 'Maximum Fractional range' });
  const short = labField(page, 'off-grid-maximum').getByRole('slider', { name: 'Short interval' });
  await expect(scalar).toHaveValue('0.05');
  await expect(labOutput(page, 'Fractional amount')).toHaveText('0.05');
  await expect(labOutput(page, 'Fractional change')).toHaveText('none');
  await expect(start).toHaveValue('0.05');
  await expect(end).toHaveValue('0.95');
  await expect(labOutput(page, 'Fractional range')).toHaveText('0.05 to 0.95');
  await expect(short).toHaveValue('0');

  await scalar.focus();
  await scalar.press('End');
  await expect(scalar).toHaveValue('0.95');
  await expect(labOutput(page, 'Fractional amount')).toHaveText('0.95');
  await expect(labOutput(page, 'Fractional change')).toHaveText('0.95');
  await scalar.press('Home');
  await expect(scalar).toHaveValue('0.05');
  await start.focus();
  await start.press('End');
  await expect(start).toHaveValue('0.95');
  await end.focus();
  await end.press('Home');
  await expect(end).toHaveValue('0.95');
  await start.focus();
  await start.press('Home');
  await end.focus();
  await end.press('Home');
  await expect(labOutput(page, 'Fractional range')).toHaveText('0.05 to 0.05');
  await end.press('End');
  await expect(labOutput(page, 'Fractional range')).toHaveText('0.05 to 0.95');
  await short.focus();
  await short.press('End');
  await expect(short).toHaveValue('0');
  await short.press('Home');
  await expect(short).toHaveValue('0');
});

/** Presses a thumb at its centre and drags it to a fraction of its track's length. */
async function dragThumb(page: Page, thumb: Locator, track: Locator, fraction: number) {
  await track.scrollIntoViewIfNeeded();
  const from = await boxOf(thumb);
  const rail = await boxOf(track);
  const y = from.y + from.height / 2;
  await page.mouse.move(from.x + from.width / 2, y);
  await page.mouse.down();
  await page.mouse.move(rail.x + rail.width * fraction, y, { steps: 8 });
}

async function numberIn(locator: Locator): Promise<number> {
  return Number(await locator.textContent());
}

test.describe('Number Field lab, slider display', () => {
  test('UIC-NUMBER-FIELD-5.1 UIC-NUMBER-FIELD-6.1 UIC-NUMBER-FIELD-6.2 steps with the keyboard and shows keyboard focus', async ({
    page,
    lab,
  }) => {
    await lab.open('number-field', { section: 'Slider commit' });
    const brightness = labField(page, 'brightness');
    const input = brightness.getByRole('slider', { name: 'Brightness' });
    const thumb = brightness.locator('.ui-number-field__thumb');
    await input.focus();
    await page.keyboard.press('ArrowRight');
    await expect(thumb).toHaveAttribute('data-focus-visible', 'true');
    await expect(labOutput(page, 'Brightness')).toHaveText('31');
    await expect(labOutput(page, 'Brightness committed')).toHaveText('31');
    await page.keyboard.press('PageUp');
    await expect(input).toHaveAttribute('aria-valuetext', '41');
    await page.keyboard.press('PageDown');
    await page.keyboard.press('ArrowDown');
    await expect(labOutput(page, 'Brightness')).toHaveText('30');
    await page.keyboard.press('Shift+ArrowLeft');
    await expect(labOutput(page, 'Brightness')).toHaveText('20');
    await page.keyboard.press('End');
    await expect(labOutput(page, 'Brightness')).toHaveText('100');
    await page.keyboard.press('Home');
    await expect(labOutput(page, 'Brightness')).toHaveText('0');
    await expect(labOutput(page, 'Brightness committed')).toHaveText('0');
    await lab.expectAccessible();
  });

  test('UIC-NUMBER-FIELD-5.1 UIC-NUMBER-FIELD-5.3 drags a thumb and presses the track with the mouse', async ({
    page,
    lab,
  }) => {
    await lab.open('number-field', { section: 'Slider commit' });
    const brightness = labField(page, 'brightness');
    const thumb = brightness.locator('.ui-number-field__thumb');
    const track = brightness.locator('.ui-number-field__track');
    await dragThumb(page, thumb, track, 0.75);
    await expect(thumb).toHaveAttribute('data-dragging', 'true');
    await expect(labOutput(page, 'Brightness committed')).toHaveText('30');
    await expect
      .poll(async () => Math.abs((await numberIn(labOutput(page, 'Brightness'))) - 75))
      .toBeLessThanOrEqual(1);
    await page.mouse.up();
    await expect(thumb).not.toHaveAttribute('data-dragging');
    await expect(labOutput(page, 'Brightness committed')).toHaveText(
      (await labOutput(page, 'Brightness').textContent()) ?? '',
    );
    const rail = await boxOf(track);
    await page.mouse.click(rail.x + rail.width * 0.2, rail.y + rail.height / 2);
    await expect
      .poll(async () => Math.abs((await numberIn(labOutput(page, 'Brightness committed'))) - 20))
      .toBeLessThanOrEqual(1);
    const fill = await boxOf(brightness.locator('.ui-number-field__fill'));
    expect(Math.abs(fill.x - rail.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(fill.width - rail.width * 0.2)).toBeLessThanOrEqual(rail.width * 0.02);
  });

  test('UIC-NUMBER-FIELD-8.1 UIC-NUMBER-FIELD-8.2 UIC-NUMBER-FIELD-8.3 UIC-NUMBER-FIELD-8.4 keeps the range thumbs apart', async ({
    page,
    lab,
  }) => {
    await lab.open('number-field', { section: 'Range slider' });
    const range = labField(page, 'range');
    const start = range.getByRole('slider', { name: 'Minimum Price' });
    const end = range.getByRole('slider', { name: 'Maximum Price' });
    await expect(range.locator('.ui-number-field__output')).toHaveText(/^€100\s*–\s*€300$/);
    await start.focus();
    await page.keyboard.press('End');
    await expect(labOutput(page, 'Price')).toHaveText('250 to 300');
    await expect(start).toHaveAttribute('aria-valuetext', '€250');
    const [startThumb, endThumb] = [
      range.locator('.ui-number-field__thumb').first(),
      range.locator('.ui-number-field__thumb').last(),
    ];
    const track = range.locator('.ui-number-field__track');
    await dragThumb(page, endThumb, track, 0.1);
    await page.mouse.up();
    await expect(labOutput(page, 'Price')).toHaveText('250 to 300');
    await dragThumb(page, startThumb, track, 0.9);
    await page.mouse.up();
    await expect(labOutput(page, 'Price')).toHaveText('250 to 300');
    await end.focus();
    await page.keyboard.press('End');
    await expect(labOutput(page, 'Price')).toHaveText('250 to 500');
    const fill = await boxOf(range.locator('.ui-number-field__fill'));
    const startBox = await boxOf(startThumb);
    expect(Math.abs(fill.x - (startBox.x + startBox.width / 2))).toBeLessThanOrEqual(1);
  });

  test('UIC-NUMBER-FIELD-5.4 UIC-NUMBER-FIELD-5.5 UIC-NUMBER-FIELD-5.6 lays out marks, outputs, thumb labels and vertical tracks', async ({
    page,
    lab,
  }) => {
    await lab.open('number-field', { section: ['Slider marks and formats', 'Vertical slider'] });
    const marks = labField(page, 'marks');
    const track = await boxOf(marks.locator('.ui-number-field__track'));
    const label = await boxOf(marks.locator('.ui-number-field__mark-label', { hasText: '20°' }));
    expect(Math.abs(label.x + label.width / 2 - (track.x + track.width / 3))).toBeLessThanOrEqual(
      1,
    );
    expect(label.y).toBeGreaterThan(track.y + track.height);
    await expect(marks.locator('.ui-number-field__mark').nth(1)).toHaveAttribute(
      'data-in-range',
      'true',
    );
    await expect(marks.locator('.ui-number-field__mark').nth(2)).not.toHaveAttribute(
      'data-in-range',
    );
    const value = await boxOf(marks.locator('.ui-number-field__output'));
    expect(value.x).toBeGreaterThan(track.x + track.width);
    await expect(marks.locator('.ui-number-field__output')).toHaveText('21°C');

    const vertical = labField(page, 'vertical');
    const rail = await boxOf(vertical.locator('.ui-number-field__track'));
    expect(rail.height).toBeGreaterThan(rail.width * 10);
    const high = await boxOf(vertical.locator('.ui-number-field__mark-label', { hasText: 'High' }));
    const low = await boxOf(vertical.locator('.ui-number-field__mark-label', { hasText: 'Low' }));
    expect(high.y).toBeLessThan(low.y);
    const thumbLabel = vertical.locator('.ui-number-field__thumb-label');
    await expect(thumbLabel).toHaveCSS('opacity', '0');
    await vertical.getByRole('slider', { name: 'Level' }).focus();
    await page.keyboard.press('ArrowUp');
    await expect(thumbLabel).toHaveText('61');
    await expect(thumbLabel).toHaveCSS('opacity', '1');
    await expect(vertical.locator('.ui-number-field__slider')).toHaveAttribute(
      'data-orientation',
      'vertical',
    );
    await lab.expectAccessible();
  });

  test('UIC-NUMBER-FIELD-7.1 UIC-NUMBER-FIELD-7.2 restores, undoes, sets the default and blocks an invalid submit', async ({
    page,
    lab,
  }) => {
    await lab.open('number-field', {
      section: 'Slider form value, dirty state and the field menu',
    });
    const saved = labField(page, 'saved');
    const volume = saved.getByRole('slider', { name: 'Volume' });
    await volume.focus();
    await page.keyboard.press('ArrowRight');
    await expect(saved).toHaveAttribute('data-dirty', 'true');
    await saved.getByRole('button', { name: 'Restore Volume' }).click();
    await expect(volume).toHaveAttribute('aria-valuetext', '40');
    await expect(volume).toBeFocused();
    await page.keyboard.press('ControlOrMeta+z');
    await expect(volume).toHaveAttribute('aria-valuetext', '41');
    await saved.locator('.ui-field__label', { hasText: 'Volume' }).click({ button: 'right' });
    await page.getByRole('menuitem', { name: 'Set to default' }).click();
    await expect(volume).toHaveAttribute('aria-valuetext', '50');

    await page.getByRole('button', { name: 'Submit', exact: true }).click();
    const quiet = labField(page, 'quiet');
    const start = quiet.getByRole('slider', { name: 'Minimum Quiet hours' });
    await expect(start).toBeFocused();
    await expect(start).toHaveAttribute('aria-invalid', 'true');
    await expect(quiet.locator('.ui-field__message')).toHaveText(
      'Keep quiet hours to 12 or fewer.',
    );
    await expect(labOutput(page, 'Submitted')).toHaveText('none');
    await page.keyboard.press('PageUp');
    await page.keyboard.press('PageUp');
    await expect(start).not.toHaveAttribute('aria-invalid');
    await page.getByRole('button', { name: 'Submit', exact: true }).click();
    await expect(labOutput(page, 'Submitted')).toHaveText('volume=50 quiet-from=10 quiet-to=22');
  });
});

test('UIC-NUMBER-FIELD-5.2 keeps the held value on the grid as the bounds change', async ({
  page,
  lab,
}) => {
  await lab.open('number-field', { section: ['Normalized slider value', 'Slider host helpers'] });
  const share = labField(page, 'normalized');
  const start = share.getByRole('slider', { name: 'Minimum Share' });
  await start.focus();
  await page.keyboard.press('End');
  await expect(labOutput(page, 'Share')).toHaveText('0.2 to 0.3');
  await page.getByRole('button', { name: 'Narrow to 0.25' }).click();
  await expect(labOutput(page, 'Share')).toHaveText('0.2 to 0.2');
  const call = (text: string) => page.locator(`[data-lab-call=${JSON.stringify(text)}]`);
  await expect(call('snapToStep(0.1 + 0.2, { minValue: 0, maxValue: 1, step: 0.1 })')).toHaveText(
    '0.3',
  );
});

test('UIC-NUMBER-FIELD-8.5 UIC-NUMBER-FIELD-5.4 types a range and a slider value into inputs', async ({
  page,
  lab,
}) => {
  await lab.open('number-field', { section: 'Range field and value inputs' });
  const age = labField(page, 'range-field');
  await expect(age.getByRole('slider')).toHaveCount(0);
  const start = age.getByRole('textbox', { name: 'Minimum Age' });
  const end = age.getByRole('textbox', { name: 'Maximum Age' });
  await start.fill('90');
  await start.press('Enter');
  await expect(labOutput(page, 'Age')).toHaveText('79 to 80');
  await end.focus();
  await page.keyboard.press('ArrowUp');
  await expect(labOutput(page, 'Age')).toHaveText('79 to 81');
  const startBox = await boxOf(start);
  const endBox = await boxOf(end);
  expect(startBox.x + startBox.width).toBeLessThan(endBox.x);
  expect(Math.abs(startBox.y - endBox.y)).toBeLessThan(1);

  const opacity = labField(page, 'slider-input');
  const typed = opacity.getByRole('textbox', { name: 'Opacity' });
  await typed.fill('25');
  await typed.press('Enter');
  await expect(opacity.getByRole('slider', { name: 'Opacity' })).toHaveValue('25');
  const inputBox = await boxOf(typed);
  const track = await boxOf(opacity.locator('.ui-number-field__track'));
  expect(inputBox.x + inputBox.width).toBeLessThan(track.x);
  expect(track.width).toBeGreaterThan(80);
});

test('UIC-NUMBER-FIELD-5.6 runs right to left under a right-to-left locale', async ({
  page,
  lab,
}) => {
  await lab.open('number-field', { section: 'Slider right to left' });
  for (const name of ['rtl', 'rtl-range']) {
    const demo = labField(page, name);
    const track = await boxOf(demo.locator('.ui-number-field__track'));
    const first = demo.getByRole('slider').first();
    const thumbCentre = async () => {
      const box = await boxOf(demo.locator('.ui-number-field__thumb').first());
      return box.x + box.width / 2;
    };
    // At the minimum, the midpoint and the maximum, the thumb sits where the value says, from the right.
    for (const [key, fraction] of [
      ['Home', 0],
      ['End', name === 'rtl' ? 1 : 0.6],
    ] as const) {
      await first.focus();
      await page.keyboard.press(key);
      expect(Math.abs(track.x + track.width * (1 - fraction) - (await thumbCentre()))).toBeLessThan(
        2,
      );
    }
    await first.focus();
    await page.keyboard.press('Home');
    await page.keyboard.press('ArrowLeft');
    await expect(first).toHaveValue('1');
    await page.keyboard.press('ArrowRight');
    await expect(first).toHaveValue('0');
  }
  const volume = labField(page, 'rtl');
  const track = volume.locator('.ui-number-field__track');
  const thumb = volume.locator('.ui-number-field__thumb');
  await dragThumb(page, thumb, track, 0.5);
  await page.mouse.up();
  await expect(volume.getByRole('slider')).toHaveValue('50');
  const rail = await boxOf(track);
  const fill = await boxOf(volume.locator('.ui-number-field__fill'));
  expect(Math.abs(fill.x + fill.width - (rail.x + rail.width))).toBeLessThan(2);
  expect(Math.abs(fill.width - rail.width / 2)).toBeLessThan(3);
  await dragThumb(page, thumb, track, 0.25);
  await page.mouse.up();
  await expect(volume.getByRole('slider')).toHaveValue('75');
});

test.describe('Number Field lab, logarithmic slider', () => {
  test('UIC-NUMBER-FIELD-5.8 places values by ratio and drags, presses and steps in values', async ({
    page,
    lab,
  }) => {
    await lab.open('number-field', { section: 'Logarithmic slider' });
    const demo = labField(page, 'log');
    const input = demo.getByRole('slider', { name: 'Sample size' });
    const track = demo.locator('.ui-number-field__track');
    const thumb = demo.locator('.ui-number-field__thumb');
    await track.scrollIntoViewIfNeeded();
    const rail = await boxOf(track);
    const centre = async () => {
      const box = await boxOf(thumb);
      return box.x + box.width / 2;
    };
    // 10 sits a third of the way along a 1 to 1000 track, as its mark does.
    expect(Math.abs((await centre()) - (rail.x + rail.width / 3))).toBeLessThan(2);
    const mark = await boxOf(demo.locator('.ui-number-field__mark').nth(1));
    expect(Math.abs(mark.x + mark.width / 2 - (rail.x + rail.width / 3))).toBeLessThan(2);
    await dragThumb(page, thumb, track, 2 / 3);
    await page.mouse.up();
    await expect(labOutput(page, 'Sample size')).toHaveText('100');
    await expect(input).toHaveAttribute('aria-valuetext', '100');
    await page.mouse.click(rail.x + rail.width * 0.5, rail.y + rail.height / 2);
    // Halfway along three decades is the square root of 1000.
    await expect(labOutput(page, 'Sample size')).toHaveText('32');
    await input.focus();
    await page.keyboard.press('ArrowRight');
    await expect(labOutput(page, 'Sample size')).toHaveText('33');
    await page.keyboard.press('PageUp');
    await expect(labOutput(page, 'Sample size')).toHaveText('66');
    await page.keyboard.press('End');
    await expect(input).toHaveValue('1000');
    await expect(labOutput(page, 'Sample size')).toHaveText('1000');
    await lab.expectAccessible();
  });

  test('UIC-NUMBER-FIELD-5.8 keeps a logarithmic range apart in values and edits it from inputs', async ({
    page,
    lab,
  }) => {
    await lab.open('number-field', { section: 'Logarithmic slider' });
    const demo = labField(page, 'log-range');
    const [low, high] = [demo.getByRole('slider').first(), demo.getByRole('slider').last()];
    await low.focus();
    await page.keyboard.press('End');
    await expect(labOutput(page, 'Band')).toHaveText('190 to 200');
    const start = demo.getByRole('textbox').first();
    await start.fill('5');
    await start.press('Enter');
    await expect(labOutput(page, 'Band')).toHaveText('5 to 200');
    await expect(low).toHaveValue('5');
    await expect(high).toHaveValue('200');
  });

  test('UIC-NUMBER-FIELD-5.8 lays a logarithmic track vertically and right to left', async ({
    page,
    lab,
  }) => {
    await lab.open('number-field', { section: 'Logarithmic slider' });
    const vertical = labField(page, 'log-vertical');
    await vertical.scrollIntoViewIfNeeded();
    const column = await boxOf(vertical.locator('.ui-number-field__track'));
    const level = await boxOf(vertical.locator('.ui-number-field__thumb'));
    // 100 sits two thirds of the way up.
    expect(Math.abs(level.y + level.height / 2 - (column.y + column.height / 3))).toBeLessThan(2);
    const rtl = labField(page, 'log-rtl');
    const rail = await boxOf(rtl.locator('.ui-number-field__track'));
    const depth = await boxOf(rtl.locator('.ui-number-field__thumb'));
    // 10 sits a third of the way from the right.
    expect(Math.abs(depth.x + depth.width / 2 - (rail.x + (rail.width * 2) / 3))).toBeLessThan(2);
    const input = rtl.getByRole('slider', { name: 'Depth' });
    await input.focus();
    await page.keyboard.press('ArrowLeft');
    await expect(input).toHaveValue('11');
  });
});

test('UIC-NUMBER-FIELD-5.3 draws the restore button beside the slider output, not over it', async ({
  page,
  lab,
}) => {
  await lab.open('number-field', { section: 'Slider form value, dirty state and the field menu' });
  const saved = labField(page, 'saved');
  const thumb = saved.getByRole('slider', { name: 'Volume' });
  const track = saved.locator('.ui-number-field__track');
  const clean = await track.boundingBox();
  await thumb.focus();
  await thumb.press('End');
  const restore = saved.getByRole('button', { name: 'Restore Volume' });
  await expect(restore).toBeVisible();
  const button = await restore.boundingBox();
  const value = await saved.locator('.ui-number-field__output').boundingBox();
  const dirty = await track.boundingBox();
  expect(button && value).toBeTruthy();
  if (!button || !value) return;
  const apart = button.x >= value.x + value.width || button.x + button.width <= value.x;
  expect(apart).toBe(true);
  expect(dirty?.width).toBe(clean?.width);
});

test('UIC-NUMBER-FIELD-5.3 UIC-LABS-3.8 marks the thumbs of a refused and a warned about slider', async ({
  page,
  lab,
}) => {
  await lab.open('number-field', { section: ['Range slider states', 'Slider sizes and states'] });
  for (const [state, message] of [
    ['invalid', 'This value is not allowed.'],
    ['warning', 'Check this value.'],
  ] as const) {
    const fields = matrixCell(page, { state })
      .or(matrixCell(page, { state, size: 'md' }))
      .locator('.ui-number-field:has(.ui-number-field__thumb)');
    await expect(fields).toHaveCount(2);
    for (const field of await fields.all()) {
      const text = field.locator('.ui-field__message');
      await expect(text).toContainText(message);
      const color = await field.evaluate(
        (node, name) => {
          const probe = document.createElement('i');
          probe.style.color = `var(--ref-${name})`;
          node.append(probe);
          const { color: resolved } = getComputedStyle(probe);
          probe.remove();
          return resolved;
        },
        state === 'invalid' ? 'danger' : 'warning',
      );
      await expect(field.locator('.ui-number-field__thumb').first()).toHaveCSS(
        'border-top-color',
        color,
      );
    }
  }
});

import type { Locator, Page } from '@playwright/test';
import { pasteText } from './clipboard.js';
import { expect, labField, labOutput, matrixCell, test } from './fixtures.js';

function cell(page: Page, state: string, layout = 'label-control'): Locator {
  return matrixCell(page, `state=${state} layout=${layout}`);
}

function cells(scope: Locator): Locator {
  return scope.locator('.ui-pin-input__cell');
}

async function readValues(scope: Locator): Promise<string[]> {
  return cells(scope).evaluateAll((nodes: HTMLInputElement[]) => nodes.map((node) => node.value));
}

test.describe('Pin Input lab', () => {
  test('UIC-PIN-INPUT-1.1 UIC-PIN-INPUT-1.2 lays the named cells out in a row for each state', async ({
    page,
    lab,
  }) => {
    await lab.open('pin-input');
    const resting = cell(page, 'resting');
    const group = resting.getByRole('group', { name: 'PIN' });
    await expect(group.getByRole('textbox')).toHaveCount(4);
    const boxes = await Promise.all(
      [0, 1, 2, 3].map((index) => cells(resting).nth(index).boundingBox()),
    );
    for (const [index, box] of boxes.entries()) {
      expect(box?.width).toBe(32);
      expect(box?.height).toBe(36);
      expect(box?.y).toBe(boxes[0]?.y);
      if (index > 0) expect(box?.x ?? 0).toBeGreaterThan(boxes[index - 1]?.x ?? 0);
    }
    await expect(group.getByRole('textbox', { name: 'Character 3 of 4' })).toHaveValue('6');
    await expect(resting.locator('.ui-pin-input')).toHaveAttribute('data-complete', 'true');

    const required = cells(cell(page, 'required')).first();
    await expect(required).toHaveAttribute('aria-invalid', 'true');
    await expect(required).toHaveAccessibleDescription('A value is required.');
    await expect(cells(cell(page, 'read-only')).first()).toHaveAttribute('readonly', '');
    await expect(cells(cell(page, 'disabled')).first()).toBeDisabled();
    await expect(
      cell(page, 'resting', 'control-only').getByRole('group', { name: 'PIN' }),
    ).toBeVisible();
    await cell(page, 'resting').getByText('PIN', { exact: true }).click();
    await expect(cells(resting).first()).toBeFocused();
    await lab.expectAccessible('[data-lab-section="Layouts and states"]');
  });

  test('UIC-PIN-INPUT-2.1 UIC-PIN-INPUT-2.5 UIC-FIELD-8.3 types a code and completes once per code', async ({
    page,
    lab,
  }) => {
    await lab.open('pin-input');
    const otp = labField(page, 'otp');
    await expect(cells(otp).first()).toHaveAttribute('autocomplete', 'one-time-code');
    await expect(cells(otp).nth(1)).toHaveAttribute('autocomplete', 'off');
    await expect(cells(otp).nth(5)).toHaveAttribute('enterkeyhint', 'done');
    await cells(otp).first().click();
    await page.keyboard.type('13579');
    await expect(cells(otp).nth(5)).toBeFocused();
    await expect(labOutput(page, 'Completed')).toHaveText('none');
    await page.keyboard.type('1');
    await expect(labOutput(page, 'Completed')).toHaveText('135791');
    await expect(otp.locator('.ui-field__message')).toHaveText('That code is not right.');
    await expect(otp).toHaveAttribute('data-complete', 'true');
    await page.keyboard.type('1');
    await expect(labOutput(page, 'Completed')).toHaveText('135791');
    await page.keyboard.press('Backspace');
    await expect(cells(otp).nth(4)).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.type('0');
    await expect(labOutput(page, 'Completed')).toHaveText('135791, 135790');
    await expect(labOutput(page, 'Verified')).toHaveText('yes');
    await expect(otp.locator('.ui-field__message')).toHaveText('');
  });

  test('UIC-PIN-INPUT-2.5 UIC-PIN-INPUT-2.9 completes a finished code, on Enter, and clears the whole code', async ({
    page,
    lab,
  }) => {
    await lab.open('pin-input');
    const otp = labField(page, 'otp');
    await cells(otp).first().click();
    await page.keyboard.type('135790');
    await expect(labOutput(page, 'Completed')).toHaveText('135790');
    // Retyping a cell of a full code commits it without completing it.
    await cells(otp).nth(2).click();
    await page.keyboard.type('6');
    await expect(cells(otp).nth(2)).toHaveValue('6');
    await expect(labOutput(page, 'Completed')).toHaveText('135790');
    await page.keyboard.press('Enter');
    await expect(labOutput(page, 'Completed')).toHaveText('135790, 136790');
    await page.keyboard.press('ControlOrMeta+a');
    for (const one of await cells(otp).all())
      await expect(one).toHaveAttribute('data-selected', 'true');
    await page.keyboard.press('Backspace');
    for (const one of await cells(otp).all()) await expect(one).toHaveValue('');
    await expect(cells(otp).first()).toBeFocused();
    await expect(cells(otp).first()).not.toHaveAttribute('data-selected');
  });

  test('UIC-FIELD-1.9 UIC-FIELD-1.11 UIC-PIN-INPUT-2.5 keeps an edited code until focus leaves the field', async ({
    page,
    lab,
  }) => {
    await lab.open('pin-input');
    const otp = labField(page, 'otp');
    await cells(otp).first().click();
    await page.keyboard.type('1');
    await cells(otp).first().click();
    await expect(cells(otp).first()).toBeFocused();
    await expect(otp).not.toHaveAttribute('data-touched');
    await page.keyboard.press('End');
    await page.keyboard.press('Tab');
    await expect(otp.getByRole('button', { name: 'Restore Verification code' })).toBeFocused();
    await expect(otp).toHaveAttribute('data-dirty', 'true');
    await expect(otp).not.toHaveAttribute('data-touched');
    await page.keyboard.press('Tab');
    await expect(otp.locator(':focus')).toHaveCount(0);
    expect(await page.evaluate(() => document.activeElement?.localName)).not.toBe('body');
    await expect(otp).not.toHaveAttribute('data-dirty');
    await expect(otp).toHaveAttribute('data-touched', 'true');
  });

  test('UIC-PIN-INPUT-2.5 completes a single digit on paste or Enter after typing only commits it', async ({
    page,
    lab,
  }) => {
    await lab.open('pin-input');
    const input = page.getByRole('group', { name: 'Single-digit code' }).getByRole('textbox');
    const completed = labOutput(page, 'Single digit completed');
    await input.click();
    await page.keyboard.type('3');
    await expect(input).toHaveValue('3');
    await expect(completed).toHaveText('none');
    await pasteText(input, '4');
    await expect(completed).toHaveText('4');
    await page.keyboard.type('5');
    await expect(input).toHaveValue('5');
    await expect(completed).toHaveText('4');
    await page.keyboard.press('Enter');
    await expect(completed).toHaveText('5');
  });

  test('UIC-PIN-INPUT-1.5 UIC-PIN-INPUT-2.5 UIC-PIN-INPUT-2.6 reads autofill whole, completes from the rendered code and checks a supplied one', async ({
    page,
    lab,
  }) => {
    await lab.open('pin-input');
    const otp = labField(page, 'otp');
    await cells(otp).first().click();
    await page.keyboard.type('111111');
    // Autofill replaces a filled cell's text in one input event.
    await cells(otp)
      .first()
      .evaluate((node: HTMLInputElement) => {
        const input = node;
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
        setter?.call(input, '135790');
        input.dispatchEvent(
          new InputEvent('input', { bubbles: true, inputType: 'insertReplacementText' }),
        );
      });
    expect(await readValues(otp)).toEqual(['1', '3', '5', '7', '9', '0']);
    await expect(labOutput(page, 'Completed')).toHaveText('111111, 135790');

    const capped = labField(page, 'capped');
    await cells(capped).first().click();
    await pasteText(cells(capped).first(), '1234');
    expect(await readValues(capped)).toEqual(['1', '2', '3', '']);
    await expect(cells(capped).nth(3)).toBeFocused();
    await expect(labOutput(page, 'Commits')).toHaveText('none');
    await page.keyboard.press('Shift+Tab');
    await expect(labOutput(page, 'Commits')).toHaveText('123');

    const imported = labField(page, 'imported');
    expect(await readValues(imported)).toEqual(['1', '2', 'x', '4']);
    await expect(imported.locator('.ui-field__message')).toHaveText(
      'Enter a value in the expected format.',
    );
    await expect(imported).not.toHaveAttribute('data-complete');
    await lab.expectAccessible('[data-lab-field="imported"]');
  });

  test('UIC-PIN-INPUT-2.4 fills the cells from the focused one with a paste', async ({
    page,
    lab,
  }) => {
    await lab.open('pin-input');
    const otp = labField(page, 'otp');
    await cells(otp).first().click();
    await page.keyboard.type('12');
    await pasteText(cells(otp).nth(2), '35-79-0');
    expect(await readValues(otp)).toEqual(['1', '2', '3', '5', '7', '9']);
    await expect(cells(otp).nth(5)).toBeFocused();
    await expect(labOutput(page, 'Completed')).toHaveText('123579');
  });

  test('UIC-PIN-INPUT-2.2 UIC-PIN-INPUT-2.3 erases, moves and keeps one cell in the tab order', async ({
    page,
    lab,
  }) => {
    await lab.open('pin-input');
    const otp = labField(page, 'otp');
    await cells(otp).nth(4).click();
    await expect(cells(otp).first()).toBeFocused();
    await page.keyboard.type('2468');
    await page.keyboard.press('Home');
    await expect(cells(otp).first()).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Backspace');
    expect(await readValues(otp)).toEqual(['2', '6', '8', '', '', '']);
    await expect(cells(otp).first()).toBeFocused();
    await page.keyboard.press('End');
    await expect(cells(otp).nth(3)).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(otp.locator(':focus')).toHaveCount(0);
    await page.keyboard.press('Tab');
    await expect(cells(otp).nth(3)).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(otp.locator(':focus')).toHaveCount(0);
  });

  test('UIC-PIN-INPUT-2.8 removes a character deleted or cut from its cell', async ({
    page,
    lab,
  }) => {
    await lab.open('pin-input');
    const door = labField(page, 'dirty');
    await cells(door).nth(1).click();
    await page.keyboard.press('Delete');
    expect(await readValues(door)).toEqual(['1', '5', '7', '']);
    await expect(cells(door).nth(1)).toBeFocused();
    await cells(door).first().click();
    await page.keyboard.press('ControlOrMeta+x');
    await expect.poll(() => readValues(door)).toEqual(['5', '7', '', '']);
    await expect(cells(door).first()).toBeFocused();
    await expect(door).toHaveAttribute('data-dirty', 'true');
  });

  test('UIC-PIN-INPUT-1.3 UIC-PIN-INPUT-1.4 takes only its characters and masks them', async ({
    page,
    lab,
  }) => {
    await lab.open('pin-input');
    const numeric = matrixCell(page, 'type=numeric look=placeholder');
    await expect(cells(numeric).first()).toHaveAttribute('placeholder', '○');
    await expect(cells(numeric).first()).toHaveAttribute('inputmode', 'numeric');
    await cells(numeric).first().click();
    await page.keyboard.type('a1b2');
    expect(await readValues(numeric)).toEqual(['1', '2', '', '']);
    const letters = matrixCell(page, 'type=alphabetic look=placeholder');
    await cells(letters).first().click();
    await page.keyboard.type('a1b2');
    expect(await readValues(letters)).toEqual(['a', 'b', '', '']);
    const masked = matrixCell(page, 'type=numeric look=masked');
    await expect(cells(masked).first()).toHaveAttribute('type', 'password');
  });

  test('UIC-PIN-INPUT-2.1 keeps composed text in its cell until the input method commits it', async ({
    page,
    lab,
  }) => {
    await lab.open('pin-input');
    const letters = matrixCell(page, 'type=alphabetic look=placeholder');
    await cells(letters).first().click();
    const ime = await page.context().newCDPSession(page);
    await ime.send('Input.imeSetComposition', { text: 'k', selectionStart: 1, selectionEnd: 1 });
    expect(await readValues(letters)).toEqual(['k', '', '', '']);
    await expect(cells(letters).first()).toBeFocused();
    await expect(cells(letters).first()).not.toHaveAttribute('data-filled');
    await ime.send('Input.insertText', { text: 'k' });
    await expect(cells(letters).nth(1)).toBeFocused();
    expect(await readValues(letters)).toEqual(['k', '', '', '']);
    await page.keyboard.type('m');
    expect(await readValues(letters)).toEqual(['k', 'm', '', '']);
  });

  test('UIC-PIN-INPUT-2.7 UIC-PIN-INPUT-1.6 restores, undoes, clears, submits and resets', async ({
    page,
    lab,
  }) => {
    await lab.open('pin-input');
    const door = labField(page, 'dirty');
    await cells(door).nth(3).click();
    await page.keyboard.type('9');
    await expect(door).toHaveAttribute('data-dirty', 'true');
    await door.getByRole('button', { name: 'Restore Door code' }).click();
    expect(await readValues(door)).toEqual(['1', '3', '5', '7']);
    await expect(cells(door).first()).toBeFocused();
    await page.keyboard.press('ControlOrMeta+z');
    expect(await readValues(door)).toEqual(['1', '3', '5', '9']);
    await door.locator('.ui-field__label', { hasText: 'Door code' }).click({ button: 'right' });
    await page.getByRole('menuitem', { name: 'Clear' }).click();
    expect(await readValues(door)).toEqual(['', '', '', '']);

    const pin = labField(page, 'form');
    await cells(pin).first().click();
    await page.keyboard.type('42');
    await page.getByRole('button', { name: 'Unlock', exact: true }).click();
    await expect(pin.locator('.ui-field__message')).toHaveText('Use at least 4 characters.');
    await expect(cells(pin).first()).toBeFocused();
    await expect(labOutput(page, 'Submitted')).toHaveText('none');
    await page.keyboard.press('End');
    await page.keyboard.type('42');
    await page.getByRole('button', { name: 'Unlock', exact: true }).click();
    await expect(labOutput(page, 'Submitted')).toHaveText('4242');
    await page.getByRole('button', { name: 'Reset' }).click();
    await expect.poll(() => readValues(pin)).toEqual(['', '', '', '']);
  });

  test('UIC-PIN-INPUT-1.2 frames invalid cells in the danger color of the dark theme', async ({
    page,
    lab,
  }) => {
    await lab.open('pin-input', { theme: 'dark' });
    await expect(cells(cell(page, 'invalid')).first()).toHaveCSS(
      'border-top-color',
      'rgb(255, 123, 114)',
    );
  });
  test('UIC-PIN-INPUT-2.3 UIC-PIN-INPUT-1.3 keeps the cells left to right in a right-to-left page', async ({
    page,
    lab,
  }) => {
    await lab.open('pin-input');
    const demo = page.locator('[data-lab-demo="rtl"]');
    const rtlCells = cells(demo);
    await rtlCells.first().click();
    await page.keyboard.type('١٢٣٤');
    const order = await rtlCells.evaluateAll((nodes: HTMLInputElement[]) =>
      nodes
        .map((node) => [node.value, node.getBoundingClientRect().x] as const)
        .sort((a, b) => a[1] - b[1])
        .map(([value]) => value),
    );
    expect(order).toEqual(['1', '2', '3', '4', '', '']);
    await page.keyboard.press('ArrowLeft');
    await expect(rtlCells.nth(3)).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect(rtlCells.nth(4)).toBeFocused();
  });
});

test('UIC-PIN-INPUT-1.1 UIC-LABS-3.11 frames a wrapped row of cells on every side in shadcn/ui', async ({
  page,
  lab,
}) => {
  await lab.open('pin-input', { stylesheet: 'shadcn', section: 'Sizes' });
  const cells = page
    .locator('.ui-pin-input')
    .filter({ hasText: 'Verification code sent to the address on file' })
    .locator('.ui-pin-input__cell');
  const tops = await cells.evaluateAll((nodes) =>
    nodes.map((node) => Math.round(node.getBoundingClientRect().top)),
  );
  expect(new Set(tops).size).toBeGreaterThan(1);
  for (const pin of await cells.all()) await expect(pin).toHaveCSS('border-left-width', '1px');
});

for (const theme of ['light', 'dark'] as const) {
  test(`UIC-PIN-INPUT-1.1 UIC-LABS-3.11 rings each row of an invalid code once in ${theme} shadcn/ui`, async ({
    page,
    lab,
  }) => {
    await lab.open('pin-input', { stylesheet: 'shadcn', theme, section: 'Sizes' });
    const group = page
      .locator('[data-lab-demo="narrow-pin"]')
      .getByRole('group', { name: /^Verification code/ });
    const pins = await group.getByRole('textbox').all();
    const colors = new Set<string>();
    for (const [index, pin] of pins.entries()) {
      const style = await pin.evaluate((node) => {
        const { backgroundColor, boxShadow, clipPath } = getComputedStyle(node);
        return { backgroundColor, clipPath, ring: boxShadow.split(' 0px 0px 0px 3px')[0] ?? '' };
      });
      colors.add(style.ring);
      // Solid colors, so the rings of two cells are no stronger where they meet.
      expect(style.ring).toMatch(/^color\(srgb [\d. ]+\)$/);
      expect(style.backgroundColor).not.toMatch(/\/|rgba|transparent/);
      // Only the first cell draws the ring at its start: between two cells there is none.
      expect(style.clipPath).toBe(index === 0 ? 'none' : 'inset(-3px -3px -3px 0px)');
    }
    expect(colors.size).toBe(1);
    // The group closes the ring at the start of the rows after the first.
    const start = await group.evaluate((node) => {
      const { backgroundColor, height, left, top, width } = getComputedStyle(node, '::before');
      const bottom = Number.parseFloat(top) + Number.parseFloat(height);
      return { backgroundColor, left, width, below: bottom - node.getBoundingClientRect().height };
    });
    expect(colors).toContain(start.backgroundColor);
    expect(start).toMatchObject({ left: '-3px', width: '3px', below: 3 });
  });
}

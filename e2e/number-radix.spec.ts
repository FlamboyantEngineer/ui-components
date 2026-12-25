import { expect, labTest } from './fixtures.js';

const test = labTest('number-field', { section: 'Number bases and units' });

test('UIC-NUMBER-FIELD-4.1 UIC-NUMBER-FIELD-4.2 edits the same numeric value in each base with units', async ({
  page,
  lab,
}) => {
  for (const [radix, value] of [
    ['10', '42'],
    ['2', '0b101010'],
    ['8', '0o52'],
    ['16', '0x2a'],
  ] as const) {
    const field = page.locator(`[data-lab-radix="${radix}-bytes"]`);
    await expect(field.getByRole(radix === '10' ? 'textbox' : 'spinbutton')).toHaveValue(value);
    await expect(field.locator('.ui-number-field__end')).toHaveText('B');
  }
  const hex = page.locator('[data-lab-radix="16-bytes"]').getByRole('spinbutton');
  await hex.fill('0xff');
  await hex.press('Enter');
  await expect(page.locator('[data-lab-output="Radix value"]')).toHaveText('255');
  await expect(page.locator('[data-lab-radix="2-bytes"]').getByRole('spinbutton')).toHaveValue(
    '0b11111111',
  );
  await hex.press('ArrowUp');
  await expect(hex).toHaveValue('0x100');
  await hex.fill('');
  await hex.pressSequentially('\u20130x1f');
  await hex.press('Tab');
  await expect(hex).toHaveValue('-0x1f');
  await expect(page.locator('[data-lab-output="Radix value"]')).toHaveText('-31');
  await hex.fill('');
  await hex.press('Enter');
  await expect(page.locator('[data-lab-output="Radix value"]')).toHaveText('empty');
  await lab.expectAccessible('[data-lab-radix="16-bytes"]');
});

test('UIC-NUMBER-FIELD-4.2 shows keyboard focus on the frame in every base', async ({ page }) => {
  for (const radix of ['10', '2', '8', '16'] as const) {
    const field = page.locator(`[data-lab-radix="${radix}-bytes"]`);
    const group = field.locator('.ui-number-field__group');
    const input = field.getByRole(radix === '10' ? 'textbox' : 'spinbutton');
    const resting = await group.evaluate((node) => getComputedStyle(node).borderTopColor);
    await input.focus();
    await page.keyboard.press('ArrowUp');
    await expect(group).toHaveAttribute('data-focus-within', 'true');
    await expect(group).not.toHaveCSS('border-top-color', resting);
    await expect(group).not.toHaveCSS('outline-style', 'none');
    await input.blur();
    await expect(group).not.toHaveAttribute('data-focus-within');
  }
});

test('UIC-NUMBER-FIELD-2.1 UIC-NUMBER-FIELD-4.2 shows the address its host clamped when typing ends', async ({
  page,
}) => {
  const address = page.getByRole('spinbutton', { name: 'Clamped address' });
  await expect(address).toHaveValue('0xff');
  await address.press('End');
  await address.pressSequentially('a1');
  await expect(address).toHaveValue('0xffa1');
  await address.blur();
  await expect(address).toHaveValue('0xff');
  await expect(address).toHaveAttribute('aria-valuenow', '255');
});

import { expect, labTest, matrixCell } from './fixtures.js';

const test = labTest('input');

test('UIC-INPUT-1.1 edits a native input and exposes its state', async ({ page }) => {
  const input = page.getByRole('textbox', { name: 'Reference (default)' });
  await input.fill('AB-42');
  await expect(input).toHaveValue('AB-42');
  await expect(input).toHaveAttribute('data-focused', 'true');
  await expect(page.getByRole('textbox', { name: 'Reference (disabled)' })).toBeDisabled();
  await expect(page.getByRole('textbox', { name: 'Reference (read-only)' })).not.toBeEditable();
  await expect(page.getByRole('textbox', { name: 'Reference (invalid)' })).toHaveAttribute(
    'data-invalid',
    'true',
  );
});

for (const stylesheet of ['reference', 'shadcn'] as const) {
  test(`UIC-INPUT-1.1 UIC-LABS-3.8 dashes a read-only input on the inactive fill (${stylesheet})`, async ({
    page,
    lab,
  }) => {
    await lab.open('input', { stylesheet });
    const box = (state: string) => matrixCell(page, `state=${state}`).locator('.ui-input');
    await expect(box('read-only')).toHaveCSS('border-top-style', 'dashed');
    const resting = await box('default').evaluate((node) => getComputedStyle(node).backgroundColor);
    await expect(box('read-only')).not.toHaveCSS('background-color', resting);
    await expect(box('disabled')).toHaveCSS('border-top-style', 'solid');
  });
}

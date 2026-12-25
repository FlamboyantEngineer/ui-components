import { expect, labTest, matrixCell } from './fixtures.js';

const test = labTest('textarea');

test('UIC-TEXTAREA-1.1 supports native multiline editing and states', async ({ page }) => {
  const textarea = page.getByRole('textbox', { name: 'Notes (default)' });
  await textarea.pressSequentially('First');
  await textarea.press('Enter');
  await textarea.pressSequentially('Second');
  await expect(textarea).toHaveValue('First\nSecond');
  await expect(textarea).toHaveAttribute('data-focused', 'true');
  await expect(page.getByRole('textbox', { name: 'Notes (disabled)' })).toBeDisabled();
  await expect(page.getByRole('textbox', { name: 'Notes (read-only)' })).not.toBeEditable();
  await expect(page.getByRole('textbox', { name: 'Notes (invalid)' })).toHaveAttribute(
    'data-invalid',
    'true',
  );
});

for (const stylesheet of ['reference', 'shadcn'] as const) {
  test(`UIC-TEXTAREA-1.1 UIC-LABS-3.8 dashes a read-only textarea on the inactive fill (${stylesheet})`, async ({
    page,
    lab,
  }) => {
    await lab.open('textarea', { stylesheet });
    const box = (state: string) => matrixCell(page, `state=${state}`).locator('.ui-textarea');
    await expect(box('read-only')).toHaveCSS('border-top-style', 'dashed');
    const resting = await box('default').evaluate((node) => getComputedStyle(node).backgroundColor);
    await expect(box('read-only')).not.toHaveCSS('background-color', resting);
    await expect(box('disabled')).toHaveCSS('border-top-style', 'solid');
  });
}

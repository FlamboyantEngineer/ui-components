import { expect, labOutput, labTest } from './fixtures.js';

const test = labTest('switch');

test.describe('Switch lab forms and focus', () => {
  test('UIC-SWITCH-1.3 UIC-SWITCH-1.5 validates required switches and resets a controlled one', async ({
    page,
  }) => {
    const native = page.getByRole('form', { name: 'Native consent' });
    await native.getByRole('button', { name: 'Submit' }).click();
    await expect(labOutput(page, 'Native consent submitted')).toHaveText('not yet');
    await native.getByText('Share usage data (native)').click();
    await native.getByText('Nightly backups').click();
    await expect(labOutput(page, 'Backups')).toHaveText('off');
    await native.getByRole('button', { name: 'Submit' }).click();
    await expect(labOutput(page, 'Native consent submitted')).toHaveText('consent=given');
    await native.getByRole('button', { name: 'Reset' }).click();
    await expect(labOutput(page, 'Backups')).toHaveText('on');
    await expect(native.getByRole('switch', { name: /native/ })).not.toBeChecked();
    const aria = page.getByRole('form', { name: 'Aria consent' });
    await aria.getByRole('button', { name: 'Submit' }).click();
    await expect(labOutput(page, 'Aria consent submitted')).toHaveText('nothing');
  });

  test('UIC-SWITCH-1.3 focuses the native input through inputRef, never a disabled one', async ({
    page,
  }) => {
    await page.getByRole('button', { name: 'Focus the input', exact: true }).click();
    await expect(page.getByRole('switch', { name: 'Dark mode' })).toBeFocused();
    await expect(labOutput(page, 'Focused')).toHaveText('the input');
    await page.getByRole('button', { name: 'Focus the disabled input' }).click();
    await expect(labOutput(page, 'Focused')).toHaveText('nothing (the switch refused focus)');
    await page.getByRole('button', { name: 'Mount an autofocused switch' }).click();
    await expect(page.getByRole('switch', { name: 'Reduce motion' })).toBeFocused();
  });
});

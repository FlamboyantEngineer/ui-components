import type { Page } from '@playwright/test';
import { expect, labOutput, labTest } from './fixtures.js';

const test = labTest('completion-list');

/** Focuses the editor and presses `key` in the same task, before the list's next frame. */
async function pressBeforeShown(page: Page, key: string): Promise<void> {
  await page.locator('[data-lab-editor="handshake"]').evaluate((node: HTMLInputElement, name) => {
    node.focus();
    node.dispatchEvent(
      new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }),
    );
  }, key);
}

test.describe('Completion List lab shown handshake', () => {
  test('UIC-COMPLETION-LIST-2.8 inserts by key only once the list is shown', async ({ page }) => {
    const input = page.getByRole('combobox', { name: 'Handshake city' });
    await expect(labOutput(page, 'Requested open')).toHaveText('false');
    await pressBeforeShown(page, 'Enter');
    await expect(labOutput(page, 'Last key')).toHaveText(
      'Enter with no list shown, nothing inserted',
    );
    await expect(input).toHaveValue('');
    await expect(labOutput(page, 'Requested open')).toHaveText('true');
    await expect(labOutput(page, 'Shown')).toHaveText('true');
    await expect(input).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Tab');
    await expect(labOutput(page, 'Last key')).toHaveText('Tab inserted London');
    await expect(input).toHaveValue('London');
    await expect(input).toBeFocused();
    await expect(labOutput(page, 'Shown')).toHaveText('false');

    await input.blur();
    await pressBeforeShown(page, 'Tab');
    await expect(labOutput(page, 'Last key')).toHaveText(
      'Tab with no list shown, nothing inserted',
    );
    await expect(input).toHaveValue('London');
  });
});

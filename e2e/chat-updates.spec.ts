import type { Page } from '@playwright/test';
import { expect, test } from './fixtures.js';

const demo = (page: Page) => page.locator('[data-lab-demo="updates"]');

test.describe('Chat assistant updates', () => {
  test('UIC-CHAT-1.13 UIC-CHAT-12.11 leaves the updates out while a reply runs and brings them back in place', async ({
    page,
    lab,
  }) => {
    await lab.open('chat', { section: 'Assistant updates', pause: 40 });
    const chat = demo(page);
    const shown = chat.getByRole('switch', { name: 'Show updates' });
    const first = chat.locator('article').nth(1);
    await expect(first).toContainText("I'll read the notes on both paths first.");
    await expect(first.locator('.ui-chat-steps')).toHaveCount(3);

    const input = chat.getByRole('textbox', { name: 'Message' });
    await input.fill('Compare the paths again');
    await input.press('Enter');
    const reply = chat.locator('article').last();
    await expect(reply).toContainText("I'll read the notes on both paths first.");
    // Turned off while the reply runs: the updates leave, the steps fold into one group.
    await shown.press('Space');
    await expect(shown).not.toBeChecked();
    await expect(first).not.toContainText("I'll read the notes on both paths first.");
    await expect(first.locator('.ui-chat-steps')).toHaveCount(1);
    await expect(reply).toContainText('Take the coastal path');
    await expect(reply).not.toContainText('That leaves the weather on the coast.');

    await shown.press('Space');
    await expect(reply).toContainText('That leaves the weather on the coast.');
    await expect(reply.locator('.ui-chat-steps')).toHaveCount(3);
  });
});

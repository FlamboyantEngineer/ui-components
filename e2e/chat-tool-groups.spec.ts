import type { Page } from '@playwright/test';
import { expect, test } from './fixtures.js';

const demo = (page: Page) => page.locator('[data-lab-demo="tool-groups"]');

test.describe('Chat assistant tool groups', () => {
  test('UIC-CHAT-8.6 keeps the inspection glyph still for a reader who asks for reduced motion', async ({
    page,
    lab,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await lab.open('chat', { section: 'Assistant tool groups', pause: 120 });
    const chat = demo(page);
    const input = chat.getByRole('textbox', { name: 'Message' });
    await input.fill('When does the museum open?');
    await input.press('Enter');
    const running = chat.locator('article').last().getByRole('button', { name: 'Inspecting…' });
    await expect(running).toBeVisible();
    await expect(running.locator('.ui-chat-steps__glyph')).not.toHaveAttribute('data-animated');
    await expect(running.locator('.ui-chat-steps__spinner')).toBeVisible();
  });
});

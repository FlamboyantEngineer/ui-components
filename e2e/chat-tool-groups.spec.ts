import type { Page } from '@playwright/test';
import { expect, formatLabUrl, test, waitForLab } from './fixtures.js';

/** Opens the Chat lab with the fake agent pausing `pause` milliseconds between chunks. */
async function openChat(page: Page, pause: number) {
  await page.goto(`${formatLabUrl('chat')}&pause=${pause}`);
  await waitForLab(page);
}

const demo = (page: Page) => page.locator('[data-lab-demo="tool-groups"]');

test.describe('Chat assistant tool groups', () => {
  test('UIC-CHAT-1.11 draws the assistant’s replies plain and the reader’s in bubbles', async ({
    page,
    lab,
  }) => {
    await lab.open('chat');
    const chat = demo(page);
    await expect(chat.locator('article[data-message-id="groups-q1"]')).toHaveAttribute(
      'data-variant',
      'bubble',
    );
    await expect(chat.locator('article[data-message-id="groups-r1"]')).toHaveAttribute(
      'data-variant',
      'plain',
    );
  });

  test('UIC-CHAT-29.5 UIC-CHAT-4.2 labels an inspection “Inspecting…” then “Inspected”, without a second status line', async ({
    page,
  }) => {
    await openChat(page, 120);
    const chat = demo(page);
    // The seeded history: an inspection and a mixed group, each one parent between two texts.
    const inspected = chat.locator('article[data-message-id="groups-r1"]');
    await expect(inspected.getByRole('button', { name: 'Inspected' })).toBeVisible();
    await expect(inspected.locator('.ui-chat-steps')).toHaveCount(1);
    await expect(
      chat
        .locator('article[data-message-id="groups-r2"]')
        .getByRole('button', { name: 'Ran a search, edited a file' }),
    ).toBeVisible();

    const input = chat.getByRole('textbox', { name: 'Message' });
    await input.fill('When does the museum open?');
    await input.press('Enter');
    const reply = chat.locator('article').last();
    const running = reply.getByRole('button', { name: 'Inspecting…' });
    await expect(running).toBeVisible();
    await expect(running.locator('.ui-chat-steps__glyph')).toHaveAttribute('data-animated', 'true');
    await expect(running.locator('.ui-chat-steps__glyph')).toHaveAttribute('data-glyph', 'search');
    await expect(reply.locator('.ui-chat__status')).toHaveCount(0);
    const done = reply.getByRole('button', { name: 'Inspected' });
    await expect(done).toBeVisible({ timeout: 20_000 });
    await expect(done.locator('.ui-chat-steps__glyph')).not.toHaveAttribute('data-animated');
    await expect(reply.locator('.ui-chat-steps')).toHaveCount(1);
  });

  test('UIC-CHAT-8.6 keeps the inspection glyph still for a reader who asks for reduced motion', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openChat(page, 120);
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

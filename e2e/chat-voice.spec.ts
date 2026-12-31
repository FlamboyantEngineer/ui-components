import type { Page } from '@playwright/test';
import { expect, type LabFixture, test } from './fixtures.js';

const demo = (page: Page, name: string) => page.locator(`[data-lab-demo="${name}"]`);

async function openController(page: Page, lab: LabFixture) {
  await lab.open('chat-voice', { section: 'With a chat controller' });
  return demo(page, 'controller');
}

test.describe('Chat voice', () => {
  test('UIC-CHAT-VOICE-3.2 UIC-CHAT-VOICE-4.1 starts from the composer, shows the bar and keeps the start button pressed', async ({
    page,
    lab,
  }) => {
    const chat = await openController(page, lab);
    const start = chat.getByRole('button', { name: 'Start voice' });
    await expect(start).toBeEnabled();
    await expect(chat.getByRole('group', { name: /Listening|Connecting/ })).toHaveCount(0);
    await start.click();
    const bar = chat.locator('.ui-chat__voice-bar');
    await expect(bar).toHaveAttribute('data-state', 'live');
    await expect(start).toHaveAttribute('aria-pressed', 'true');
    await expect(start).toHaveAttribute('aria-disabled', 'true');
    await expect(bar.getByRole('img', { name: 'Your voice' })).toBeVisible();
    await expect(bar.getByRole('button', { name: 'End voice' })).toBeVisible();
  });

  test('UIC-CHAT-VOICE-4.1 UIC-CHAT-VOICE-4.3 turns what was said into italic spoken messages and stores them', async ({
    page,
    lab,
  }) => {
    const chat = await openController(page, lab);
    await chat.getByRole('button', { name: 'Start voice' }).click();
    await expect(chat.locator('.ui-chat__voice-bar')).toHaveAttribute('data-state', 'live');
    await chat.getByRole('button', { name: 'Say “What is on my list today?”' }).click();
    const reply = chat.locator('article').filter({ hasText: 'You have three things' });
    const asked = chat.locator('article').filter({ hasText: 'What is on my list today?' });
    // Spoken messages read in italics with no visible label (UIC-CHAT-VOICE-4.3).
    for (const message of [reply, asked]) {
      await expect(message).toHaveAttribute('data-spoken');
      await expect(message.locator('.ui-chat-message__content')).toHaveCSS('font-style', 'italic');
      await expect(message.getByText('Spoken', { exact: true })).toHaveClass(/ui-visually-hidden/);
    }
    await expect(chat.locator('[data-lab-output="stored"]')).toContainText(
      'assistant: You have three things',
    );
  });

  test('UIC-CHAT-VOICE-3.3 offers Start voice again after the connection drops, and ends a session', async ({
    page,
    lab,
  }) => {
    const chat = await openController(page, lab);
    await chat.getByRole('button', { name: 'Start voice' }).click();
    const bar = chat.locator('.ui-chat__voice-bar');
    await expect(bar).toHaveAttribute('data-state', 'live');
    await chat.getByRole('button', { name: 'Drop the connection' }).click();
    await expect(bar).toHaveAttribute('data-state', 'failed');
    await expect(bar).toContainText('The voice provider closed the connection.');
    await bar.getByRole('button', { name: 'Start voice again' }).click();
    await expect(bar).toHaveAttribute('data-state', 'live');
    const end = bar.getByRole('button', { name: 'End voice' });
    await end.click();
    await expect(chat.locator('.ui-chat__voice-bar')).toHaveCount(0);
    await expect(chat.getByRole('button', { name: 'Start voice' })).toBeEnabled();
  });

  test('UIC-CHAT-VOICE-3.7 picks another provider from the options menu with the keyboard', async ({
    page,
    lab,
  }) => {
    const chat = await openController(page, lab);
    const options = chat.getByRole('button', { name: 'Voice options' });
    await options.focus();
    await page.keyboard.press('Enter');
    const menu = page.getByRole('menu').first();
    const provider = menu.getByRole('menuitem', { name: /^Provider/ });
    await expect(provider).toContainText('North Voice');
    await provider.press('ArrowRight');
    await page.getByRole('menuitemradio', { name: /South Voice/ }).press('Enter');
    await expect(page.getByRole('menu')).toHaveCount(0);
    await options.press('Enter');
    await expect(
      page
        .getByRole('menu')
        .first()
        .getByRole('menuitem', { name: /^Provider/ }),
    ).toContainText('South Voice');
  });
});

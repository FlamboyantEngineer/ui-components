import type { Page } from '@playwright/test';
import { expect, test } from './fixtures.js';

const demo = (page: Page, name: string) => page.locator(`[data-lab-demo="${name}"]`);

test.describe('Chat approval picker', () => {
  test('UIC-CHAT-44.2 UIC-CHAT-45.1 opens its levels from the keyboard and names the chosen one', async ({
    page,
    lab,
  }) => {
    await lab.open('chat-approval-picker', { section: 'Controlled' });
    const controlled = demo(page, 'controlled');
    const trigger = controlled.getByRole('button', { name: 'Approval: Ask first' });
    await trigger.focus();
    await page.keyboard.press('Enter');
    const menu = page.getByRole('menu', { name: 'Approval: Ask first' });
    await expect(menu.getByRole('menuitemradio')).toHaveCount(4);
    await expect(menu.getByRole('menuitemradio', { name: /^Ask first/ })).toBeChecked();
    await expect(menu.getByRole('menuitemradio', { name: /^Full access/ })).toBeDisabled();
    await menu.getByRole('menuitemradio', { name: /^Automatic/ }).press('Enter');
    await expect(menu).toBeHidden();
    await expect(controlled.getByRole('button', { name: 'Approval: Automatic' })).toBeFocused();
    await expect(controlled.locator('[data-lab-output="level"]')).toContainText('auto');
  });

  test('UIC-CHAT-12.12 approves the assistant’s call at an automatic level', async ({
    page,
    lab,
  }) => {
    await lab.open('chat-approval-picker', { section: 'With a chat controller' });
    const chat = demo(page, 'controller');
    await chat.getByRole('button', { name: 'Approval: Ask first' }).click();
    await page.getByRole('menuitemradio', { name: /^Automatic/ }).click();
    await expect(chat.locator('[data-lab-output="in-force"]')).toContainText('auto');
    const input = chat.getByRole('textbox', { name: 'Message' });
    await input.fill('Tidy the drafts');
    await input.press('Enter');
    await expect(chat.locator('article').last()).toContainText(
      'Done: the old spring menu is gone.',
    );
    await expect(chat.getByRole('button', { name: /^Approve/ })).toHaveCount(0);
  });
});

import type { Page } from '@playwright/test';
import { expect, labDemo, labTest } from './fixtures.js';

const test = labTest('chat-seen');

const demo = (page: Page) => labDemo(page, 'seen');
const controls = (page: Page, chat: string) => demo(page).getByRole('group', { name: chat });
const unseen = (page: Page, id: string) => demo(page).locator(`[data-lab-output="unseen-${id}"]`);
const tab = (page: Page, name: string) => demo(page).getByRole('tab', { name: new RegExp(name) });

test.describe('Chat seen messages lab', () => {
  test('UIC-CHAT-46.5 counts what arrives in a hidden pane on its tab until the pane shows', async ({
    page,
  }) => {
    await expect(tab(page, 'Trip planner')).toHaveAttribute('aria-selected', 'true');
    await expect(unseen(page, 'planner')).toHaveText('0 messages, 0 tool calls');
    await controls(page, 'Team').getByRole('button', { name: 'New message' }).click();
    await controls(page, 'Team').getByRole('button', { name: 'New tool call' }).click();
    await expect(unseen(page, 'team')).toHaveText('1 messages, 1 tool calls');
    await expect(tab(page, 'Team')).toContainText('2');
    // What arrives in the pane on show is seen at once.
    await controls(page, 'Trip planner').getByRole('button', { name: 'New message' }).click();
    await expect(unseen(page, 'planner')).toHaveText('0 messages, 0 tool calls');
    await expect(demo(page).locator('[data-lab-output="notifications"]')).toHaveText(
      'Team: new message · Team: new tool call',
    );
    await demo(page).getByRole('radio', { name: 'Tool calls' }).click();
    await expect(tab(page, 'Team')).toContainText('1');
    await tab(page, 'Team').click();
    await expect(unseen(page, 'team')).toHaveText('0 messages, 0 tool calls');
  });

  test('UIC-CHAT-46.5 counts again what arrives once the reader leaves a pane', async ({
    page,
  }) => {
    await controls(page, 'Build agent').getByRole('button', { name: 'New tool call' }).click();
    await expect(unseen(page, 'build')).toHaveText('0 messages, 1 tool calls');
    await tab(page, 'Build agent').click();
    await expect(unseen(page, 'build')).toHaveText('0 messages, 0 tool calls');
    await tab(page, 'Trip planner').click();
    await controls(page, 'Build agent').getByRole('button', { name: 'New message' }).click();
    await expect(unseen(page, 'build')).toHaveText('1 messages, 0 tool calls');
  });
});

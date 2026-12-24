import type { Locator, Page } from '@playwright/test';
import { expect, matrix, matrixCell, test } from './fixtures.js';
const demo = (page: Page) =>
  matrix(page, 'chat-controller').locator('[data-lab-demo="controller"]');
const transcript = (page: Page) => page.getByRole('feed', { name: 'Conversation with the helper' });
const lastMessage = (page: Page) => transcript(page).getByRole('article').last();
/** Picks the agent's behaviour from the keyboard, clear of the sticky lab toolbar. */
async function choose(page: Page, behaviour: string) {
  const radio = demo(page).getByRole('radio', { name: behaviour });
  await radio.focus();
  await page.keyboard.press('Space');
  await expect(radio).toBeChecked();
}
async function sendMessage(page: Page, text: string) {
  const input = demo(page).getByRole('textbox', { name: 'Message the helper' });
  await input.fill(text);
  await input.press('Enter');
}
test.describe('Chat Controller lab', () => {
  test('UIC-CHAT-15.1 renders the conversation, the log and the reducer matrix accessibly', async ({
    page,
    lab,
  }) => {
    await lab.open('chat-controller');
    await expect(transcript(page).getByRole('article')).toHaveCount(2);
    await expect(page.getByRole('list', { name: 'Sent prompts' })).toContainText(
      'What can you cook with beans?',
    );
    await expect(
      matrixCell(matrix(page, 'chat-controller'), 'ending=error events=end'),
    ).toContainText('The recipe service is busy.');
    await expect(
      matrixCell(matrix(page, 'chat-controller'), 'ending=finish events=end'),
    ).toContainText('Black bean chili takes an hour.');
    await lab.expectAccessible();
  });
  test('UIC-CHAT-15.1 expires a saved follow-up on reset and accepts a new one', async ({
    page,
    lab,
  }) => {
    await lab.open('chat-controller');
    const save = demo(page).getByRole('button', { name: 'Save a follow-up' });
    const run = demo(page).getByRole('button', { name: 'Run saved follow-up' });
    await save.click();
    await demo(page).getByRole('button', { name: 'Load the soup conversation' }).click();
    await run.click();
    await expect(save).toBeVisible();
    await expect(transcript(page).getByRole('article')).toHaveCount(2);
    await expect(transcript(page)).toContainText('Lentil soup');
    await save.click();
    await run.click();
    await expect(transcript(page).getByText('Any other ideas?')).toBeVisible();
  });
  test('UIC-CHAT-12.3 stops a streaming reply and keeps its text', async ({ page, lab }) => {
    await lab.open('chat-controller');
    await sendMessage(page, 'How do I cook black beans?');
    const reply = lastMessage(page);
    await expect(reply).toContainText('Soak the black beans');
    await demo(page).getByRole('button', { name: 'Stop' }).click();
    await expect(reply).toHaveAttribute('data-status', 'cancelled');
    await expect(reply).toContainText('Stopped');
    await expect(reply).not.toContainText('once the beans are tender.');
    await expect(page.getByRole('region', { name: 'Event log' })).toContainText('text-delta');
    await lab.expectAccessible();
  });
  test('UIC-CHAT-12.4 shows a failed reply and retries it', async ({ page, lab }) => {
    await lab.open('chat-controller');
    await choose(page, 'Fails once');
    await sendMessage(page, 'What is in the pantry?');
    const reply = lastMessage(page);
    const failure = 'The pantry service is busy. Try again.';
    await expect(reply.locator('.ui-chat-message__error')).toContainText(failure);
    // The transcript announces the failure; the message itself is no alert.
    await expect(page.locator('.ui-chat-transcript__announcer')).toHaveText(failure);
    await expect(reply.getByRole('alert')).toHaveCount(0);
    await expect(reply).toHaveAttribute('data-status', 'error');
    await lab.expectAccessible();
    await reply.getByRole('button', { name: 'Retry' }).click();
    await expect(lastMessage(page)).toContainText('you have rice, lentils and two onions.');
    await expect(lastMessage(page)).toHaveAttribute('data-status', 'complete');
    await expect(transcript(page).getByRole('article')).toHaveCount(4);
  });
  test('UIC-CHAT-12.1 completes a reply at finish while its stream closes slowly and fails', async ({
    page,
    lab,
  }) => {
    await page.clock.install();
    await lab.open('chat-controller');
    await choose(page, 'Slow, failing cleanup');
    await sendMessage(page, 'Are the beans ready?');
    await page.clock.runFor(1000);
    const reply = lastMessage(page);
    await expect(reply).toContainText('The beans are ready to serve.');
    await expect(reply).toHaveAttribute('data-status', 'complete');
    await expect(reply).not.toHaveAttribute('aria-busy', 'true');
    await page.clock.runFor(4000);
    await expect(reply).toHaveAttribute('data-status', 'complete');
    await expect(reply.locator('.ui-chat-message__error')).toHaveCount(0);
  });
  test('UIC-CHAT-13.1 UIC-CHAT-13.5 hands an awaited approval to the running reply', async ({
    page,
    lab,
  }) => {
    await lab.open('chat-controller');
    await choose(page, 'Approval, awaited');
    await sendMessage(page, 'Clean up my drafts');
    const approval = page.getByRole('group', { name: 'Allow “Delete the old spring menu”?' });
    await expect(approval).toBeVisible();
    await expect(lastMessage(page)).not.toHaveAttribute('aria-busy', 'true');
    await expect(demo(page).locator('.ui-chat-status-line__text')).toHaveText(
      'Waiting for your approval…',
    );
    await lab.expectAccessible();
    await page.getByRole('button', { name: 'Send the wrong kind of response' }).click();
    await expect(page.getByRole('region', { name: 'Event log' })).toContainText(
      'Sent the wrong kind of response',
    );
    await expect(page.getByRole('region', { name: 'Event log' })).not.toContainText(
      'waitFor(call-',
    );
    await expect(lastMessage(page).locator('.ui-chat-tool-call')).toHaveAttribute(
      'data-status',
      'approval-requested',
    );
    await approval.getByRole('button', { name: /Approve/ }).click();
    await expect(lastMessage(page)).toContainText('Done: the old spring menu is gone.');
    await expect(lastMessage(page).locator('.ui-chat-tool-call')).toHaveAttribute(
      'data-status',
      'succeeded',
    );
    await expect(page.getByRole('region', { name: 'Event log' })).toContainText('waitFor(call-');
  });
  test('UIC-CHAT-13.3 always allows a tool and approves it later without asking', async ({
    page,
    lab,
  }) => {
    await lab.open('chat-controller');
    await choose(page, 'Approval, awaited');
    await sendMessage(page, 'Clean up my drafts');
    await page.getByRole('button', { name: 'Always allow in this conversation' }).click();
    await expect(lastMessage(page)).toContainText('Done: the old spring menu is gone.');
    await expect(demo(page)).toContainText('Always allowed: delete_draft');
    await sendMessage(page, 'And the summer one');
    await expect(lastMessage(page).locator('.ui-chat-tool-call')).toHaveAttribute(
      'data-auto-approved',
      'true',
    );
    await expect(lastMessage(page)).toContainText('Done: the old spring menu is gone.');
  });
  test('UIC-CHAT-12.5 queues messages sent during a reply and sends them in order', async ({
    page,
    lab,
  }) => {
    await lab.open('chat-controller');
    await sendMessage(page, 'First question');
    await expect(lastMessage(page)).toContainText('Soak');
    await sendMessage(page, 'Second question');
    await sendMessage(page, 'Third question');
    const queue = page.getByRole('list', { name: 'Queued messages' });
    await expect(queue.getByRole('listitem')).toHaveCount(2);
    await lab.expectAccessible();
    await queue.getByRole('button', { name: 'Remove queued message 2' }).click();
    await queue.getByRole('textbox', { name: 'Queued message 1' }).fill('Second, edited');
    await expect(transcript(page).getByText('Second, edited')).toBeVisible({ timeout: 20_000 });
    await expect(queue).toHaveCount(0);
    await expect(transcript(page).getByText('Third question')).toHaveCount(0);
    await expect(page.getByRole('list', { name: 'Sent prompts' })).toContainText('Second, edited');
  });
  test('UIC-CHAT-15.3 clears a streaming conversation and never sends its queue', async ({
    page,
    lab,
  }) => {
    await lab.open('chat-controller');
    await sendMessage(page, 'First question');
    await expect(lastMessage(page)).toContainText('Soak');
    await sendMessage(page, 'Queued question');
    await expect(page.getByRole('list', { name: 'Queued messages' })).toBeVisible();
    await demo(page).getByRole('button', { name: 'Clear the conversation' }).click();
    await expect(transcript(page).getByRole('article')).toHaveCount(0);
    await expect(page.getByRole('list', { name: 'Queued messages' })).toHaveCount(0);
    await expect(demo(page).getByRole('button', { name: 'Stop' })).toBeDisabled();
    // A fresh turn runs as long as the old reply would have; the old queue never follows it.
    await sendMessage(page, 'Fresh question');
    await expect(demo(page).getByRole('button', { name: 'Stop' })).toBeDisabled({
      timeout: 20_000,
    });
    await expect(transcript(page).getByRole('article')).toHaveCount(2);
    await expect(transcript(page).getByText('Queued question')).toHaveCount(0);
  });
});
test.describe('Chat Controller lab: approval continuations', () => {
  for (const decision of ['Approve', 'Always allow in this conversation']) {
    test(`UIC-CHAT-13.2 UIC-CHAT-13.3 keeps ${decision} running across stream finish`, async ({
      page,
      lab,
    }) => {
      await page.clock.install();
      await lab.open('chat-controller');
      await page.clock.pauseAt(Date.now() + 1000);
      await choose(page, 'Approval, next turn');
      await sendMessage(page, 'Rename the recipe');
      await page.clock.runFor(300);
      const reply = lastMessage(page);
      const replyId = await reply.getAttribute('id');
      const tool = reply.locator('.ui-chat-tool-call');
      const callId = await tool.getAttribute('id');
      const approval = page.getByRole('group', {
        name: 'Allow “Rename the recipe to Weeknight chili”?',
      });
      const button = approval.getByRole('button', { name: decision, exact: true });
      await button.focus();
      await page.keyboard.press('Enter');
      await expect(tool).toHaveAttribute('data-status', 'running');
      // Cross the first stream's finish while holding the continuation's 400 ms result delay.
      await page.clock.runFor(1000);
      await expect(page.getByRole('region', { name: 'Event log' })).toContainText('finish');
      await expect(page.getByRole('region', { name: 'Event log' })).toContainText(
        'send(4 messages)',
      );
      await expect(reply).toHaveAttribute('data-status', 'streaming');
      await expect(reply).toHaveAttribute('id', replyId ?? '');
      await expect(tool).toHaveAttribute('id', callId ?? '');
      await expect(tool).toHaveAttribute('data-status', 'running');
      await expect(reply.locator('.ui-chat-tool-call[data-status="cancelled"]')).toHaveCount(0);
      await page.clock.runFor(450);
      await expect(tool).toHaveAttribute('data-status', 'succeeded');
      await page.clock.runFor(1000);
      await expect(reply).toHaveAttribute('data-status', 'complete');
      await expect(transcript(page).getByRole('article')).toHaveCount(4);
      if (decision !== 'Always allow in this conversation') return;
      await sendMessage(page, 'Rename another recipe');
      await page.clock.runFor(300);
      const automaticReply = lastMessage(page);
      const automaticTool = automaticReply.locator('.ui-chat-tool-call');
      const automaticId = await automaticTool.getAttribute('id');
      await expect(automaticTool).toHaveAttribute('data-auto-approved', 'true');
      await expect(automaticTool).toHaveAttribute('data-status', 'running');
      await page.clock.runFor(1000);
      await expect(page.getByRole('region', { name: 'Event log' })).toContainText(
        'send(6 messages)',
      );
      await expect(automaticReply).toHaveAttribute('data-status', 'streaming');
      await expect(automaticTool).toHaveAttribute('id', automaticId ?? '');
      await expect(automaticTool).toHaveAttribute('data-status', 'running');
      await expect(
        automaticReply.locator('.ui-chat-tool-call[data-status="cancelled"]'),
      ).toHaveCount(0);
      await page.clock.runFor(450);
      await expect(automaticTool).toHaveAttribute('data-status', 'succeeded');
      await expect(transcript(page).getByRole('article')).toHaveCount(6);
    });
  }
});
const fileChip = (page: Page, name: string) =>
  demo(page).locator('.ui-attachment').filter({ hasText: name });
const attachFile = (page: Page, name: string) =>
  demo(page)
    .getByLabel('Attach files')
    .setInputFiles({ name, mimeType: 'text/plain', buffer: Buffer.from('Beans, onion, cumin.') });
const queue = (page: Page) => page.getByRole('list', { name: 'Queued messages' });
/** Pastes a small picture into the composer, as a screenshot pastes. */
async function pastePicture(input: Locator, name: string) {
  await input.evaluate(async (element, fileName) => {
    const canvas = new OffscreenCanvas(48, 32);
    const context = canvas.getContext('2d');
    if (context) {
      context.fillStyle = '#3a7bd5';
      context.fillRect(0, 0, 48, 32);
    }
    const blob = await canvas.convertToBlob({ type: 'image/png' });
    const data = new DataTransfer();
    data.items.add(new File([blob], fileName, { type: 'image/png' }));
    element.dispatchEvent(
      new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }),
    );
  }, name);
}
test.describe('Chat Controller lab: pasted pictures', () => {
  test('UIC-CHAT-14.3 shows a pasted picture at once while it uploads, and on the sent message', async ({
    page,
    lab,
  }) => {
    await page.clock.install();
    await lab.open('chat-controller');
    const input = demo(page).getByRole('textbox', { name: 'Message the helper' });
    await input.click();
    await pastePicture(input, 'screenshot.png');
    // Less than the lab upload's first quarter (250 ms): the file is still uploading.
    await page.clock.runFor(100);
    const view = page.getByRole('button', { name: 'View screenshot.png' });
    const tile = demo(page).locator('.ui-attachment').filter({ has: view });
    await expect(tile).toHaveAttribute('data-status', 'uploading');
    const thumbnail = tile.locator('img');
    await expect(thumbnail).toHaveAttribute('src', /^blob:/);
    await expect
      .poll(() => thumbnail.evaluate((image: HTMLImageElement) => image.naturalWidth))
      .toBe(48);
    await page.clock.runFor(1000);
    await expect(tile).toHaveAttribute('data-status', 'complete');
    await input.press('Enter');
    await expect(
      transcript(page).getByRole('button', { name: 'View screenshot.png' }),
    ).toBeVisible();
  });
});
test.describe('Chat Controller lab: conversation commands', () => {
  test('UIC-CHAT-12.5 sends a message now, ahead of the queue, while a reply runs', async ({
    page,
    lab,
  }) => {
    await lab.open('chat-controller');
    await sendMessage(page, 'First question');
    await expect(lastMessage(page)).toContainText('Soak');
    await sendMessage(page, 'Queued question');
    await expect(queue(page).getByRole('listitem')).toHaveCount(1);
    await demo(page).getByRole('button', { name: 'Send now: Make it vegetarian' }).click();
    await expect(transcript(page).getByText('Make it vegetarian')).toBeVisible();
    await expect(queue(page).getByRole('listitem')).toHaveCount(1);
    await expect(transcript(page).getByText('Queued question')).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole('list', { name: 'Sent prompts' }).getByRole('listitem')).toHaveText(
      ['What can you cook with beans?', 'First question', 'Make it vegetarian', 'Queued question'],
    );
  });
  test('UIC-CHAT-15.3 edits the conversation while a reply streams and keeps the queue and uploads', async ({
    page,
    lab,
  }) => {
    await lab.open('chat-controller');
    await sendMessage(page, 'First question');
    await expect(lastMessage(page)).toContainText('Soak');
    await sendMessage(page, 'Queued question');
    await attachFile(page, 'pantry.txt');
    await demo(page).getByRole('button', { name: 'Add an older message' }).click();
    await expect(transcript(page).getByRole('article').first()).toContainText(
      'Earlier: do you have a slow cooker recipe?',
    );
    await expect(demo(page).getByRole('button', { name: 'Stop' })).toBeEnabled();
    await expect(queue(page).getByRole('listitem')).toHaveCount(1);
    await expect(fileChip(page, 'pantry.txt')).toHaveAttribute('data-status', 'complete');
    await expect(transcript(page).getByText('Queued question')).toBeVisible({ timeout: 20_000 });
    await expect(
      transcript(page)
        .getByText(/season at the end/)
        .first(),
    ).toBeVisible();
  });
  test('UIC-CHAT-15.3 loads another conversation during a reply and an upload', async ({
    page,
    lab,
  }) => {
    await lab.open('chat-controller');
    await sendMessage(page, 'First question');
    await expect(lastMessage(page)).toContainText('Soak');
    await sendMessage(page, 'Queued question');
    await attachFile(page, 'pantry.txt');
    await expect(fileChip(page, 'pantry.txt')).toHaveAttribute('data-status', 'uploading');
    await demo(page).getByRole('button', { name: 'Load the soup conversation' }).click();
    await expect(transcript(page).getByRole('article')).toHaveCount(2);
    await expect(transcript(page)).toContainText('Which soup keeps best for lunches?');
    await expect(transcript(page)).toContainText('Lentil soup');
    await expect(queue(page)).toHaveCount(0);
    await expect(fileChip(page, 'pantry.txt')).toHaveCount(0);
    await expect(demo(page).getByRole('button', { name: 'Stop' })).toBeDisabled();
    await sendMessage(page, 'And for dinner?');
    await expect(demo(page).getByRole('button', { name: 'Stop' })).toBeDisabled({
      timeout: 20_000,
    });
    await expect(transcript(page).getByRole('article')).toHaveCount(4);
    await expect(transcript(page).getByText('Queued question')).toHaveCount(0);
  });
});

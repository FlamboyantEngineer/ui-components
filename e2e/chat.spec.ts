import type { Locator, Page } from '@playwright/test';
import { cellSelector, expect, labSection, matrixCell, test, waitForLab } from './fixtures.js';
import { boxOf } from './rects.js';

const composer = (scope: Locator) => scope.getByRole('textbox', { name: 'Message' });
const message = (scope: Locator, id: string) => scope.locator(`article[data-message-id="${id}"]`);
const lastReply = (scope: Locator) => scope.locator('article').last();

/**
 * Sends `text` to the agent app's open conversation, after the slash `command` that picks what the
 * agent does with it; without a command the agent gives its full answer.
 */
async function ask(page: Page, command: string | undefined, text: string) {
  const assistant = labSection(page, 'Assistant, live');
  await composer(assistant).click();
  if (command) {
    await page.keyboard.type(`/${command}`);
    const suggestions = page.getByRole('listbox', { name: 'Suggestions' });
    await expect(suggestions.getByRole('option')).toHaveText([new RegExp(`^/${command}`)]);
    await page.keyboard.press('Enter');
  }
  await page.keyboard.type(text);
  await page.keyboard.press('Enter');
  return assistant;
}

/**
 * Opens the open model menu's submenu item `name` with the keyboard and waits for the submenu. A
 * pointer press races React Aria's hover timer and its pointer tracking toward the submenu, which
 * the model picker lab's own tests cover; here only the choice matters. The key waits for the menu
 * to take focus as it opens, so that this focus cannot arrive after the key and close the submenu.
 */
async function openSubmenu(page: Page, name: string) {
  await expect(page.getByRole('menu')).toBeFocused();
  await page.getByRole('menuitem', { name }).press('ArrowRight');
  const submenu = page.getByRole('menu', { name });
  await expect(submenu).toBeVisible();
  return submenu;
}

/** Opens the "+" menu of the composer in `scope` and chooses Attach files. */
async function attachFromMenu(page: Page, scope: Locator) {
  await scope.getByRole('button', { name: 'Add and more' }).click();
  await page.getByRole('menuitem', { name: /^Attach files/ }).click();
}

/** How far the transcript of `scope` is scrolled from its bottom, in pixels. */
function distanceToBottom(scope: Locator) {
  return scope.locator('.ui-chat-transcript__log').evaluate((log) => {
    const viewport = [log, ...log.querySelectorAll<HTMLElement>('*')].find(
      (node) =>
        node.scrollHeight > node.clientHeight + 2 && getComputedStyle(node).overflowY !== 'visible',
    );
    return viewport ? viewport.scrollHeight - viewport.clientHeight - viewport.scrollTop : 0;
  });
}

/** Sends a question in a typing case, then waits until its reply has started to stream. */
async function startTypingCase(page: Page, cell: string) {
  const scope = matrixCell(labSection(page, 'Typing while a reply streams'), cell);
  await composer(scope).click();
  await page.keyboard.type('Plan a weekend in Lisbon');
  await page.keyboard.press('Enter');
  await expect(scope.locator('.ui-chat__status')).toHaveText(/…$/);
  return scope;
}

/** Types three wrapping lines into the focused composer, so it grows while the reply streams. */
async function typeDraft(page: Page) {
  for (const line of ['First line of the next question', 'and a second one', 'and a third']) {
    await page.keyboard.type(`${line}, long enough to wrap in the composer of this chat`);
    await page.keyboard.press('Shift+Enter');
  }
}

for (const cell of [
  'scrollMode=anchor history=plain',
  'scrollMode=follow history=plain',
  'scrollMode=anchor history=virtualized',
  'scrollMode=follow history=virtualized',
]) {
  test(`UIC-CHAT-TRANSCRIPT-1.2 keeps following while the reader types (${cell})`, async ({
    page,
    lab,
  }) => {
    test.slow();
    await lab.open('chat', { section: 'Typing while a reply streams', pause: 80 });
    const scope = await startTypingCase(page, cell);
    const log = scope.locator('.ui-chat-transcript__log');
    // Reach the bottom as a reader does, then type.
    const box = await boxOf(log);
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    // Each wheel takes effect before the next, so the last one is the reader's.
    await page.mouse.wheel(0, -60);
    await expect.poll(() => distanceToBottom(scope)).toBeGreaterThan(1);
    // A virtualized history can grow as rows are measured, so keep scrolling until the bottom.
    await expect
      .poll(async () => {
        await page.mouse.wheel(0, 4000);
        return distanceToBottom(scope);
      })
      .toBeLessThanOrEqual(1);
    await composer(scope).click();
    await typeDraft(page);
    await expect(scope.locator('.ui-chat__status')).toHaveCount(0, { timeout: 20_000 });
    // The keeper follows the reply's last rows once they are measured, a frame after they commit.
    await expect.poll(() => distanceToBottom(scope)).toBeLessThanOrEqual(1);
    await expect(composer(scope)).toBeFocused();
    await expect(composer(scope)).toContainText('and a third, long enough to wrap');
  });
}

test("UIC-CHAT-TRANSCRIPT-1.2 keeps the reader's place while they type scrolled away", async ({
  page,
  lab,
}) => {
  test.slow();
  await lab.open('chat', { section: 'Typing while a reply streams', pause: 80 });
  const scope = await startTypingCase(page, 'scrollMode=follow history=plain');
  const log = scope.locator('.ui-chat-transcript__log');
  const box = await boxOf(log);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, -150);
  await expect.poll(() => distanceToBottom(scope)).toBeGreaterThan(100);
  // The first message in view, and how far below the transcript's top it sits.
  const place = () =>
    log.evaluate((node) => {
      const top = node.getBoundingClientRect().top;
      const article = [...node.querySelectorAll('article')].find(
        (item) => item.getBoundingClientRect().bottom > top,
      );
      return { id: article?.id, offset: (article?.getBoundingClientRect().top ?? 0) - top };
    });
  const before = await place();
  await composer(scope).click();
  await typeDraft(page);
  await expect(scope.locator('.ui-chat__status')).toHaveCount(0, { timeout: 20_000 });
  const after = await place();
  expect(after.id).toBe(before.id);
  expect(Math.abs(after.offset - before.offset)).toBeLessThanOrEqual(1);
  expect(await distanceToBottom(scope)).toBeGreaterThan(100);
  await expect(composer(scope)).toBeFocused();
});

test.describe('Chat lab', () => {
  test('UIC-CHAT-1.7 follows the keyboard model from the composer to a message and back', async ({
    page,
    lab,
  }) => {
    await lab.open('chat', { section: 'Between two people' });
    const pair = labSection(page, 'Between two people');
    await composer(pair).click();
    await page.keyboard.press('Shift+Tab');
    await expect(message(pair, 'pair-4')).toBeFocused();
    await page.keyboard.press('ArrowUp');
    await expect(message(pair, 'pair-3')).toBeFocused();
    await page.keyboard.press('Home');
    await expect(message(pair, 'pair-1')).toBeFocused();
    await page.keyboard.press('End');
    await expect(message(pair, 'pair-4')).toBeFocused();
    await page.keyboard.press('Enter');
    // The actions bar sits in the bubble, so it comes first and the footer's Retry last.
    await expect(message(pair, 'pair-4').getByRole('button', { name: 'Copy' })).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(message(pair, 'pair-4').getByRole('button', { name: 'Retry' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(message(pair, 'pair-4')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(composer(pair)).toBeFocused();
  });

  test('UIC-CHAT-4.2 UIC-CHAT-3.4 streams a reply with its status, queues a follow-up and stops', async ({
    page,
    lab,
  }) => {
    await lab.open('chat', { section: 'Assistant, live' });
    const assistant = await ask(page, undefined, 'Plan a weekend in Lisbon');
    await expect(assistant.locator('.ui-chat__status')).toHaveText(/…$/);
    await expect(assistant.locator('.ui-chat-header__status')).toHaveText(/…$/);
    await page.keyboard.type('And the budget?');
    await page.keyboard.press('Enter');
    const queue = assistant.getByRole('list', { name: '1 queued message' });
    await expect(queue).toContainText('And the budget?');
    await expect(lastReply(assistant).getByText('Two days in Lisbon')).toBeVisible();
    await assistant.getByRole('button', { name: 'Stop' }).click();
    const reply = assistant.locator('article[data-status="cancelled"]');
    await expect(reply.locator('.ui-chat-message__stopped')).toHaveText('Stopped');
    await expect(reply).toContainText('Two days in Lisbon');
    await expect(assistant.locator('.ui-chat__status')).toHaveCount(0);
    await assistant.getByRole('button', { name: 'Remove queued message 1' }).click();
    await expect(assistant.locator('.ui-chat__queue')).toHaveCount(0);
    await expect(composer(assistant)).toBeFocused();
  });

  test('UIC-CHAT-3.4 UIC-CHAT-12.5 UIC-CHAT-12.9 UIC-SHORTCUT-3.3 queues on Enter, edits the newest queued message on Up and steers on Ctrl+Enter', async ({
    page,
    lab,
  }) => {
    await lab.open('chat', { section: 'Shortcuts and queue', pause: 160 });
    const demo = labSection(page, 'Shortcuts and queue');
    const state = demo.locator('[data-lab-output="queue-state"]');
    await expect(demo.getByRole('group', { name: 'Composer keys' })).toBeVisible();
    await composer(demo).click();
    await page.keyboard.type('Pick a museum');
    await page.keyboard.press('Enter');
    await expect(state).toHaveText('running');
    await expect(demo.getByText('steer now', { exact: true })).toBeVisible();
    await demo.getByRole('button', { name: 'Paste a sample image' }).click();
    await expect(
      demo.locator('.ui-chat__composer .ui-attachment[data-status="complete"]'),
    ).toHaveCount(1);
    await composer(demo).click();
    await page.keyboard.type('And a café');
    await page.keyboard.press('Enter');
    const queue = demo.getByRole('list', { name: '1 queued message' });
    await expect(queue).toContainText('And a café');
    await expect(queue.locator('.ui-chat__queue-attachments [data-kind="image"]')).toHaveCount(1);
    await page.keyboard.press('ArrowUp');
    await expect(demo.locator('.ui-chat__queue-item[data-editing]')).toHaveCount(1);
    await page.keyboard.type(' nearby');
    await page.keyboard.press('Enter');
    await expect(demo.locator('.ui-chat__queue-text')).toHaveText('And a café nearby');
    await page.keyboard.type('Skip the museum');
    await page.keyboard.press('ControlOrMeta+Enter');
    // The running reply takes the steer and goes on; the queued message follows it.
    await expect(demo.locator('article', { hasText: 'Steered: Skip the museum' })).toBeVisible();
    await expect(demo.locator('article[data-status="cancelled"]')).toHaveCount(0);
    await expect(
      demo.locator('article', { hasText: 'Noted: And a café nearby with harbour.svg' }),
    ).toBeVisible();
    await expect(demo.locator('[data-lab-output="queue-count"]')).toHaveText('0');
    await expect(state).toHaveText('idle');
  });

  test('UIC-CHAT-3.4 UIC-CHAT-12.9 steers with a queued message and ends an edit whose message is removed', async ({
    page,
    lab,
  }) => {
    await lab.open('chat', { section: 'Shortcuts and queue', pause: 160 });
    const demo = labSection(page, 'Shortcuts and queue');
    await composer(demo).click();
    for (const text of ['Pick a museum', 'And a café', 'And a park']) {
      await page.keyboard.type(text);
      await page.keyboard.press('Enter');
    }
    await expect(demo.getByRole('list', { name: '2 queued messages' })).toBeVisible();
    await demo.getByRole('button', { name: 'Actions for queued message 1' }).click();
    await page.getByRole('menuitem', { name: 'Edit queued message 1' }).click();
    await expect(demo.locator('.ui-chat__banner')).toHaveText('Editing a queued message');
    await page.keyboard.type(' nearby');
    await demo.getByRole('button', { name: 'Remove queued message 1' }).click();
    await expect(demo.locator('.ui-chat__banner')).toHaveCount(0);
    await demo.getByRole('button', { name: 'Steer with queued message 1' }).click();
    // The running reply takes the steer and goes on: nothing is cancelled.
    await expect(demo.locator('article', { hasText: 'Steered: And a park' })).toBeVisible();
    await expect(demo.locator('article[data-status="cancelled"]')).toHaveCount(0);
    await expect(demo.locator('[data-lab-output="queue-count"]')).toHaveText('0');
    await expect(composer(demo)).toBeFocused();
  });

  test('UIC-CHAT-3.4 UIC-CHAT-12.5 holds a queued message while it is edited and sends the saved text', async ({
    page,
    lab,
  }) => {
    await lab.open('chat', { section: 'Shortcuts and queue', pause: 60 });
    const demo = labSection(page, 'Shortcuts and queue');
    const state = demo.locator('[data-lab-output="queue-state"]');
    await composer(demo).click();
    for (const text of ['Pick a museum', 'And a café']) {
      await page.keyboard.type(text);
      await page.keyboard.press('Enter');
    }
    await demo.getByRole('button', { name: 'Actions for queued message 1' }).click();
    await page.getByRole('menuitem', { name: 'Edit queued message 1' }).click();
    await page.keyboard.type(' nearby');
    await expect(state).toHaveText('idle', { timeout: 30_000 });
    await expect(demo.locator('[data-lab-output="queue-count"]')).toHaveText('1');
    await expect(demo.getByRole('button', { name: /^Steer/ })).toHaveCount(0);
    await page.keyboard.press('Enter');
    await expect(demo.locator('article', { hasText: 'Noted: And a café nearby' })).toBeVisible();
    await expect(demo.locator('[data-lab-output="queue-count"]')).toHaveText('0');
  });

  test('UIC-CHAT-3.4 UIC-CHAT-12.5 sends a message reordered ahead of a held edit', async ({
    page,
    lab,
  }) => {
    await lab.open('chat', { section: 'Shortcuts and queue', pause: 60 });
    const demo = labSection(page, 'Shortcuts and queue');
    await composer(demo).click();
    for (const text of ['Pick a museum', 'And a café', 'And a park']) {
      await page.keyboard.type(text);
      await page.keyboard.press('Enter');
    }
    await demo.getByRole('button', { name: 'Actions for queued message 1' }).click();
    await page.getByRole('menuitem', { name: 'Edit queued message 1' }).click();
    const state = demo.locator('[data-lab-output="queue-state"]');
    await expect(state).toHaveText('idle', { timeout: 30_000 });
    const rows = demo.locator('.ui-chat__queue-item');
    await expect(rows).toHaveCount(2);
    await demo.getByRole('button', { name: 'Reorder queued message 2' }).focus();
    await page.keyboard.press('Enter');
    await expect(rows.nth(1)).toHaveAttribute('data-dragging', 'true');
    await expect(rows.first()).toHaveAttribute('data-drop-position', 'before');
    await page.keyboard.press('Enter');
    await expect(demo.getByRole('article').filter({ hasText: 'And a park' }).first()).toBeVisible();
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toHaveAttribute('data-editing', 'true');
    await expect(rows.first()).toContainText('And a café');
  });

  test('UIC-CHAT-3.1 UIC-MESSAGE-COMPOSER-3.10 sends on Enter while idle and queues on Ctrl+Enter while a reply runs', async ({
    page,
    lab,
  }) => {
    await lab.open('chat', { section: 'Shortcuts and queue', pause: 60 });
    const demo = labSection(page, 'Shortcuts and queue');
    await demo.locator('label', { hasText: 'Ctrl+Enter while a reply runs' }).click();
    await composer(demo).click();
    await page.keyboard.type('Pick a museum');
    await page.keyboard.press('Enter');
    await expect(demo.locator('[data-lab-output="queue-state"]')).toHaveText('running');
    await page.keyboard.type('Two');
    await page.keyboard.press('Enter');
    await page.keyboard.type('lines');
    await expect(demo.locator('.ui-chat__queue')).toHaveCount(0);
    await page.keyboard.press('ControlOrMeta+Enter');
    await expect(demo.locator('.ui-chat__queue-text')).toHaveText(/Two\s*lines/);
  });

  test('UIC-CHAT-4.1 UIC-CHAT-4.2 shows the assistant thinking inside its reply until the text streams in', async ({
    page,
    lab,
  }) => {
    await lab.open('chat', { section: 'Thinking' });
    const thinking = labSection(page, 'Thinking');
    const cell = (state: string) => matrixCell(thinking, `state=${state}`);
    for (const [state, text] of [
      ['before any part', 'Thinking…'],
      ['custom text', 'Pondering…'],
      ['custom icon', 'Pondering…'],
      ['status text', 'Checking opening hours…'],
      ['reasoning', 'Thinking…'],
    ] as const) {
      const line = lastReply(cell(state)).locator('.ui-chat__status');
      await expect(line.locator('.ui-chat-status-line__text')).toHaveText(text);
    }
    await expect(
      lastReply(cell('custom icon')).locator('.ui-chat-status-line__icon svg'),
    ).toBeVisible();
    await expect(
      lastReply(cell('custom icon')).locator('.ui-chat-status-line__spinner'),
    ).toHaveCount(0);
    await expect(cell('writing').locator('.ui-chat__status')).toHaveCount(0);
    await expect(cell('before any part').locator('.ui-chat__typing')).toHaveAttribute(
      'data-empty',
      'true',
    );
  });

  test('UIC-CHAT-4.2 UIC-CHAT-1.5 builds a summary style and an icon style of thinking', async ({
    page,
    lab,
  }) => {
    await lab.open('chat', { section: 'Thinking styles' });
    const styles = labSection(page, 'Thinking styles');
    const cell = (style: string, phase: string) =>
      matrixCell(styles, `style=${style} phase=${phase}`);
    const line = (style: string, phase: string) => cell(style, phase).locator('.ui-chat__status');
    await expect(line('summary', 'waiting').locator('.ui-chat-status-line__text')).toHaveText(
      'Thinking…',
    );
    await expect(line('summary', 'reasoning')).toHaveCount(0);
    const reasoning = cell('summary', 'reasoning').getByRole('button', {
      name: 'Weighing opening hours',
    });
    await expect(reasoning).toHaveAttribute('aria-expanded', 'false');
    await expect(reasoning.locator('.ui-chat-reasoning__label')).toHaveCSS(
      'animation-name',
      /shimmer/,
    );
    await expect(line('summary', 'writing')).toHaveCount(0);
    await expect(line('icon', 'reasoning')).toHaveAttribute('data-activity', 'thinking');
    await expect(line('icon', 'writing')).toHaveAttribute('data-activity', 'writing');
    await expect(line('icon', 'writing').locator('.ui-chat-status-line__icon svg')).toBeVisible();
    await expect(line('icon', 'writing').locator('.ui-chat-status-line__text')).toHaveCount(0);
    await expect(line('icon', 'done')).toHaveCount(0);
    const replay = page.locator('[data-lab-demo="thinking-icon"]');
    await replay.getByRole('button', { name: 'Play icon style' }).click();
    await expect(replay).toContainText('Phase: done', { timeout: 15_000 });
    await expect(replay.locator('.ui-chat__status')).toHaveCount(0);
    await lab.expectAccessible('[data-lab-section="Thinking styles"]');
  });

  test('UIC-CHAT-1.5 streams a reply without drawing earlier messages again', async ({
    page,
    lab,
  }) => {
    await lab.open('chat', { section: 'Inline options' });
    const demo = page.locator('[data-lab-demo="inline-options"]');
    await expect(demo.locator('article[data-message-id="inline-2"]')).toContainText('Hill castle');
    await demo.getByRole('button', { name: 'Stream a reply' }).click();
    await expect(demo).toContainText('Streaming');
    await expect(demo.locator('.ui-chat-status-line__icon circle')).toBeVisible();
    await expect(demo).toContainText('Done', { timeout: 15_000 });
    await expect(demo.locator('article[data-message-id="inline-4"]')).toContainText(
      'beats the crowds.',
    );
    await expect(demo).toContainText('Saved place drawn again: 0');
    await lab.expectAccessible('[data-lab-section="Inline options"]');
  });

  test('UIC-CHAT-1.5 streams steps, a cited answer and its sources to the end', async ({
    page,
    lab,
  }) => {
    await lab.open('chat', { section: 'Assistant, live', pause: 8 });
    const assistant = await ask(page, undefined, 'Plan a weekend');
    // The full answer streams for several seconds, longer on a busy runner: wait for it to end
    // before reading the last complete message, which until then is an earlier one.
    const stop = assistant.getByRole('button', { name: 'Stop' });
    await expect(stop).toBeVisible();
    await expect(stop).toBeHidden({ timeout: 60_000 });
    const reply = assistant.locator('article[data-status="complete"]').last();
    await expect(reply.getByRole('button', { name: 'Fetched a page, ran a search' })).toBeVisible();
    await expect(
      reply.getByRole('link', { name: 'Source 1: Lisbon weather in spring' }),
    ).toBeVisible();
    await expect(reply.getByRole('table')).toBeVisible();
    await expect(reply.locator('.ui-code-block')).toBeVisible();
    await rateAndCopy(page, reply);
  });

  test('UIC-CHAT-1.1 UIC-CHAT-16.1 opens earlier agent conversations and keeps a reply running behind another', async ({
    page,
    lab,
  }) => {
    await lab.open('chat', { section: 'Assistant, live', pause: 30 });
    const assistant = labSection(page, 'Assistant, live');
    const list = assistant.getByRole('grid', { name: 'Conversations' });
    const row = (title: string) => list.getByRole('row', { name: new RegExp(`^${title}`) });
    await expect(assistant.locator('.ui-chat-header')).toContainText('Two days in Lisbon');
    await expect(assistant.locator('.ui-attachment[data-kind="image"]')).toHaveCount(5);
    await expect(assistant.getByRole('link', { name: /^Source 1:/ })).toBeVisible();
    await expect(
      assistant.locator('.ui-chat-tool-call', { hasText: 'Book a table for two' }),
    ).toContainText('Approved');

    await ask(page, undefined, 'Plan our Saturday');
    await row('Packing list').click();
    await expect(assistant.locator('.ui-chat-header')).toContainText('Packing list');
    await expect(assistant.locator('.ui-chat-plan')).toContainText('3 of 3 done');
    await expect(assistant.locator('.ui-text-diff')).toBeVisible();
    await expect(row('Two days in Lisbon')).toHaveAccessibleName(/Working/);
    await row('Two days in Lisbon').click();
    const reply = lastReply(assistant);
    await expect(reply).toHaveAttribute('data-status', 'complete');
    await expect(reply).toContainText('Here is how the places look.');
    await expect(reply.locator('.ui-attachment[data-kind="image"]')).toHaveCount(3);
    await expect(row('Two days in Lisbon')).not.toHaveAccessibleName(/Working/);

    // The header's New chat, which ends the header (UIC-CHAT-5.4), opens one as the list's does.
    await assistant.locator('.ui-chat-header').getByRole('button', { name: 'New chat' }).click();
    await assistant.getByRole('button', { name: 'Find a quiet beach' }).click();
    await expect(row('Find a quiet beach')).toBeVisible();
    await expect(assistant.locator('.ui-chat-header')).toContainText('Find a quiet beach');
  });

  test("UIC-MESSAGE-COMPOSER-5.4 UIC-MESSAGE-COMPOSER-5.6 UIC-CHAT-3.14 offers the agent app's tools, commands and sending options in the + menu", async ({
    page,
    lab,
  }) => {
    await lab.open('chat', { section: 'Assistant, live', pause: 8 });
    const assistant = labSection(page, 'Assistant, live');
    const plus = assistant.getByRole('button', { name: 'Add and more' });
    await plus.click();
    const menu = page.getByRole('menu');
    for (const title of ['Add', 'Tools', 'Commands', 'Sending']) {
      await expect(menu.getByRole('group', { name: title })).toBeVisible();
    }
    await menu.getByRole('menuitemcheckbox', { name: /^Bookings/ }).click();
    await expect(assistant.locator('[data-lab-output="tools"]')).toHaveText('web, maps, bookings');
    // A toggle leaves the menu open, so the command is chosen from the same menu.
    await expect(menu).toBeVisible();
    await page.getByRole('menuitem', { name: /^\/plan/ }).click();
    await expect(composer(assistant).locator('.ui-message-composer__pill')).toHaveText('/plan');
    await page.keyboard.type('the day');
    await page.keyboard.press('Enter');
    await expect(lastReply(assistant)).toContainText('All set: the plan is saved');
  });

  test('UIC-CHAT-3.6 sends each message with the model and effort the picker shows', async ({
    page,
    lab,
  }) => {
    await lab.open('chat', { section: ['Assistant, live', 'States'], pause: 8 });
    const assistant = labSection(page, 'Assistant, live');
    const picker = assistant.getByRole('button', { name: /^Model:/ });
    await expect(picker).toHaveAccessibleName('Model: Balanced, Medium effort');
    await picker.click();
    await page.getByRole('menuitemradio', { name: /^Deep/ }).click();
    await expect(picker).toHaveAccessibleName('Model: Deep, Medium effort');
    // An assistant chat's picker opens the efforts and the More models from their own items.
    await picker.click();
    const efforts = await openSubmenu(page, 'Effort Medium');
    await efforts.getByRole('menuitemradio', { name: /^High/ }).click();
    await expect(picker).toHaveAccessibleName('Model: Deep, High effort');
    await ask(page, 'ferry', 'Ferry times?');
    await expect(lastReply(assistant)).toContainText('Sent to Deep, high effort.');
    await picker.click();
    const more = await openSubmenu(page, 'More models');
    await more.getByRole('menuitemradio', { name: /^Classic/ }).click();
    await expect(picker).toHaveAccessibleName('Model: Classic');
    await assistant.getByRole('button', { name: 'Retry' }).click();
    await expect(lastReply(assistant)).toContainText('Sent to Classic.');
    await expect(lastReply(assistant)).toContainText('ferries cross every 20 minutes');
    const disabled = labSection(page, 'States').locator(cellSelector('state=disabled'));
    await expect(disabled.getByRole('button', { name: /^Model:/ })).toBeDisabled();
  });

  test('UIC-CHAT-3.17 UIC-CHAT-12.17 shows what the session used from the + menu', async ({
    page,
    lab,
  }) => {
    await lab.open('chat', { section: 'Assistant, live', pause: 8 });
    const assistant = labSection(page, 'Assistant, live');
    const add = assistant.getByRole('button', { name: 'Add and more' });
    const openInfo = async () => {
      await add.click();
      await page.getByRole('menuitem', { name: 'Session info' }).click();
    };
    const row = (label: string) =>
      page
        .getByRole('dialog', { name: 'Session info' })
        .locator('.ui-description-list__row', { has: page.getByText(label, { exact: true }) })
        .locator('dd');
    await openInfo();
    await expect(page.getByRole('dialog', { name: 'Session info' })).toBeFocused();
    await expect(row('Provider')).toHaveText('Sample Cloud');
    await expect(row('Model')).toHaveText('Balanced');
    await expect(row('Model work time')).toHaveText('1 min 14 s');
    await expect(row('Input tokens')).toHaveText('18,420');
    await expect(row('Thinking tokens')).toHaveText('2,310');
    await expect(row('Output tokens')).toHaveText('3,965');
    await lab.expectAccessible('.ui-chat__session-info-panel');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: 'Session info' })).toBeHidden();
    await expect(add).toBeFocused();
    const picker = assistant.getByRole('button', { name: /^Model:/ });
    await picker.click();
    await page.getByRole('menuitemradio', { name: /^Deep/ }).click();
    await ask(page, 'ferry', 'Ferry times?');
    await expect(assistant.getByRole('button', { name: 'Retry' })).toBeVisible();
    await openInfo();
    await expect(row('Model')).toHaveText('Balanced and Deep');
    await expect(row('Input tokens')).not.toHaveText('18,420');
    await expect(row('Output tokens')).not.toHaveText('3,965');
  });

  test('UIC-CHAT-1.4 approves a booking awaited in the stream by keyboard', async ({
    page,
    lab,
  }) => {
    await lab.open('chat', { section: 'Assistant, live', pause: 8 });
    const assistant = await ask(page, 'book', 'Book dinner');
    const approve = assistant.getByRole('button', { name: 'Approve' });
    await expect(approve).toBeVisible();
    const reply = assistant.locator('article').last();
    await expect(reply).not.toHaveAttribute('aria-busy');
    await page.keyboard.press('Shift+Tab');
    await expect(reply).toBeFocused();
    await page.keyboard.press('Enter');
    while (!(await approve.evaluate((button) => button === document.activeElement))) {
      await page.keyboard.press('Tab');
    }
    await lab.expectAccessible('[data-lab-section="Assistant, live"]');
    await page.keyboard.press('Enter');
    await expect(reply).toContainText('Booked: Casa do Rio, Saturday at 20:00.');
    await expect(reply.locator('.ui-chat-tool-call__decision')).toHaveText('Approved');
  });

  test('UIC-CHAT-1.5 denies a next-turn approval with a reason, and always allows', async ({
    page,
    lab,
  }) => {
    await lab.open('chat', { section: 'Assistant, live', pause: 8 });
    const assistant = await ask(page, 'cancel', 'Tidy my bookings');
    await assistant.getByRole('button', { name: 'Deny' }).click();
    await page.keyboard.type('I still need it');
    await page.keyboard.press('Enter');
    await expect(lastReply(assistant)).toContainText('I kept the old booking.');
    await expect(lastReply(assistant).locator('.ui-chat-tool-call__decision')).toHaveText(
      'Denied: I still need it',
    );
    await ask(page, 'book', 'Book dinner');
    await assistant.getByRole('button', { name: 'Always allow in this trip' }).click();
    await expect(lastReply(assistant)).toContainText('Booked: Casa do Rio, Saturday at 20:00.');
    await expect(page.locator('[data-lab-output="allowed"]')).toHaveText('book_table');
  });

  test('UIC-CHAT-1.5 answers a card of questions with previews', async ({ page, lab }) => {
    await lab.open('chat', { section: 'Assistant, live', pause: 8 });
    const assistant = await ask(page, 'ask', 'Help me plan');
    const card = assistant.locator('.ui-chat-question');
    await card.getByText('Packed', { exact: true }).click();
    await expect(card.getByRole('radio', { name: /^Packed/ })).toBeChecked();
    await expect(card.locator('.ui-chat-question__preview')).toContainText('Fado at 21');
    await card.getByRole('button', { name: 'Next' }).click();
    await card.getByText('Seafood', { exact: true }).click();
    await expect(card.getByRole('checkbox', { name: /^Seafood/ })).toBeChecked();
    await card.getByRole('button', { name: 'Next' }).click();
    await card.getByRole('textbox').fill('One of us is vegetarian');
    await card.getByRole('button', { name: 'Submit' }).click();
    await expect(lastReply(assistant)).toContainText(
      'Noted: packed, seafood, One of us is vegetarian.',
    );
    await expect(card).toHaveAttribute('data-status', 'answered');
  });

  test('UIC-CHAT-1.4 retries a reply that failed, and runs a plan with a diff and a terminal block', async ({
    page,
    lab,
  }) => {
    await lab.open('chat', { section: 'Assistant, live', pause: 8 });
    const assistant = await ask(page, 'ferry', 'Ferry times?');
    // The transcript announces the failure once; the message's own text is no alert.
    const failure = 'The timetable service is busy. Try again.';
    await expect(assistant.locator('.ui-chat-message__error')).toContainText(failure);
    await expect(assistant.locator('.ui-chat-transcript__announcer')).toHaveText(failure);
    await assistant.getByRole('button', { name: 'Retry' }).click();
    await expect(lastReply(assistant)).toContainText('ferries cross every 20 minutes');
    await ask(page, 'plan', 'Save the plan');
    await expect(assistant.getByText('4 of 4 done')).toBeVisible();
    await expect(assistant.locator('.ui-text-diff')).toBeVisible();
    await expect(assistant.locator('.ui-code-block[data-variant="terminal"]')).toBeVisible();
    await expect(assistant.locator('[data-lab-custom="weather-card"]')).toContainText('Lisbon');
  });

  test('UIC-CHAT-2.3 UIC-CHAT-12.8 lets the agent react to the reader and take its reaction back', async ({
    page,
    lab,
  }) => {
    await lab.open('chat', { section: 'Assistant, live', pause: 30 });
    const assistant = labSection(page, 'Assistant, live');
    const photos = assistant.locator('article', { hasText: 'Here is what we loved last time' });
    await expect(
      photos.getByRole('button', { name: '😍 1, reacted by Trip planner' }),
    ).toBeVisible();

    await ask(page, 'summarize', 'Thanks, in short please');
    const thanked = assistant.locator('article', { hasText: 'Thanks, in short please' });
    const working = thanked.getByRole('button', { name: '👀 1, reacted by Trip planner' });
    await expect(working).toBeVisible();
    await expect(working).toHaveAttribute('aria-pressed', 'false');
    await expect(lastReply(assistant)).toHaveAttribute('data-status', 'complete');
    await expect(thanked.locator('.ui-reaction-bar__reaction')).toHaveAccessibleName(
      '❤️ 1, reacted by Trip planner',
    );

    await ask(page, 'ferry', 'Ferry times?');
    await expect(lastReply(assistant).locator('.ui-chat-message__error')).toBeVisible();
    const failed = assistant.locator('article', { hasText: 'Ferry times?' });
    await expect(failed.locator('.ui-reaction-bar__reaction')).toHaveCount(0);
  });

  test('UIC-CHAT-3.3 UIC-CHAT-3.5 recalls a prompt with Up and uploads a file that fails once', async ({
    page,
    lab,
  }) => {
    await lab.open('chat', { section: 'Assistant, live' });
    const assistant = labSection(page, 'Assistant, live');
    await composer(assistant).click();
    await page.keyboard.press('ArrowUp');
    await expect(composer(assistant)).toHaveText('Yes please, for two at eight.');
    const chooser = page.waitForEvent('filechooser');
    await attachFromMenu(page, assistant);
    const file = { name: 'broken-map.png', mimeType: 'image/png', buffer: Buffer.from('png') };
    await (await chooser).setFiles(file);
    const files = assistant
      .locator('.ui-chat__composer')
      .getByRole('list', { name: 'Attachments' });
    await expect(files.getByRole('alert')).toContainText('did not arrive');
    await files.getByRole('button', { name: 'Retry' }).click();
    await expect(files.locator('.ui-attachment[data-status="complete"]')).toBeVisible();

    const refused = page.waitForEvent('filechooser');
    await attachFromMenu(page, assistant);
    await (
      await refused
    ).setFiles([
      { name: 'huge-photo.png', mimeType: 'image/png', buffer: Buffer.from('png') },
      { name: 'route.txt', mimeType: 'text/plain', buffer: Buffer.from('txt') },
    ]);
    await expect(files.getByRole('alert')).toContainText('huge-photo.png is too large');
    await expect(files.locator('.ui-attachment[data-status="complete"]')).toHaveCount(2);
    await files.getByRole('button', { name: 'Retry' }).click();
    await expect(files.locator('.ui-attachment[data-status="complete"]')).toHaveCount(3);
  });

  test('UIC-MESSAGE-COMPOSER-1.5 UIC-CHAT-3.5 keeps the files waiting to be sent on one row', async ({
    page,
    lab,
  }) => {
    await lab.open('chat', { section: 'Assistant, live' });
    const assistant = labSection(page, 'Assistant, live');
    const chooser = page.waitForEvent('filechooser');
    await attachFromMenu(page, assistant);
    const names = ['Connector drawing, side view.txt', 'Pinout notes.txt', 'Cable list.txt'];
    await (
      await chooser
    ).setFiles(
      [...names, ...names.map((name) => `Copy of ${name}`)].map((name) => ({
        name,
        mimeType: 'text/plain',
        buffer: Buffer.from('txt'),
      })),
    );
    const row = assistant.locator('.ui-chat__composer .ui-message-composer__attachments');
    const chips = row.locator('.ui-attachment[data-status="complete"]');
    await expect(chips).toHaveCount(6);
    const boxes = await Promise.all((await chips.all()).map((chip) => boxOf(chip)));
    for (const box of boxes) {
      expect(box.y).toBe(boxes[0]?.y);
      expect(box.width).toBeGreaterThanOrEqual(180);
      expect(box.width).toBeLessThanOrEqual(220);
    }
    // Six chips at 180px or more are wider than the composer: the row scrolls instead of wrapping.
    const overflow = await row.evaluate((element) => element.scrollWidth - element.clientWidth);
    expect(overflow).toBeGreaterThan(0);
    await chips.last().locator('.ui-attachment__remove').focus();
    await expect.poll(() => row.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0);
  });

  test('UIC-CHAT-2.4 UIC-CHAT-2.5 replies with a quote and edits it between two people', async ({
    page,
    lab,
  }) => {
    await lab.open('chat', { section: 'Between two people' });
    const pair = labSection(page, 'Between two people');
    await message(pair, 'pair-3').hover();
    await message(pair, 'pair-3').getByRole('button', { name: 'Reply' }).click();
    await expect(pair.locator('.ui-chat__banner')).toContainText('Replying to');
    await expect(composer(pair)).toBeFocused();
    await lab.expectAccessible('[data-lab-section="Between two people"]');
    await page.keyboard.type('Great, thanks!');
    await page.keyboard.press('Enter');
    const reply = pair.locator('article', { hasText: 'Great, thanks!' });
    await expect(reply.getByRole('button', { name: /^Quote from Ana Lopez/ })).toBeVisible();
    await expect(reply).toHaveAttribute('data-delivery', 'read', { timeout: 15_000 });
    await expect(lastReply(pair)).toContainText('Sounds good!');
    await composer(pair).click();
    await page.keyboard.press('ArrowUp');
    await expect(pair.locator('.ui-chat__banner')).toHaveText('Editing your message');
    await page.keyboard.type(' See you!');
    await page.keyboard.press('Enter');
    await expect(reply).toContainText('Great, thanks! See you!');
    await expect(reply.locator('.ui-chat-message__edited')).toHaveText('Edited');
  });

  test('UIC-CHAT-2.5 starts a new edit for another message with the same words', async ({
    page,
    lab,
  }) => {
    await lab.open('chat', { section: 'Between two people' });
    const pair = labSection(page, 'Between two people');
    await message(pair, 'pair-1b').hover();
    await message(pair, 'pair-1b').getByRole('button', { name: 'Edit' }).click();
    await expect(composer(pair)).toBeFocused();
    await page.keyboard.type(' (first copy)');
    await expect(composer(pair)).toHaveText('Yes! 9 at the main gate? (first copy)');
    // Centered, the message's Edit button sits clear of the sticky lab chrome and of the footer of
    // the message above, either of which can otherwise take the click.
    await message(pair, 'pair-2').evaluate((node) => node.scrollIntoView({ block: 'center' }));
    await message(pair, 'pair-2').hover();
    await message(pair, 'pair-2').getByRole('button', { name: 'Edit' }).click();
    await expect(composer(pair)).toHaveText('Yes! 9 at the main gate?');
    await page.keyboard.press('Escape');
    await expect(pair.locator('.ui-chat__banner')).toHaveCount(0);
  });

  test('UIC-CHAT-2.5 UIC-CHAT-3.7 keeps words added while an edit is saved', async ({
    page,
    lab,
  }) => {
    await lab.open('chat', { section: 'Between two people' });
    const pair = labSection(page, 'Between two people');
    await message(pair, 'pair-2').hover();
    await message(pair, 'pair-2').getByRole('button', { name: 'Edit' }).click();
    await expect(composer(pair)).toBeFocused();
    await page.keyboard.type(' Or 10?');
    await page.keyboard.press('Enter');
    await page.keyboard.type(' Either works.');
    await expect(message(pair, 'pair-2')).toContainText('Yes! 9 at the main gate? Or 10?');
    await expect(pair.locator('.ui-chat__banner')).toHaveText('Editing your message');
    await expect(composer(pair)).toHaveText('Yes! 9 at the main gate? Or 10? Either works.');
    await page.keyboard.press('Enter');
    await expect(message(pair, 'pair-2')).toContainText('Or 10? Either works.');
    await expect(pair.locator('.ui-chat__banner')).toHaveCount(0);
  });

  test('UIC-CHAT-2.4 ends a reply whose message is deleted and keeps its words', async ({
    page,
    lab,
  }) => {
    await lab.open('chat', { section: 'Between two people' });
    const pair = labSection(page, 'Between two people');
    await message(pair, 'pair-1b').hover();
    await message(pair, 'pair-1b').getByRole('button', { name: 'Reply' }).click();
    await expect(composer(pair)).toBeFocused();
    await page.keyboard.type('Never mind');
    await expect(pair.locator('.ui-chat__banner')).toContainText('Replying to');
    await message(pair, 'pair-1b').hover();
    await message(pair, 'pair-1b').getByRole('button', { name: 'Delete' }).click();
    await page
      .getByRole('alertdialog', { name: 'Delete message?' })
      .getByRole('button', { name: 'Delete' })
      .click();
    await expect(pair.locator('.ui-chat__banner')).toHaveCount(0);
    await expect(composer(pair)).toHaveText('Never mind');
  });

  test('UIC-CHAT-3.1 keeps the draft of a conversation across a reload', async ({ page, lab }) => {
    await lab.open('chat', { section: 'Between two people' });
    const pair = labSection(page, 'Between two people');
    await composer(pair).click();
    await page.keyboard.type('Half a thought');
    await page.reload();
    await waitForLab(page);
    await expect(composer(labSection(page, 'Between two people'))).toHaveText('Half a thought');
  });

  test('UIC-CHAT-1.6 UIC-CHAT-5.1 lays out days, unread and receipts, and loads older history', async ({
    page,
    lab,
  }) => {
    await lab.open('chat', { section: 'Group conversation' });
    const team = labSection(page, 'Group conversation');
    await expect(team.getByRole('heading', { name: 'Hiking group' })).toBeVisible();
    await expect(team.locator('.ui-chat-transcript__unread')).toContainText('6 unread');
    await expect(team.getByRole('group', { name: 'Seen by Ana Lopez and Mia Chen' })).toBeVisible();
    await expect(page.locator('[data-lab-output="team-read"]')).toHaveText('Read up to team-14');
    await team.getByRole('button', { name: 'Jump' }).click();
    await expect(message(team, 'team-9')).toBeFocused();
    // The divider sits above the first unread message, which Jump brings into view.
    await expect(team.locator('.ui-chat-unread-divider')).toHaveText('New messages');
    await message(team, 'team-10')
      .getByRole('button', { name: /^Quote from Mia Chen/ })
      .click();
    await expect(message(team, 'team-4')).toHaveAttribute('data-highlighted', 'true');
    await page.keyboard.press('Home');
    await expect(message(team, 'team-older-3')).toBeAttached({ timeout: 5000 });
    await expect(team.locator('.ui-chat-date-separator').first()).toContainText('April 17');
  });

  test('UIC-CHAT-5.3 finds a message the virtualized history has not mounted', async ({
    page,
    lab,
  }) => {
    await lab.open('chat', { section: 'Very long history' });
    const long = labSection(page, 'Very long history');
    await expect(message(long, 'long-41')).toHaveCount(0);
    await long.getByRole('button', { name: 'Search this conversation' }).click();
    const box = long.getByRole('searchbox', { name: 'Search this conversation' });
    await expect(box).toBeFocused();
    await page.keyboard.type('lighthouse');
    await expect(long.locator('.ui-find-bar__status')).toHaveText('1 of 1');
    await expect(message(long, 'long-41')).toHaveAttribute('data-highlighted', 'true');
    await expect(message(long, 'long-41')).toBeInViewport();
    await expect(message(long, 'long-41').locator('mark')).toHaveText('lighthouse');
    await expect(box).toBeFocused();
    await lab.expectAccessible('[data-lab-section="Very long history"]');
    await page.keyboard.press('Escape');
    await expect(message(long, 'long-41')).toBeFocused();
  });

  test('UIC-CHAT-5.2 UIC-CHAT-5.3 shows the header, switches conversations and searches one', async ({
    page,
    lab,
  }) => {
    await lab.open('chat', { section: 'Header, search and conversation list' });
    const chrome = labSection(page, 'Header, search and conversation list');
    await chrome.getByRole('row', { name: /^Ana Lopez/ }).click();
    await expect(chrome.getByRole('heading', { name: 'Ana Lopez' })).toBeVisible();
    await expect(chrome.getByRole('img', { name: 'Ana Lopez, Active' }).last()).toBeVisible();
    await chrome.getByRole('button', { name: 'Search this conversation' }).click();
    await page.keyboard.type('boat');
    await expect(chrome.locator('mark')).toHaveText('boat');
    await chrome.getByRole('button', { name: 'Close' }).click();
    await chrome.getByRole('row', { name: /^Weekend team/ }).click();
    await chrome
      .locator('.ui-chat-header')
      .getByRole('button', { name: /Ana Lopez/ })
      .click();
    await expect(page.getByRole('dialog')).toContainText('Away');
  });

  test('UIC-CHAT-1.2 opens in a drawer and from a floating launcher', async ({ page, lab }) => {
    await lab.open('chat', { section: 'Surfaces' });
    const surfaces = labSection(page, 'Surfaces');
    await surfaces.getByRole('button', { name: 'Open the trip planner' }).click();
    const drawer = page.getByRole('dialog', { name: 'Trip planner' });
    await expect(drawer.getByText('Ask about trains, weather or where to eat.')).toBeVisible();
    await expect(page.locator('[data-lab-surface="drawer"]')).not.toHaveAttribute('data-entering');
    await lab.expectAccessible('[data-lab-surface="drawer"]');
    await page.keyboard.press('Escape');
    await surfaces.getByRole('button', { name: 'Chat with the trip planner' }).click();
    const popover = page.getByRole('dialog', { name: 'Trip planner' });
    await expect(popover.getByRole('textbox', { name: 'Message' })).toBeVisible();
    await lab.expectAccessible('[data-lab-surface="popover"]');
  });

  test('UIC-CHAT-1.7 embeds the transcript in a tab panel in both themes', async ({
    page,
    lab,
  }) => {
    for (const theme of ['light', 'dark']) {
      await lab.open('chat', { theme, section: 'Surfaces' });
      const tab = page.locator('[data-lab-demo="tab"]');
      const transcript = tab.locator('.ui-chat__transcript');
      await expect(transcript).toHaveAttribute('data-presentation', 'embedded');
      expect(
        await transcript.evaluate((node) => {
          const style = getComputedStyle(node);
          return [style.borderTopWidth, style.backgroundColor];
        }),
      ).toEqual(['0px', 'rgba(0, 0, 0, 0)']);
      await expect(tab.getByText('Ask about trains, weather or where to eat.')).toBeVisible();
    }
  });

  test('UIC-CHAT-1.7 UIC-DOCK-PANEL-2.3 keeps a docked chat draft across collapse', async ({
    page,
    lab,
  }) => {
    await lab.open('chat', { section: 'Surfaces' });
    const panel = page.getByRole('region', { name: 'Trip tools' });
    const pane = panel.getByRole('tabpanel', { name: 'Trip planner' });
    const draft = composer(pane);
    await expect(pane.locator('.ui-chat__transcript')).toHaveAttribute(
      'data-presentation',
      'embedded',
    );
    await draft.fill('Find an early train');
    await panel.getByRole('button', { name: 'Collapse Trip tools' }).click();
    await expect(pane).toBeHidden();
    await panel.getByRole('button', { name: 'Trip planner', exact: true }).click();
    await expect(draft).toBeVisible();
    await expect(draft).toHaveText('Find an early train');
  });
});

const everything = (page: Page) => labSection(page, 'Everything in one chat');
test.describe('Chat lab, everything in one chat', () => {
  test('UIC-CHAT-1.6 UIC-CHAT-6.1 shows the team and the planner together, accessible in both themes', async ({
    page,
    lab,
  }) => {
    for (const theme of ['light', 'dark']) {
      await lab.open('chat', { section: 'Everything in one chat', theme });
      const chat = everything(page);
      await expect(chat.locator('.ui-chat-unread-divider')).toHaveText('New messages');
      await expect(message(chat, 'all-4').locator('.ui-reaction-bar')).toBeVisible();
      await expect(message(chat, 'all-7').locator('.ui-chat-message__edited')).toHaveText('Edited');
      await expect(message(chat, 'all-8')).toHaveAttribute('data-deleted', 'true');
      await expect(message(chat, 'all-10')).toHaveAttribute('data-delivery', 'failed');
      // The photos sit above the messages the chat opens on: scroll up to mount them.
      await chat
        .locator('.ui-chat-transcript .ui-scroll-region__viewport')
        .first()
        .evaluate((viewport) => viewport.scrollBy(0, -400));
      await expect(message(chat, 'all-3').locator('.ui-attachment__preview')).toHaveCount(2);
    }
  });

  test('UIC-CHAT-3.6 UIC-CHAT-3.2 sends a command to the planner, whose streamed reply names the chosen model', async ({
    page,
    lab,
  }) => {
    await lab.open('chat', { section: 'Everything in one chat', pause: 8 });
    const chat = everything(page);
    const picker = chat.getByRole('button', { name: /^Model:/ });
    await expect(picker).toHaveAccessibleName('Model: Balanced, Medium effort');
    await picker.click();
    await page.getByRole('menuitemradio', { name: /^Deep/ }).click();
    await expect(picker).toHaveAccessibleName('Model: Deep, Medium effort');
    await composer(chat).click();
    await page.keyboard.type('/summ');
    const suggestions = page.getByRole('listbox', { name: 'Suggestions' });
    await expect(suggestions.getByRole('option')).toHaveText([/^\/summarize/]);
    await page.keyboard.press('Enter');
    await page.keyboard.type('the weekend');
    await page.keyboard.press('Enter');
    const sent = chat.locator('article', { hasText: 'the weekend' });
    await expect(sent.locator('.ui-chat-parts__token')).toHaveText('/summarize');
    const reply = lastReply(chat);
    await expect(reply).toHaveAttribute('data-status', 'complete');
    await expect(reply).toContainText('Sent to Deep, medium effort.');
    await expect(reply).toContainText('You chose /summarize, so here it is in short.');
    await expect(reply.getByRole('button', { name: 'Fetched a page, ran a search' })).toBeVisible();
    await expect(reply.getByRole('table')).toBeVisible();
    await expect(
      reply.getByRole('link', { name: 'Source 1: Lisbon weather in spring' }),
    ).toBeVisible();
  });

  test('UIC-CHAT-1.4 UIC-CHAT-2.4 retries a message to the team, which Ana reads and answers, and jumps to a quote', async ({
    page,
    lab,
  }) => {
    await lab.open('chat', { section: 'Everything in one chat' });
    const chat = everything(page);
    const failed = message(chat, 'all-10');
    await failed.getByRole('button', { name: 'Retry' }).click();
    await expect(chat.locator('.ui-chat__typing')).toContainText('Ana Lopez');
    await expect(chat.locator('.ui-chat-header__status')).toContainText('Ana Lopez');
    await expect(failed).toHaveAttribute('data-delivery', 'read');
    await expect(lastReply(chat)).toContainText('On it!');
    await message(chat, 'all-12')
      .getByRole('button', { name: /^Quote from Sam Reed/ })
      .click();
    await expect(message(chat, 'all-9')).toHaveAttribute('data-highlighted', 'true');
    await expect(message(chat, 'all-9')).toBeFocused();
  });
});

test('UIC-CHAT-1.12 UIC-CHAT-2.2 keeps the header and composer available and copies without a listener', async ({
  page,
  lab,
}) => {
  await lab.open('chat', { section: 'Header, search and conversation list' });
  const demo = labSection(page, 'Header, search and conversation list');
  await demo.getByRole('button', { name: 'Check route' }).press('Enter');
  const stop = demo.getByRole('button', { name: 'Stop checking' });
  await expect(stop).toBeVisible();
  const viewport = demo.locator('.ui-chat-transcript__log > .ui-scroll-region__viewport');
  await expect(viewport).toHaveAttribute('inert', '');
  // The host's actions come before the search button (UIC-CHAT-5.1).
  await page.keyboard.press('Tab');
  await expect(demo.getByRole('button', { name: 'Search this conversation' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(stop).toBeFocused();
  await demo.getByRole('button', { name: 'Mute', exact: true }).click();
  await expect(demo.getByRole('button', { name: 'Muted', exact: true })).toBeVisible();
  await composer(demo).click();
  await page.keyboard.type('Can we walk?');
  await stop.click();
  await expect(viewport).not.toHaveAttribute('inert');
  await expect(composer(demo)).toContainText('Can we walk?');
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  const last = message(demo, 'chrome-team-3');
  await last.hover();
  await last.getByRole('button', { name: 'Copy', exact: true }).click();
  await expect(last.locator('.ui-chat-message-actions__status')).toHaveText('Copied');
});

/** Rates a finished reply with a reason and copies it, checking what the host receives. */
async function rateAndCopy(page: Page, reply: Locator) {
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  // The actions float over the reply's top corner. A reply taller than the transcript leaves them
  // at its top edge, under the page and message headers, so bring them to the middle first.
  const bad = reply.getByRole('button', { name: 'Bad response' });
  await bad.evaluate((node) => node.scrollIntoView({ block: 'center' }));
  await reply.hover();
  await bad.click();
  const feedback = page.getByRole('dialog');
  await feedback.getByRole('button', { name: 'Too long' }).click();
  await feedback.getByRole('button', { name: 'Submit' }).click();
  await expect(page.locator('[data-lab-output="assistant-log"]')).toContainText(
    'rated down Too long',
  );
  const copy = reply.getByRole('button', { name: 'Copy', exact: true });
  await copy.evaluate((node) => node.scrollIntoView({ block: 'center' }));
  await reply.hover();
  await copy.click();
  await expect(page.locator('[data-lab-output="assistant-log"]')).toContainText('copied');
}

test.describe('Chat lab: presets', () => {
  test('UIC-CHAT-1.11 UIC-CHAT-1.8 shows a standard chat without agent controls and an assistant chat without avatars or names, with its picker and + menu', async ({
    page,
    lab,
  }) => {
    await lab.open('chat', { section: 'Presets' });
    const standard = page.locator('[data-lab-demo="preset-standard"]');
    const assistant = page.locator('[data-lab-demo="preset-assistant"]');
    const plannerReply = message(standard, 'std-6');
    await expect(plannerReply).toContainText('The 2 pm boat has seats for four');
    await expect(standard.locator('.ui-chat-reasoning, .ui-chat-tool-call')).toHaveCount(0);
    await expect(standard.locator('.ui-chat-message__avatar').first()).toBeVisible();
    await expect(assistant.locator('.ui-chat-message__avatar')).toHaveCount(0);
    await expect(assistant.locator('.ui-chat-message__author')).toHaveCount(0);
    await expect(assistant.getByRole('button', { name: /^Model: / })).toBeVisible();
    await assistant.getByRole('button', { name: 'Add and more' }).click();
    const menu = page.getByRole('menu', { name: 'Add and more' });
    await expect(menu.getByRole('group', { name: 'Commands' })).toBeVisible();
    await expect(menu.getByRole('group', { name: 'Sending' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(standard.getByRole('button', { name: 'Add and more' })).toHaveCount(0);
    await expect(standard.getByRole('button', { name: /^Model: / })).toHaveCount(0);
    const docked = page.locator('[data-lab-demo="preset-assistant-docked"]');
    await expect(docked.getByRole('region', { name: 'Assistant' })).toBeVisible();
    await expect(docked.locator('.ui-chat-message__content').first()).toBeVisible();
    await expect(docked.locator('.ui-chat-message__avatar, .ui-chat-message__author')).toHaveCount(
      0,
    );
    await expect(assistant.locator('.ui-chat-tool-call').first()).toBeVisible();
    // Margins on both sides in a standard chat; the assistant's replies take the whole width.
    const articles = standard.locator('article.ui-chat-message[data-origin]');
    await expect(articles).toHaveCount(7);
    for (const article of await articles.all()) {
      await expect(article).toHaveAttribute('data-width', 'inset');
      await expect(article).toHaveCSS('max-width', '85%');
    }
    const assistantSent = assistant.locator('article.ui-chat-message[data-origin="sent"]').first();
    const assistantReply = assistant
      .locator('article.ui-chat-message[data-origin="received"]')
      .first();
    await expect(assistantSent).toHaveCSS('max-width', '85%');
    await expect(assistantReply).toHaveAttribute('data-width', 'full');
    await expect(assistantReply).toHaveCSS('max-width', 'none');

    // Ana's burst of three shows one time, on its last message; Ben's gap of 11 minutes starts a new burst.
    const timed = standard.locator('article:has(.ui-chat-message__time)');
    await expect(timed).toHaveCount(5);
    for (const id of ['std-1', 'std-2']) {
      await expect(message(standard, id).locator('.ui-chat-message__time')).toHaveCount(0);
    }
    const lastOfBurst = message(standard, 'std-3');
    const time = lastOfBurst.locator('.ui-chat-message__footer .ui-chat-message__time');
    const footer = lastOfBurst.locator('.ui-chat-message__footer');
    await page.mouse.move(0, 0);
    await expect(time).toHaveCSS('opacity', '0');
    const before = await footer.boundingBox();
    expect(before?.height).toBeGreaterThan(4);
    await lastOfBurst.locator('.ui-chat-message__content').hover();
    await expect(time).toHaveCSS('opacity', '1');
    expect((await footer.boundingBox())?.height).toBe(before?.height);
    await lab.expectAccessible('[data-lab-section="Presets"]');
  });

  test('UIC-CHAT-1.11 UIC-CHAT-5.4 heads the assistant chat with its title and buttons, without avatars, and /settings opens the AI settings', async ({
    page,
    lab,
  }) => {
    await lab.open('chat', { section: 'Presets' });
    const assistant = page.locator('[data-lab-demo="preset-assistant"]');
    const header = assistant.locator('.ui-chat-header');
    // The open chat's title heads it; the assistant preset shows no avatars.
    await expect(header.locator('.ui-avatar')).toHaveCount(0);
    await expect(header.locator('.ui-chat-header__title')).toHaveText('Add a dark mode toggle');
    const names = await header
      .locator('.ui-chat-header__actions')
      .getByRole('button')
      .evaluateAll((buttons) => buttons.map((button) => button.getAttribute('aria-label')));
    expect(names).toEqual(['Search this conversation', 'AI settings', 'Chat history', 'New chat']);
    const log = assistant.locator('[data-lab-output="preset-assistant-log"]');
    await header.getByRole('button', { name: 'AI settings' }).click();
    await expect(log).toHaveText('AI settings');
    const box = assistant.getByRole('textbox', { name: 'Message' });
    await box.click();
    await page.keyboard.type('/sett');
    await expect(page.getByRole('option', { name: /settings/ })).toBeVisible();
    await page.keyboard.press('Enter');
    await expect(log).toHaveText('AI settings · AI settings');
    await expect(box).toHaveText('');
    await expect(box).toBeFocused();
  });

  test('UIC-CHAT-5.5 searches the recent chats from the header and switches to the one picked', async ({
    page,
    lab,
  }) => {
    await lab.open('chat', { section: 'Presets' });
    const assistant = page.locator('[data-lab-demo="preset-assistant"]');
    const header = assistant.locator('.ui-chat-header');
    const log = assistant.locator('[data-lab-output="preset-assistant-log"]');
    await header.getByRole('button', { name: 'Chat history' }).click();
    const search = page.getByRole('searchbox', { name: 'Search recent chats' });
    await expect(search).toBeFocused();
    await expect(log).toHaveText('history');
    const menu = page.locator('.ui-chat__history-menu');
    const headerBox = await header.boundingBox();
    const menuBox = await menu.boundingBox();
    // Aligned with the header's end, below it or, without the room, above it.
    const menuEnd = (menuBox?.x ?? 0) + (menuBox?.width ?? 0);
    expect(Math.abs(menuEnd - (headerBox?.x ?? 0) - (headerBox?.width ?? 0))).toBeLessThan(1);
    const menuTop = menuBox?.y ?? 0;
    const headerBottom = (headerBox?.y ?? 0) + (headerBox?.height ?? 0);
    expect(menuTop >= headerBottom || menuTop + (menuBox?.height ?? 0) <= (headerBox?.y ?? 0)).toBe(
      true,
    );
    expect(menuBox?.width).toBeLessThanOrEqual(384);
    const list = page.getByRole('listbox', { name: 'Chat history' });
    await expect(list.getByRole('option', { name: 'Add a dark mode toggle' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expect(
      list.getByRole('option', { name: 'Plan a weekend in Lisbon' }),
    ).toHaveAccessibleDescription('22h');
    const long = list.getByRole('option', { name: /^Compare train and ferry/ });
    const title = long.locator('.ui-chat__history-title');
    expect(await title.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(true);
    await page.keyboard.type('sunday');
    await expect(list.getByRole('option')).toHaveCount(1);
    await page.keyboard.press('Enter');
    await expect(search).toHaveCount(0);
    await expect(log).toHaveText('history · open lab-preset-assistant-3');
    await expect(
      assistant.getByText('The train runs every hour. The last ferry leaves at six.'),
    ).toBeVisible();
    await expect(header.locator('.ui-chat-header__title')).toHaveText(
      'Compare train and ferry schedules for the return journey on Sunday',
    );
    await lab.expectAccessible('[data-lab-demo="preset-assistant"]');
  });
});

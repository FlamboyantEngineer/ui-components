import type { Page } from '@playwright/test';
import { expect, matrix, matrixCell, test } from './fixtures.js';
import { boxOf, viewportBox } from './rects.js';

const inbox = (page: Page) => matrix(page, 'chat-list').locator('[data-lab-demo="inbox"]');
const grid = (page: Page) => inbox(page).getByRole('grid', { name: 'Conversations' });
const row = (page: Page, title: string) =>
  grid(page).getByRole('row', { name: new RegExp(`^${title}`) });
const cell = (page: Page, id: string) =>
  matrixCell(matrix(page, 'chat-list'), id).locator(`.ui-chat-list`);
test.describe('Chat List lab', () => {
  test('UIC-CHAT-16.1 UIC-CHAT-16.2 UIC-CHAT-16.3 draws named rows with unread counts, muted marks and presence', async ({
    page,
    lab,
  }) => {
    await lab.open('chat-list', { section: ['Conversations', 'Rows'] });
    await expect(
      inbox(page).getByRole('searchbox', { name: 'Search conversations' }),
    ).toBeVisible();
    await expect(inbox(page).getByRole('button', { name: 'New chat' })).toBeVisible();
    await expect(row(page, 'Ana Lima')).toHaveAccessibleName(
      'Ana Lima, Active, 2 unread messages, 4 minutes ago I can meet you at the river at noon.',
    );
    await expect(row(page, 'Recipe swap')).toHaveAttribute('data-muted', 'true');
    await expect(row(page, 'Recipe swap').locator('.ui-chat-list__unread')).toContainText('99+');
    await expect(row(page, 'Ana Lima').locator('.ui-avatar')).toHaveAttribute(
      'data-status',
      'active',
    );
    const preview = row(page, 'Lisbon trip').locator('.ui-chat-list__preview');
    expect(await preview.evaluate((node) => node.scrollWidth > node.clientWidth)).toBe(true);
    const muted = cell(page, 'kind=group state=muted-unread');
    await expect(muted.getByRole('row')).toHaveAttribute('data-unread', 'true');
    await expect(muted.getByRole('img', { name: 'Muted' })).toBeVisible();
    await lab.expectAccessible();
  });
  test('UIC-CHAT-16.4 UIC-CHAT-16.5 selects by keyboard with the arrow keys', async ({
    page,
    lab,
  }) => {
    await lab.open('chat-list', { section: 'Conversations' });
    const log = matrix(page, 'chat-list').locator('[data-lab-log="inbox"]');
    await expect(log).toHaveText('Open: Lisbon trip');
    await inbox(page).getByRole('searchbox', { name: 'Search conversations' }).focus();
    await page.keyboard.press('Tab');
    await expect(row(page, 'Lisbon trip')).toBeFocused();
    await expect(row(page, 'Lisbon trip')).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('ArrowDown');
    await expect(row(page, 'Travel helper')).toBeFocused();
    await expect(log).toHaveText('Open: Lisbon trip');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('ArrowUp');
    await expect(row(page, 'Ana Lima')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(log).toHaveText('Open: Ana Lima');
    await expect(row(page, 'Ana Lima')).toHaveAttribute('aria-selected', 'true');
    await expect(row(page, 'Ana Lima')).not.toHaveAttribute('data-unread');
    await page.keyboard.press('End');
    await expect(grid(page).getByRole('row').last()).toBeFocused();
    await page.keyboard.press('Home');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await expect(row(page, 'Recipe swap')).toBeFocused();
    await page.keyboard.press('Space');
    await expect(log).toHaveText('Open: Recipe swap');
  });
  test('UIC-CHAT-17.1 opens a row context menu by secondary click, keys and touch, and returns focus to the row', async ({
    page,
    lab,
  }) => {
    await lab.open('chat-list', { section: 'Conversations' });
    const log = matrix(page, 'chat-list').locator('[data-lab-log="inbox"]');
    const recipe = row(page, 'Recipe swap');
    await recipe.scrollIntoViewIfNeeded();
    const box = await boxOf(recipe);
    const at = { x: box.x + 40, y: box.y + box.height / 2 };
    await page.mouse.click(at.x, at.y, { button: 'right' });
    const menu = page.getByRole('menu', { name: 'Actions for Recipe swap' });
    await expect(menu).toBeVisible();
    await expect(recipe).toHaveAttribute('data-menu-open', 'true');
    const popover = await page.locator('.ui-menu-popover').boundingBox();
    // After the pointer, 2 pixels away (UIC-CONTEXT-MENU-1.9).
    expect(Math.abs((popover?.x ?? 0) - (at.x + 2))).toBeLessThan(2);
    await expect(menu.getByRole('menuitem').and(page.locator(':focus'))).toHaveCount(1);
    await expect(recipe).toHaveAttribute('data-muted', 'true');
    await menu.getByRole('menuitem', { name: 'Unmute' }).click();
    await expect(menu).toHaveCount(0);
    await expect(recipe).not.toHaveAttribute('data-muted');
    await expect(recipe).toBeFocused();
    await expect(recipe).not.toHaveAttribute('data-menu-open');
    await expect(log).toHaveText('Open: Lisbon trip');
    for (const key of ['Shift+F10', 'ContextMenu']) {
      await page.keyboard.press(key);
      await expect(menu).toBeVisible();
      const below = await page.locator('.ui-menu-popover').boundingBox();
      expect(below?.y ?? 0).toBeGreaterThanOrEqual(box.y + box.height - 2);
      await page.keyboard.press('Escape');
      await expect(menu).toHaveCount(0);
      await expect(recipe).toBeFocused();
    }
    const ana = row(page, 'Ana Lima');
    const anaBox = await boxOf(ana);
    const touch = {
      pointerType: 'touch',
      pointerId: 5,
      isPrimary: true,
      clientX: anaBox.x + 40,
      clientY: anaBox.y + anaBox.height / 2,
    };
    await ana.dispatchEvent('pointerdown', touch);
    const anaMenu = page.getByRole('menu', { name: 'Actions for Ana Lima' });
    await expect(anaMenu).toBeVisible({ timeout: 2000 });
    // The menu ended the row's press (UIC-CONTEXT-MENU-1.3): the finger lifts over whatever the menu
    // put beneath it without opening the conversation.
    await expect(ana).not.toHaveAttribute('data-pressed');
    await page.evaluate((init) => {
      const under = document.elementFromPoint(init.clientX, init.clientY);
      under?.dispatchEvent(
        new PointerEvent('pointerup', { ...init, bubbles: true, composed: true }),
      );
    }, touch);
    await expect(ana).not.toHaveAttribute('data-pressed');
    await expect(anaMenu).toBeVisible();
    await expect(log).toHaveText('Open: Lisbon trip');
    await page.keyboard.press('Escape');
    await expect(ana).toBeFocused();
    await lab.expectAccessible('[data-lab-demo="inbox"]');
  });
  test('UIC-CHAT-16.6 UIC-CHAT-16.9 searches by title and last message', async ({ page, lab }) => {
    await lab.open('chat-list', { section: ['Conversations', 'Host search'] });
    const search = inbox(page).getByRole('searchbox', { name: 'Search conversations' });
    await search.fill('cafe');
    await expect(grid(page).getByRole('row')).toHaveCount(1);
    await expect(row(page, 'Lisbon trip').locator('mark')).toHaveText('café');
    await search.fill('garden');
    await expect(grid(page).getByRole('row')).toHaveCount(7);
    await search.fill('nothing like this');
    await expect(grid(page).getByRole('row')).toHaveText('No matching conversations');
    await search.press('Escape');
    await expect(search).toHaveValue('');
    await expect(row(page, 'Ana Lima')).toBeVisible();
    const hostSearch = matrix(page, 'chat-list').locator('[data-lab-demo="host-search"]');
    await hostSearch.getByRole('searchbox').fill('book');
    await expect(hostSearch.getByRole('row')).toHaveCount(7);
    await expect(hostSearch.getByRole('row').first().locator('mark')).toHaveText('Book');
  });
  test('UIC-CHAT-16.8 UIC-CHAT-16.9 shows loading, empty and selected states', async ({
    page,
    lab,
  }) => {
    await lab.open('chat-list', { section: 'States' });
    const loading = cell(page, 'state=loading');
    await expect(loading).toHaveAttribute('data-loading', 'true');
    await expect(loading.locator('[aria-busy="true"]')).toHaveCount(0);
    await expect(loading.locator('.ui-chat-list__skeleton')).toHaveCount(6);
    await expect(
      loading.getByRole('status').filter({ hasText: 'Loading conversations' }),
    ).toHaveCount(1);
    await expect(cell(page, 'state=empty').locator('.ui-chat-list__empty')).toHaveText(
      'No conversations yet',
    );
    await expect(cell(page, 'state=custom-empty').locator('.ui-chat-list__empty')).toHaveText(
      'Say hello to your team.',
    );
    await expect(
      cell(page, 'state=selected').getByRole('row', { name: /^Lisbon trip/ }),
    ).toHaveAttribute('aria-selected', 'true');
  });
  test('UIC-CHAT-16.8 UIC-CHAT-16.11 shapes placeholder rows like the rows they stand for', async ({
    page,
    lab,
  }) => {
    await lab.open('chat-list', { section: ['Loading', 'Long lists'] });
    const box = (locator: ReturnType<typeof cell>) => viewportBox(locator);
    const titles = cell(page, 'shape=titles state=isLoading');
    const placeholders = titles.locator('.ui-chat-list__skeleton');
    await expect(placeholders).toHaveCount(6);
    expect((await box(placeholders.first())).height).toBeGreaterThanOrEqual(34);
    const lineWidth = (index: number) =>
      placeholders
        .nth(index)
        .locator('.ui-skeleton-text__line')
        .evaluate((element) => element.getBoundingClientRect().width);
    expect(await lineWidth(0)).not.toBe(await lineWidth(1));
    const avatars = cell(page, 'shape=avatars state=isLoading').locator('.ui-chat-list__skeleton');
    const avatar = await box(avatars.first().locator('.ui-chat-list__skeleton-start'));
    expect(avatar.width).toBe(avatar.height);
    await expect(avatars.first().locator('.ui-skeleton-text__line')).toHaveCount(2);
    const more = cell(page, 'shape=icons state=isLoadingMore');
    await expect(more).toHaveAttribute('data-loading-more', 'true');
    await expect(more.getByRole('row')).toHaveCount(3);
    await expect(more.locator('.ui-chat-list__skeleton')).toHaveCount(2);
    const loadMore = more.getByRole('button', { name: 'Loading' });
    await expect(loadMore).toHaveAttribute('data-pending', 'true');
    const label = await box(loadMore.locator('.ui-button__label'));
    const spinner = await box(loadMore.locator('.ui-button__spinner'));
    expect(spinner.left).toBeGreaterThanOrEqual(label.right);
    await expect(loadMore.locator('.ui-button__label')).toHaveCSS('opacity', '1');
    await lab.expectAccessible();
  });
  test('UIC-CHAT-16.8 UIC-CHAT-16.11 shows placeholder rows while a slow host loads', async ({
    page,
    lab,
  }) => {
    await page.clock.install();
    await lab.open('chat-list', { section: 'A slow host' });
    await page.clock.pauseAt(Date.now() + 1000);
    const slow = matrix(page, 'chat-list').locator('[data-lab-demo="slow-history"]');
    const list = slow.locator('.ui-chat-list');
    await page.getByRole('button', { name: 'Reload the history' }).click();
    await expect(list).toHaveAttribute('data-loading', 'true');
    await expect(list.locator('.ui-chat-list__skeleton')).toHaveCount(6);
    await page.clock.runFor(1500);
    await expect(list).not.toHaveAttribute('data-loading');
    await expect(list.getByRole('row')).toHaveCount(10);
    await list.getByRole('button', { name: 'Load more' }).click();
    await expect(list).toHaveAttribute('data-loading-more', 'true');
    await expect(list.locator('.ui-chat-list__skeleton')).toHaveCount(2);
    await expect(list.getByRole('status')).toHaveText('Loading more conversations');
    await expect(list.getByRole('button', { name: 'Loading' })).toBeFocused();
    await page.clock.runFor(1500);
    await expect(list.getByRole('row')).toHaveCount(20);
    await expect(list).not.toHaveAttribute('data-loading-more');
    await expect(list.locator('.ui-chat-list__skeleton')).toHaveCount(0);
  });
  test('UIC-CHAT-16.6 UIC-CHAT-16.7 keeps the search and New chat inside a narrow list', async ({
    page,
    lab,
  }) => {
    await lab.open('chat-list', { section: 'States' });
    for (const state of ['loading', 'empty', 'custom-empty', 'selected']) {
      const list = cell(page, `state=${state}`);
      const bounds = await list.evaluate((element) => {
        const box = element.getBoundingClientRect();
        const header = element.querySelector('.ui-chat-list__header');
        if (!header) throw new Error('The list has no header.');
        const parts = [...header.children].map((part) => part.getBoundingClientRect());
        return {
          right: box.right,
          partsRight: Math.max(...parts.map((part) => part.right)),
          overflows: header.scrollWidth > header.clientWidth,
        };
      });
      expect(bounds.overflows, state).toBe(false);
      expect(bounds.partsRight, state).toBeLessThanOrEqual(bounds.right);
    }
  });
});
const history = (page: Page) => matrix(page, 'chat-list').locator('[data-lab-demo="history"]');
const recents = (page: Page) => history(page).getByRole('grid', { name: 'Recents' });
test.describe('Chat List history', () => {
  test('UIC-CHAT-16.2 UIC-CHAT-16.12 draws titles under a heading with marks, activity and a context menu', async ({
    page,
    lab,
  }) => {
    await lab.open('chat-list', { section: 'History' });
    await expect(history(page).getByRole('searchbox')).toHaveCount(0);
    await expect(history(page).locator('.ui-chat-list__heading')).toHaveText('Recents');
    const rows = recents(page).getByRole('row');
    await expect(rows).toHaveCount(10);
    await expect(rows.nth(1)).toHaveAccessibleName('Sourdough starter schedule');
    await expect(rows.nth(0).locator('.ui-chat-list__avatar')).toHaveCount(0);
    await expect(rows.nth(0)).toHaveAccessibleName(
      'Planning a vegetable garden, Earlier versions, Working',
    );
    await expect(rows.nth(0).locator('.ui-chat-list__activity-dot')).toHaveCount(3);
    await expect(rows.nth(2).getByRole('img', { name: 'Earlier versions' })).toBeVisible();
    await expect(history(page).getByRole('button', { name: /^More for/ })).toHaveCount(0);
    // A title alone keeps the row to one line, its mark at the row's end.
    const box = await rows.nth(3).evaluate((element) => ({
      height: element.getBoundingClientRect().height,
      row: element.getBoundingClientRect().right,
      mark:
        element.querySelector('.ui-chat-list__status')?.getBoundingClientRect().right ?? Number.NaN,
    }));
    expect(box.height).toBeLessThan(40);
    expect(box.row - box.mark).toBeLessThan(16);
    await rows.nth(1).focus();
    await page.keyboard.press('Shift+F10');
    await page.getByRole('menuitem', { name: 'Delete' }).click();
    await expect(
      recents(page).getByRole('row', { name: 'Sourdough starter schedule' }),
    ).toHaveCount(0);
    await lab.expectAccessible();
  });
  test('UIC-CHAT-16.11 fades the last rows when enabled and loads the next page', async ({
    page,
    lab,
  }) => {
    await lab.open('chat-list', { section: 'History' });
    const list = history(page).locator('.ui-chat-list');
    await expect(list).toHaveAttribute('data-has-more', 'true');
    await expect(list).not.toHaveAttribute('data-edge-fades');
    const rows = recents(page).getByRole('row');
    // How much of a row shows through the canvas veil over it: 1 without a veil.
    const opacity = (index: number) =>
      rows.nth(index).evaluate((element) => {
        const veil = getComputedStyle(element, '::after');
        if (veil.content === 'none') return 1;
        const alpha = /\/\s*([\d.]+)\)$/.exec(veil.backgroundColor);
        return 1 - Number(alpha?.[1] ?? 0);
      });
    expect(await opacity(9)).toBe(1);
    await page.getByText('Fade the last rows', { exact: true }).click();
    await expect(list).toHaveAttribute('data-edge-fades', 'true');
    expect(await opacity(0)).toBe(1);
    expect(await opacity(8)).toBeLessThan(1);
    expect(await opacity(9)).toBeLessThan(await opacity(8));
    await page.getByText('Fade the last rows', { exact: true }).click();
    await history(page).getByRole('button', { name: 'Load more' }).click();
    await expect(rows).toHaveCount(20);
    await expect(list).not.toHaveAttribute('data-has-more');
    await expect(history(page).getByRole('button', { name: 'Load more' })).toHaveCount(0);
    expect(await opacity(19)).toBe(1);
  });
  test('UIC-CHAT-16.7 starts a conversation from the New chat row', async ({ page, lab }) => {
    await lab.open('chat-list', { section: 'History' });
    await history(page).getByRole('button', { name: 'New chat' }).click();
    const first = recents(page).getByRole('row').first();
    await expect(first).toHaveAccessibleName('New chat');
    await expect(first).toHaveAttribute('aria-selected', 'true');
  });
});
const longDemo = (page: Page) => matrix(page, 'chat-list').locator('[data-lab-demo="long-list"]');
const longGrid = (page: Page) => longDemo(page).getByRole('grid', { name: 'Every trip' });
const trip = (page: Page, number: number) =>
  longGrid(page).getByRole('row', { name: new RegExp(`^Trip ${number},`) });
const loadMore = (page: Page) => longDemo(page).getByRole('button', { name: 'Load more' });
const top = (page: Page, number: number) =>
  trip(page, number).evaluate((node) => node.getBoundingClientRect().top);

test.describe('Chat List lab: long lists', () => {
  test('UIC-CHAT-16.13 keeps the reader in place as Load more passes 100 conversations', async ({
    page,
    lab,
  }) => {
    await lab.open('chat-list', { section: 'Long lists' });
    await expect(longGrid(page).getByRole('row')).toHaveCount(90);
    await expect(longGrid(page)).not.toHaveAttribute('data-virtualized');
    await loadMore(page).scrollIntoViewIfNeeded();
    expect((await boxOf(loadMore(page))).height).toBe(34);
    const before = await top(page, 88);
    await loadMore(page).click();
    await expect(longGrid(page)).toHaveAttribute('data-virtualized', 'true');
    await expect(trip(page, 88)).toBeInViewport();
    await expect.poll(async () => Math.abs((await top(page, 88)) - before)).toBeLessThan(3);
    await expect(trip(page, 60)).toHaveCount(0);
    expect(await longGrid(page).getByRole('row').count()).toBeLessThan(60);
    // The heading and Load more scroll with the rows, in the one scrolling body.
    await loadMore(page).scrollIntoViewIfNeeded();
    await expect(trip(page, 195)).toBeInViewport();
    await loadMore(page).click();
    await expect(loadMore(page)).toHaveCount(0);
    await lab.expectAccessible();
  });

  test('UIC-CHAT-16.11 UIC-CHAT-16.13 carries on at the new rows when the last page passes 100', async ({
    page,
    lab,
  }) => {
    await lab.open('chat-list', { section: ['Long lists', 'Conversations'] });
    const demo = matrix(page, 'chat-list').locator('[data-lab-demo="long-last-page"]');
    const grid = demo.getByRole('grid', { name: 'Last page' });
    const listed = (number: number) =>
      grid.getByRole('row', { name: new RegExp(`^Trip ${number},`) });
    await demo.getByRole('button', { name: 'Load more' }).press('Enter');
    await expect(grid).toHaveAttribute('data-virtualized', 'true');
    await expect(listed(80)).toBeFocused();
    await expect(listed(80)).toBeInViewport();
    await page.keyboard.press('ArrowDown');
    await expect(listed(81)).toBeFocused();
    await expect(listed(81)).toBeInViewport();
  });

  test('UIC-CHAT-16.13 reaches undrawn rows by Tab, End, Home and typing', async ({
    page,
    lab,
  }) => {
    await lab.open('chat-list', { section: 'Long lists' });
    await loadMore(page).click();
    await expect(longGrid(page)).toHaveAttribute('data-virtualized', 'true');
    const search = longDemo(page).getByRole('searchbox', { name: 'Search conversations' });
    await search.focus();
    await page.keyboard.press('Tab');
    await expect(trip(page, 60)).toBeFocused();
    await expect(trip(page, 60)).toBeInViewport();
    await expect(trip(page, 60)).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('End');
    await expect(trip(page, 195)).toBeFocused();
    await expect(trip(page, 195)).toBeInViewport();
    await page.keyboard.press('Home');
    await expect(trip(page, 1)).toBeFocused();
    await expect(trip(page, 1)).toBeInViewport();
    await page.keyboard.type('Trip 150');
    await expect(trip(page, 150)).toBeFocused();
    await expect(trip(page, 150)).toBeInViewport();
    await page.keyboard.press('Enter');
    await expect(page.locator('[data-lab-log="long-list"]').first()).toHaveText('Open: Trip 150');
    // A menu command on a row reached this way acts on it and leaves focus in the list.
    await page.keyboard.press('Shift+F10');
    const menu = page.getByRole('menu', { name: 'Actions for Trip 150' });
    await menu.getByRole('menuitem', { name: 'Delete' }).press('Enter');
    await expect(trip(page, 150)).toHaveCount(0);
    await expect(longGrid(page).locator(':focus')).toHaveCount(1);
    // 19, 119 and 190 to 195: every word anywhere in the title.
    await search.fill('trip 19');
    await expect(longGrid(page)).not.toHaveAttribute('data-virtualized');
    await expect(longGrid(page).getByRole('row')).toHaveCount(8);
  });

  test('UIC-CHAT-5.5 opens a history menu of 300 on the current conversation', async ({
    page,
    lab,
  }) => {
    await lab.open('chat-list', { section: 'Long lists' });
    const chat = matrix(page, 'chat-list').locator('[data-lab-demo="long-history"]');
    await chat.getByRole('button', { name: 'Chat history' }).click();
    const menu = page.getByRole('listbox', { name: 'Chat history' });
    const option = (number: number) =>
      menu.getByRole('option', { name: `Trip ${number}`, exact: true });
    await expect(menu).toHaveAttribute('data-virtualized', 'true');
    await expect(option(140)).toBeInViewport();
    expect(await menu.getByRole('option').count()).toBeLessThan(60);
    await page.keyboard.press('ArrowDown');
    await expect(option(141)).toHaveAttribute('data-focused', 'true');
    await page.keyboard.type('trip 299');
    await expect(option(299)).toBeInViewport();
    await page.keyboard.press('Enter');
    await expect(menu).toHaveCount(0);
    await expect(chat.locator('.ui-chat-header__title')).toHaveText('Trip 299');
  });
});

import type { Page } from '@playwright/test';
import { expect, test } from './fixtures.js';

// Each selectable collection, in its lab, sitting in the page's own scroll.
const collections = [
  { lab: 'tree', item: '.ui-tree [role=row]' },
  { lab: 'table', item: '.ui-table [role=row]:has([role=gridcell])' },
  { lab: 'list-row', item: '.ui-list-view [role=row]' },
  { lab: 'board', item: '.ui-board [role=row]' },
  { lab: 'card', item: '.ui-card-grid [role=row]' },
  { lab: 'tag-group', item: '.ui-tag-group [role=row]' },
  { lab: 'chat-list', item: '.ui-chat-list__conversation[role=row]' },
  { lab: 'color-swatch', item: '.ui-color-swatch-picker__item[role=option]' },
  { lab: 'search-pane', item: '.ui-search-pane__result[role=option]' },
  { lab: 'select-field', item: '.ui-select-field__chip[role=row]' },
  { lab: 'separator', item: '.ui-menu-item[role=menuitem]' },
];

/** Gives the page room to scroll on both sides, focuses the first item and starts a key log. */
async function focusFirst(page: Page, item: string) {
  await page.addStyleTag({
    content:
      'html { scroll-behavior: auto !important } body::before, body::after { content: ""; display: block; height: 1400px }',
  });
  await page.evaluate((selector) => {
    const root = document.documentElement;
    root.dataset.keyLog = '';
    window.addEventListener('keydown', (event) => {
      // Read once every handler has run: K kept the browser default, P prevented it.
      setTimeout(() => {
        root.dataset.keyLog += event.defaultPrevented ? 'P' : 'K';
      }, 0);
    });
    const element = [...document.querySelectorAll<HTMLElement>(`#lab-root ${selector}`)].find(
      (candidate) => candidate.getBoundingClientRect().width > 0 && !candidate.closest('[inert]'),
    );
    if (!element) throw new Error(`no ${selector}`);
    element.scrollIntoView({ block: 'center' });
    element.focus({ preventScroll: true });
  }, item);
}

function keyLog(page: Page) {
  return page.evaluate(() => document.documentElement.dataset.keyLog);
}

function focusedIsOnScreen(page: Page) {
  return page.evaluate(() => {
    const element = document.activeElement;
    if (!element || element === document.body) return false;
    const box = element.getBoundingClientRect();
    return box.bottom > 0 && box.top < window.innerHeight;
  });
}

test.describe('Collection paging keys', () => {
  test.use({ viewport: { width: 1100, height: 520 } });

  for (const { lab: name, item } of collections) {
    test(`UIC-PRIMITIVES-3.1 ${name}: Home, End, Page Up and Page Down keep the focused item on screen`, async ({
      page,
      lab,
    }) => {
      await lab.open(name);
      await focusFirst(page, item);
      let log = '';
      for (const key of ['End', 'Home', 'PageDown', 'PageUp']) {
        await page.keyboard.press(key);
        log += 'P';
        await expect.poll(() => keyLog(page), { message: key }).toBe(log);
        await expect.poll(() => focusedIsOnScreen(page), { message: key }).toBe(true);
      }
    });
  }
});

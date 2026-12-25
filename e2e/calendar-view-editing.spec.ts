import type { Page } from '@playwright/test';
import { expect, labTest } from './fixtures.js';
import { boxOf } from './rects.js';

const test = labTest('calendar-view', { section: 'Event menus and host actions' });

const demo = (page: Page) => page.locator('[data-lab-demo="editing"]');
const output = (page: Page) => demo(page).locator('[data-lab-output]');
const event = (page: Page, title: string) =>
  demo(page).getByRole('button', { name: new RegExp(`^${title},`) });

async function menuItems(page: Page, name: string) {
  const menu = page.getByRole('menu', { name });
  await menu.waitFor();
  return menu.getByRole('menuitem').allTextContents();
}

test.describe('Calendar View event editing', () => {
  test('UIC-CALENDAR-VIEW-5.1 opens the event menu by pointer and keyboard on the exact event', async ({
    page,
    lab,
  }) => {
    await event(page, 'Dentist').click({ button: 'right' });
    expect(await menuItems(page, 'Dentist actions')).toEqual(['Edit', 'Duplicate', 'Delete']);
    await lab.expectAccessible('[role="menu"]');
    await page.getByRole('menuitem', { name: 'Duplicate' }).click();
    await expect(output(page)).toHaveText('duplicate on Dentist');
    await expect(event(page, String.raw`Dentist \(copy\)`)).toBeVisible();
    await event(page, String.raw`Dentist \(copy\)`).click({ button: 'right' });
    await page.getByRole('menuitem', { name: 'Delete' }).click();
    await expect(event(page, String.raw`Dentist \(copy\)`)).toHaveCount(0);

    // A locked event offers only the host's entries.
    await event(page, String.raw`Release 2\.4 \(locked\)`).click({ button: 'right' });
    expect(await menuItems(page, 'Release 2.4 (locked) actions')).toEqual(['Duplicate', 'Delete']);
    await page.keyboard.press('Escape');

    // The keyboard opens it below the focused event; Escape gives focus back.
    await event(page, 'Planning').focus();
    await page.keyboard.press('Shift+F10');
    await page.getByRole('menu', { name: 'Planning actions' }).waitFor();
    const box = await event(page, 'Planning').boundingBox();
    const menuBox = await page.getByRole('menu', { name: 'Planning actions' }).boundingBox();
    expect(menuBox?.y).toBeGreaterThanOrEqual((box?.y ?? 0) + (box?.height ?? 0) - 1);
    await page.keyboard.press('Escape');
    await expect(event(page, 'Planning')).toBeFocused();
    await page.getByRole('menuitem', { name: 'Delete' }).waitFor({ state: 'detached' });
  });

  test.describe('on a touch screen', () => {
    test.use({ hasTouch: true });

    test('UIC-CALENDAR-VIEW-5.1 UIC-CONTEXT-MENU-1.3 moves nothing when the finger slides after its menu opened', async ({
      page,
    }) => {
      const dentist = event(page, 'Dentist');
      await dentist.scrollIntoViewIfNeeded();
      const name = (await dentist.getAttribute('aria-label')) ?? (await dentist.innerText());
      const before = await output(page).textContent();
      const box = await boxOf(dentist);
      const session = await page.context().newCDPSession(page);
      const x = box.x + box.width / 2;
      const y = box.y + box.height / 2;
      const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', travel = 0) =>
        session.send('Input.dispatchTouchEvent', {
          type,
          touchPoints: type === 'touchEnd' ? [] : [{ x: x + travel, y, id: 1 }],
        });
      await touch('touchStart');
      await expect(page.getByRole('menu', { name: 'Dentist actions' })).toBeVisible();
      for (let step = 1; step <= 10; step += 1) await touch('touchMove', step * 16);
      await touch('touchEnd');
      await page.keyboard.press('Escape');
      await expect(page.getByRole('menu')).toHaveCount(0);
      await expect(output(page)).toHaveText(before ?? '');
      expect((await dentist.getAttribute('aria-label')) ?? (await dentist.innerText())).toBe(name);
    });
  });
});

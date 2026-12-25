import type { Page } from '@playwright/test';
import { expect, test } from './fixtures.js';
import { boxOf } from './rects.js';

const appSection = "An app in another window's document";

const places = [
  {
    place: 'a frame',
    section: appSection,
    find: (page: Page) => page.frameLocator('iframe[title="App frame"]').locator('body'),
  },
  {
    place: 'a shadow root',
    section: 'An app in a shadow root',
    find: (page: Page) => page.locator('[data-lab-demo="shadow-app"]'),
  },
];

test.describe('Portal lab, in another window or a shadow root', () => {
  test('UIC-PORTAL-1.7 tells keyboard focus from pointer focus by the keys and presses of a frame', async ({
    page,
    lab,
  }) => {
    await lab.open('portal', { section: appSection });
    const frame = page.frameLocator('iframe[title="App frame"]');
    const first = frame.getByRole('button', { name: 'First' });
    const second = frame.getByRole('button', { name: 'Second' });
    await first.click();
    await expect(first).toBeFocused();
    await expect(first).not.toHaveAttribute('data-focus-visible');
    await page.keyboard.press('Tab');
    await expect(second).toBeFocused();
    await expect(second).toHaveAttribute('data-focus-visible', 'true');
    await first.click();
    await expect(first).toBeFocused();
    await expect(first).not.toHaveAttribute('data-focus-visible');
  });

  test('UIC-DRAG-INTERACTIONS-3.2 moves, drops and cancels a keyboard drag in a frame', async ({
    page,
    lab,
  }) => {
    await lab.open('portal', { section: appSection });
    const frame = page.frameLocator('iframe[title="App frame"]');
    const rows = frame.getByRole('grid', { name: 'Towns' }).getByRole('row');
    await expect(rows).toContainText(['Aveiro', 'Braga', 'Coimbra']);
    const handle = frame.getByRole('button', { name: 'Drag Aveiro' });
    await handle.focus();
    await page.keyboard.press('Enter');
    await expect(rows.first()).toHaveAttribute('data-dragging', 'true');
    // The first landing place takes the focus once the drag listens for keys.
    await expect(handle).not.toBeFocused();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(rows).toContainText(['Braga', 'Coimbra', 'Aveiro']);
    await expect(page.locator('body')).not.toHaveAttribute('aria-hidden');

    const braga = frame.getByRole('button', { name: 'Drag Braga' });
    await braga.focus();
    await page.keyboard.press('Enter');
    await expect(braga).not.toBeFocused();
    await page.keyboard.press('Escape');
    await expect(rows.first()).not.toHaveAttribute('data-dragging');
    await expect(braga).toBeFocused();
    await expect(rows).toContainText(['Braga', 'Coimbra', 'Aveiro']);
    await expect(page.getByRole('heading', { name: 'Portal', exact: true })).toBeVisible();
  });

  for (const { place, section, find } of places) {
    test(`UIC-PRIMITIVES-3.11 chooses with the keyboard in a searched list in ${place}`, async ({
      page,
      lab,
    }) => {
      await lab.open('portal', { section });
      const app = find(page);
      const status = app.getByRole('status');
      const palette = app.getByRole('dialog');
      await app.getByRole('button', { name: 'Commands' }).click();
      await expect(palette.getByRole('searchbox')).toBeFocused();
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('Enter');
      await expect(palette).toHaveCount(0);
      await expect(status).toHaveText('Command: paste. Town: none.');

      await app.getByRole('button', { name: 'Commands' }).click();
      await expect(palette.getByRole('searchbox')).toBeFocused();
      await page.keyboard.type('c');
      await page.keyboard.press('Enter');
      await expect(palette).toHaveCount(0);
      await expect(status).toHaveText('Command: copy. Town: none.');

      await app.getByRole('button', { name: 'Commands' }).click();
      await expect(palette.getByRole('searchbox')).toBeFocused();
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('Escape');
      await expect(palette).toHaveCount(0);

      await app.getByRole('button', { name: 'Town' }).click();
      await expect(app.getByRole('searchbox')).toBeFocused();
      await page.keyboard.type('town c');
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('Enter');
      await expect(app.getByRole('listbox')).toHaveCount(0);
      await expect(status).toHaveText('Command: copy. Town: town-c.');
    });
  }

  for (const { side, height, top } of [
    { side: 'under', height: 900, top: 60 },
    { side: 'over', height: 440, top: 300 },
  ]) {
    test(`UIC-PRIMITIVES-3.12 opens overlays ${side} their buttons in a scrolled frame on a scrolled page`, async ({
      page,
      lab,
    }) => {
      await page.setViewportSize({ width: 1280, height });
      await lab.open('portal', { section: 'Overlays in a scrolled frame' });
      const frame = page.frameLocator('iframe[title="Scrolled frame"]');
      await page.addStyleTag({ content: 'body { padding-block-end: 900px; }' });
      await page.evaluate(() => window.scrollTo(0, 120));
      for (const [name, role] of [
        ['Scrolled menu', 'menu'],
        ['Scrolled town', 'listbox'],
        ['Hosted menu', 'menu'],
      ] as const) {
        const button = frame.getByRole('button', { name });
        await button.evaluate((element, place) => {
          const { top: from } = element.getBoundingClientRect();
          element.ownerDocument.defaultView?.scrollBy(0, from - place);
        }, top);
        await button.focus();
        await page.keyboard.press('Enter');
        const list = frame.getByRole(role);
        await expect(list).toBeVisible();
        const gap = async () => {
          const [anchor, panel] = [await boxOf(button), await boxOf(list)];
          return side === 'under'
            ? panel.y - (anchor.y + anchor.height)
            : anchor.y - (panel.y + panel.height);
        };
        await expect.poll(gap, { message: name }).toBeGreaterThanOrEqual(0);
        await expect.poll(gap, { message: name }).toBeLessThan(12);
        await page.keyboard.press('Escape');
        await expect(list).toHaveCount(0);
      }
    });
  }
});

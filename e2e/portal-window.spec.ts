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
    await expect(
      frame.getByRole('button', { name: 'Insert between Braga and Coimbra' }),
    ).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(rows).toContainText(['Braga', 'Coimbra', 'Aveiro']);
    await expect(page.locator('body')).not.toHaveAttribute('aria-hidden');

    const braga = frame.getByRole('button', { name: 'Drag Braga' });
    await braga.focus();
    await page.keyboard.press('Enter');
    await expect(frame.getByRole('button', { name: 'Insert after Aveiro' })).toBeFocused();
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
      const status = app.getByText(/^Command: /);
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

      await app.getByRole('button', { name: /\bTown\b/ }).click();
      await expect(app.getByRole('searchbox')).toBeFocused();
      await page.keyboard.type('town c');
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('Enter');
      await expect(app.getByRole('listbox')).toHaveCount(0);
      await expect(status).toHaveText('Command: copy. Town: town-c.');
    });
  }

  for (const { place, section, find } of places) {
    test(`UIC-PORTAL-1.7 names dialogs and sections and describes drag handles in ${place}`, async ({
      page,
      lab,
    }) => {
      await lab.open('portal', { section });
      const app = find(page);
      await expect(app.getByRole('rowgroup', { name: 'North' })).toBeVisible();
      await expect(app.getByRole('button', { name: 'Drag Aveiro' })).toHaveAccessibleDescription(
        /start dragging/,
      );
      await app.getByRole('button', { name: 'Edit town' }).click();
      await expect(app.getByRole('dialog', { name: 'Town details' })).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(app.getByRole('dialog')).toHaveCount(0);
    });
  }

  for (const { place, section, find } of places) {
    test(`UIC-PORTAL-1.8 follows the caret and the selected text in ${place}`, async ({
      page,
      lab,
    }) => {
      await lab.open('portal', { section });
      const app = find(page);
      await app.getByRole('textbox', { name: 'Formula' }).focus();
      await page.keyboard.press('End');
      await expect(app.locator('.ui-code-editor__bracket')).toHaveText(['(', ')']);

      const opened = app.getByText('Card opened:');
      const text = await boxOf(app.getByText('The river runs through three towns.'));
      const y = text.y + text.height / 2;
      await page.mouse.move(text.x + 2, y);
      await page.mouse.down();
      await page.mouse.move(text.x + 90, y, { steps: 5 });
      await page.mouse.up();
      await expect(opened).toHaveText('Card opened: 0');
      await app.getByText('The river runs through three towns.').click();
      await expect(opened).toHaveText('Card opened: 1');
    });
  }

  test('UIC-PORTAL-1.7 ends a press on a slider track in a frame', async ({ page, lab }) => {
    await lab.open('portal', { section: appSection });
    const frame = page.frameLocator('iframe[title="App frame"]');
    const thumb = frame.locator('.ui-number-field__thumb');
    await frame.locator('.ui-number-field__track').click({ position: { x: 2, y: 2 } });
    await expect(frame.getByText('Saved volume: 40')).toHaveCount(0);
    await expect(thumb).not.toHaveAttribute('data-dragging');
    await expect(frame.getByRole('slider', { name: 'Volume' })).not.toHaveValue('40');
  });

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

  for (const { name, role } of [
    { name: 'Plain details', role: 'dialog' },
    { name: 'Kept details', role: 'dialog' },
    { name: 'Scrolled town', role: 'listbox' },
  ] as const) {
    test(`UIC-PORTAL-1.7 blocks the page of a frame around the ${role} of ${name}`, async ({
      page,
      lab,
    }) => {
      await lab.open('portal', { section: 'Overlays in a scrolled frame' });
      const iframe = page.locator('iframe[title="Scrolled frame"]');
      const frame = iframe.contentFrame();
      const root = frame.locator('html');
      const behind = frame.getByRole('button', { name: 'Scrolled menu', includeHidden: true });
      const isInert = () => behind.evaluate((element) => element.closest('[inert]') !== null);
      await frame.getByRole('button', { name }).click();
      const overlay = frame.getByRole(role);
      await expect(overlay).toBeVisible();
      await expect.poll(isInert).toBe(true);
      await expect(root).toHaveCSS('overflow-y', 'hidden');
      // Assistive technology reaches the overlay through the frame.
      await expect(page.locator('[aria-hidden="true"]').filter({ has: iframe })).toHaveCount(0);
      await page.keyboard.press('Escape');
      await expect(overlay).toBeHidden();
      await expect.poll(isInert).toBe(false);
      await expect(root).not.toHaveCSS('overflow-y', 'hidden');
      await expect(iframe).not.toHaveAttribute('data-react-aria-top-layer');
    });
  }

  for (const { name, role } of [
    { name: 'Loading dialog', role: 'dialog' },
    { name: 'Loading kept dialog', role: 'dialog' },
    { name: 'Loading menu', role: 'menu' },
    { name: 'Loading town', role: 'listbox' },
  ] as const) {
    test(`UIC-PRIMITIVES-3.14 gives the ${role} of ${name} its focus back after content beside it loaded`, async ({
      page,
      lab,
    }) => {
      await lab.open('portal', { section: 'Overlays over content that loads' });
      await page.getByRole('button', { name }).focus();
      await page.keyboard.press('Enter');
      const overlay = page.getByRole(role);
      const focused = overlay.locator(':focus');
      await expect(focused).toHaveCount(1);
      await page.keyboard.press(role === 'dialog' ? 'Tab' : 'ArrowDown');
      // An item drawn anew has another id and keeps its key.
      const readFocused = () =>
        focused.evaluate((element) => element.getAttribute('data-key') ?? element.id);
      const before = await readFocused();
      const status = page.getByText('Loading', { exact: true });
      await page.keyboard.press('F2');
      await expect(status).toBeVisible();
      await expect(overlay).toBeHidden();
      await expect(overlay).toBeVisible();
      await expect(status).toBeHidden();
      await expect(focused).toHaveCount(1);
      expect(await readFocused()).toBe(before);
      await page.keyboard.press('Escape');
      await expect(overlay).toBeHidden();
      await expect(page.getByRole('button', { name })).toBeFocused();
    });
  }
});

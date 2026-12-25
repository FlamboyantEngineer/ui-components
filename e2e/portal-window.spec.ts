import { expect, test } from './fixtures.js';

const appSection = "An app in another window's document";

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
});

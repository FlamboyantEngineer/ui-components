import { expect, labTest } from './fixtures.js';

const test = labTest('file-drop-overlay');

test.describe('File drop overlay', () => {
  test('UIC-FILE-DROP-OVERLAY-1.2 covers the window while files are dragged over it and takes their drop', async ({
    page,
  }) => {
    const data = await page.evaluateHandle(() => {
      const transfer = new DataTransfer();
      transfer.items.add(new File(['hello'], 'notes.txt', { type: 'text/plain' }));
      return transfer;
    });
    const status = page.locator('.ui-file-drop-overlay');
    await page.locator('#lab-root p').first().dispatchEvent('dragover', { dataTransfer: data });
    await expect(status).toHaveAttribute('data-shown', 'true');
    const panel = page.locator('.ui-file-drop-overlay__panel');
    const box = await panel.boundingBox();
    const viewport = page.viewportSize();
    expect(box?.width).toBe(viewport?.width);
    expect(box?.height).toBe(viewport?.height);
    await expect(panel).toHaveCSS('pointer-events', 'none');
    await expect(page.locator('.ui-file-drop-overlay__message')).toHaveText(
      'Drop files to add them',
    );
    await page.locator('#lab-root p').first().dispatchEvent('drop', { dataTransfer: data });
    await expect(status).not.toHaveAttribute('data-shown');
    await expect(page.getByText('notes.txt')).toBeVisible();
  });
});

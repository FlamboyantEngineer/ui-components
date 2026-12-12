import { requireDefined } from '../src/utils/require-defined.js';
import { expect, test } from './fixtures.js';

test('UIC-DIAGRAM-CANVAS-3.6 pans a host drawing with capture and keeps the view on refresh', async ({
  page,
  lab,
}) => {
  await lab.open('diagram-canvas');
  const demo = page.locator('[data-lab-demo="drawing"]');
  const frame = demo.getByRole('group', { name: 'Drawing viewport' });
  const view = demo.locator('[data-lab-output="drawing-view"]');
  await demo.getByText('Pan with middle button').click();
  await frame.scrollIntoViewIfNeeded();
  await expect(frame).toHaveCSS('touch-action', 'none');
  const box = requireDefined(await frame.boundingBox());
  const x = Math.round(box.x + box.width / 2);
  const y = Math.round(box.y + box.height / 2);
  await page.mouse.move(x, y);
  await page.mouse.down({ button: 'middle' });
  await page.mouse.move(x + 24, y + 140);
  await page.mouse.up({ button: 'middle' });
  await expect(view).toHaveText('64, 168, 100');
  await expect(frame).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(view).toHaveText('32, 168, 100');
  await demo.getByRole('button', { name: 'Refresh drawing' }).click();
  await expect(demo.getByRole('img', { name: 'Two connected circles' })).toBeVisible();
  await expect(view).toHaveText('32, 168, 100');
  await frame.press('Home');
  await expect(async () => {
    const { width, height } = await frame.evaluate((node) => ({
      width: node.clientWidth,
      height: node.clientHeight,
    }));
    expect(await view.innerText()).toBe(
      `${Math.round((width - 360) / 2)}, ${Math.round((height - 160) / 2)}, 100`,
    );
  }).toPass();
  await lab.expectAccessible('[data-lab-demo="drawing"]');
});

test('UIC-DIAGRAM-CANVAS-3.6 zooms the controlled drawing about a pointer and restores a saved view', async ({
  page,
  lab,
}) => {
  await lab.open('diagram-canvas');
  const demo = page.locator('[data-lab-demo="drawing"]');
  await demo.getByText('Controlled drawing').click();
  const image = demo.getByRole('img', { name: 'Two connected rings' });
  const view = demo.locator('[data-lab-output="drawing-view"]');
  await image.scrollIntoViewIfNeeded();
  const box = requireDefined(await image.boundingBox());
  const x = Math.round(box.x + 100);
  const y = Math.round(box.y + 108);
  await page.mouse.move(x, y);
  await page.mouse.wheel(0, -300);
  await expect(async () => {
    const [panX, panY, zoom] = (await view.innerText()).split(', ').map(Number);
    expect(zoom).toBe(200);
    expect(Math.abs(requireDefined(panX) + 20)).toBeLessThanOrEqual(1);
    expect(Math.abs(requireDefined(panY) + 52)).toBeLessThanOrEqual(1);
  }).toPass();
  await demo.getByRole('button', { name: 'Restore view' }).click();
  await expect(view).toHaveText('40, 28, 100');
});

test('UIC-DIAGRAM-CANVAS-3.6 reveals the right circle at the requested zoom', async ({
  page,
  lab,
}) => {
  await lab.open('diagram-canvas');
  const demo = page.locator('[data-lab-demo="drawing"]');
  await demo.getByRole('button', { name: 'Zoom to circle' }).click();
  const frame = demo.getByRole('group', { name: 'Drawing viewport' });
  await expect(async () => {
    const { width, height } = await frame.evaluate((node) => ({
      width: node.clientWidth,
      height: node.clientHeight,
    }));
    // The right circle ends at (340,120). Keep its right and bottom edges 16px inside.
    const x = Math.min(80, width - 16 - 680);
    const y = height - 16 - 240;
    expect(await demo.locator('[data-lab-output="drawing-view"]').innerText()).toBe(
      `${x}, ${y}, 200`,
    );
  }).toPass();
});

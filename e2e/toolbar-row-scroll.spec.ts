import type { Locator } from '@playwright/test';
import { cellSelector, expect, test } from './fixtures.js';

const cell = (section: string, id: string) => `[data-lab-section="${section}"] ${cellSelector(id)}`;

async function box(locator: Locator) {
  const rect = await locator.boundingBox();
  if (!rect) throw new Error('Element is not visible');
  return rect;
}

async function positionAtEdge(button: Locator, edge: 'start' | 'end') {
  await button.evaluate((node, edge) => {
    const strip = node.closest('.ui-toolbar-row__strip');
    if (!(strip instanceof HTMLElement)) throw new Error('Toolbar strip is missing');
    const control = node.getBoundingClientRect(),
      viewport = strip.getBoundingClientRect();
    strip.scrollTo({
      left:
        strip.scrollLeft +
        (edge === 'start' ? control.left - viewport.left - 1 : control.right - viewport.right + 1),
      behavior: 'instant',
    });
  }, edge);
}

test('UIC-TOOLBAR-ROW-1.4 reveals focused tools without optional paging buttons', async ({
  page,
  lab,
}) => {
  await lab.open('toolbar-row');
  const demo = page.locator(cell('Scroll buttons', 'buttons=off'));
  const strip = demo.getByRole('toolbar', { name: 'Recipe tools, buttons off' });
  await expect(demo.locator('.ui-toolbar-row__scroll-button')).toHaveCount(0);
  await expect(demo.locator('.ui-toolbar-row__fade')).toHaveCount(0);
  await demo.getByRole('button', { name: 'Undo' }).focus();
  for (let step = 0; step < 6; step += 1) await page.keyboard.press('ArrowRight');
  await expect(demo.getByRole('button', { name: 'Scale servings' })).toBeFocused();
  await expect.poll(() => strip.evaluate((node) => node.scrollLeft)).toBeGreaterThan(0);
  await expect(
    page.locator(cell('Scroll buttons', 'buttons=on')).locator('.ui-toolbar-row__scroll-button'),
  ).toHaveCount(2);
});

test('UIC-TOOLBAR-ROW-1.4 keeps fitting center/end alignment and reveals both overflow ends from the keyboard', async ({
  page,
  lab,
}) => {
  await lab.open('toolbar-row');
  for (const justify of ['center', 'end']) {
    const fitting = page.locator(cell('Scroll alignment', `justify=${justify} width=fit`));
    await expect(async () => {
      const strip = await box(fitting.locator('.ui-toolbar-row__strip'));
      const first = await box(fitting.getByRole('button', { name: 'First tool' }));
      const last = await box(fitting.getByRole('button', { name: 'Last tool' }));
      const contentWidth = last.x + last.width - first.x;
      const expectedStart =
        justify === 'center' ? (strip.width - contentWidth) / 2 : strip.width - contentWidth;
      expect(first.x - strip.x).toBeCloseTo(expectedStart, 0);
    }).toPass();
    const overflowing = page.locator(cell('Scroll alignment', `justify=${justify} width=overflow`));
    const strip = overflowing.locator('.ui-toolbar-row__strip');
    const first = overflowing.getByRole('button', { name: 'First tool' });
    const last = overflowing.getByRole('button', { name: 'Last tool' });
    await expect
      .poll(() => strip.evaluate((node) => node.scrollWidth - node.clientWidth))
      .toBeGreaterThan(0);
    await first.focus();
    await expect(first).toBeFocused();
    for (let step = 0; step < 4; step += 1) await page.keyboard.press('ArrowRight');
    await expect(last).toBeFocused();
    await expect.poll(() => strip.evaluate((node) => node.scrollLeft)).toBeGreaterThan(0);
    await expect(async () => {
      const viewport = await box(strip);
      const tool = await box(last);
      expect(tool.x).toBeGreaterThanOrEqual(viewport.x - 1);
      expect(tool.x + tool.width).toBeLessThanOrEqual(viewport.x + viewport.width + 1);
    }).toPass();
    for (let step = 0; step < 4; step += 1) await page.keyboard.press('ArrowLeft');
    await expect(first).toBeFocused();
    await expect(async () => {
      const viewport = await box(strip);
      const tool = await box(first);
      expect(tool.x).toBeGreaterThanOrEqual(viewport.x - 1);
      expect(tool.x + tool.width).toBeLessThanOrEqual(viewport.x + viewport.width + 1);
    }).toPass();
  }
});

for (const edge of ['start', 'end'] as const)
  test(`UIC-TOOLBAR-ROW-1.4 keeps a pointer target under the ${edge} fade still through activation`, async ({
    page,
    lab,
  }) => {
    await lab.open('toolbar-row');
    const demo = page.locator('[data-lab-section="Pointer activation"]');
    const strip = demo.getByRole('toolbar', { name: 'Scrollable actions' });
    const button = strip.getByRole('button', {
      name: edge === 'start' ? 'Redo' : 'Duplicate',
      exact: true,
    });
    await demo.scrollIntoViewIfNeeded();
    await expect
      .poll(() => strip.evaluate((node) => node.scrollWidth - node.clientWidth))
      .toBeGreaterThan(50);
    await positionAtEdge(button, edge);
    await expect(demo.locator(`.ui-toolbar-row__fade[data-edge="${edge}"]`)).toBeVisible();
    const before = await strip.evaluate((node) => node.scrollLeft);
    const control = await box(button);
    await page.mouse.move(control.x + control.width / 2, control.y + control.height / 2);
    await page.mouse.down();
    try {
      await expect(button).toBeFocused();
      expect(await strip.evaluate((node) => node.scrollLeft)).toBeCloseTo(before, 1);
    } finally {
      await page.mouse.up();
    }
    await expect(demo.getByRole('status', { name: 'Last toolbar action' })).toHaveText(
      edge === 'start' ? 'Redo' : 'Duplicate',
    );
    await strip.getByRole('button', { name: 'Undo', exact: true }).focus();
    await expect.poll(() => strip.evaluate((node) => node.scrollLeft)).toBe(0);
    await page.keyboard.press('ArrowRight');
    await expect(strip.getByRole('button', { name: 'Redo', exact: true })).toBeFocused();
  });

test('UIC-TOOLBAR-ROW-1.1 UIC-TOOLBAR-ROW-1.4 activates the pointed action when returning from a field', async ({
  page,
  lab,
}) => {
  await lab.open('toolbar-row');
  const demo = page.locator('[data-lab-section="Pointer activation"]');
  const strip = demo.getByRole('toolbar', { name: 'Scrollable actions' });
  const note = demo.getByRole('textbox', { name: 'Outside note' });
  const save = strip.getByRole('button', { name: 'Save', exact: true });
  await strip.getByRole('button', { name: 'Undo', exact: true }).click();
  await note.fill('Draft');
  await save.click();
  await expect(demo.getByRole('status', { name: 'Last toolbar action' })).toHaveText('Save');
  await expect(save).toBeFocused();
  await expect(note).toHaveValue('Draft');
  await note.focus();
  await page.keyboard.press('Tab');
  await expect(save).toBeFocused();
  const edit = strip.getByRole('button', { name: 'Edit', exact: true });
  await edit.click();
  await page.keyboard.press('Shift+Tab');
  await expect(note).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(edit).toBeFocused();
});

test('UIC-TOOLBAR-ROW-1.4 reveals programmatic focus after a press released outside the row', async ({
  page,
  lab,
}) => {
  await lab.open('toolbar-row');
  const demo = page.locator('[data-lab-section="Pointer activation"]');
  const strip = demo.getByRole('toolbar', { name: 'Scrollable actions' });
  const undo = strip.getByRole('button', { name: 'Undo', exact: true });
  const redo = strip.getByRole('button', { name: 'Redo', exact: true });
  const startFade = demo.locator('.ui-toolbar-row__fade[data-edge="start"]');
  await demo.scrollIntoViewIfNeeded();
  await positionAtEdge(redo, 'start');
  await expect(startFade).toBeVisible();
  const control = await box(redo);
  await page.mouse.move(control.x + control.width / 2, control.y + control.height / 2);
  await page.mouse.down();
  await page.mouse.move(1, 1);
  await page.mouse.up();
  await expect(demo.getByRole('status', { name: 'Last toolbar action' })).toHaveText('None');
  await undo.focus();
  await positionAtEdge(redo, 'start');
  await expect(startFade).toBeVisible();
  await redo.focus();
  await expect.poll(() => strip.evaluate((node) => node.scrollLeft)).toBe(0);
});

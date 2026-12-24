import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures.js';

function openRow(page: Page) {
  const demo = page.locator('[data-lab-section="Presses beside the edge fades"]');
  const strip = demo.getByRole('toolbar', { name: 'Scrollable actions' });
  return {
    demo,
    strip,
    action: (name: string) => strip.getByRole('button', { name, exact: true }),
    note: demo.getByRole('textbox', { name: 'Note' }),
    lastAction: demo.getByRole('status', { name: 'Last toolbar action' }),
  };
}

async function centerOf(locator: Locator) {
  const rect = await locator.boundingBox();
  if (!rect) throw new Error('Element is not visible');
  return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
}

/** Scrolls the strip until the button touches one of its edges, under that edge's fade. */
async function placeAtEdge(button: Locator, edge: 'start' | 'end') {
  await button.evaluate((node, side) => {
    const strip = node.closest('.ui-toolbar-row__strip');
    if (!strip) throw new Error('The button is in no strip');
    const control = node.getBoundingClientRect();
    const viewport = strip.getBoundingClientRect();
    const offset =
      side === 'start' ? control.left - viewport.left - 1 : control.right - viewport.right + 1;
    strip.scrollBy({ left: offset, behavior: 'instant' });
  }, edge);
}

const readScroll = (strip: Locator) => strip.evaluate((node) => node.scrollLeft);

for (const [edge, name] of [
  ['start', 'Redo'],
  ['end', 'Duplicate'],
] as const)
  test(`UIC-TOOLBAR-ROW-1.4 keeps an action under the ${edge} fade still until its press ends`, async ({
    page,
    lab,
  }) => {
    await lab.open('toolbar-row');
    const { demo, strip, action, lastAction } = openRow(page);
    await demo.scrollIntoViewIfNeeded();
    await placeAtEdge(action(name), edge);
    await expect(demo.locator(`.ui-toolbar-row__fade[data-edge="${edge}"]`)).toBeVisible();
    const before = await readScroll(strip);
    const { x, y } = await centerOf(action(name));
    await page.mouse.move(x, y);
    await page.mouse.down();
    await expect(action(name)).toBeFocused();
    expect(await readScroll(strip)).toBeCloseTo(before, 1);
    await page.mouse.up();
    await expect(lastAction).toHaveText(name);
    // Once the press is over, focus reveals actions again.
    await action('Undo').focus();
    await expect.poll(() => readScroll(strip)).toBe(0);
  });

test('UIC-TOOLBAR-ROW-1.4 reveals focused actions again after a press released outside the row', async ({
  page,
  lab,
}) => {
  await lab.open('toolbar-row');
  const { demo, strip, action, lastAction } = openRow(page);
  await demo.scrollIntoViewIfNeeded();
  await placeAtEdge(action('Redo'), 'start');
  const { x, y } = await centerOf(action('Redo'));
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(1, 1);
  await page.mouse.up();
  await expect(lastAction).toHaveText('None');
  // Focus clears an action of the fade that covers it, so the fade has to be drawn first.
  const fade = demo.locator('.ui-toolbar-row__fade[data-edge="start"]');
  await action('Undo').focus();
  await expect(fade).toBeHidden();
  await placeAtEdge(action('Redo'), 'start');
  await expect(fade).toBeVisible();
  await action('Redo').focus();
  await expect.poll(() => readScroll(strip)).toBe(0);
});

test('UIC-TOOLBAR-ROW-1.1 presses the action under the pointer after a field had focus, and Tab returns to it', async ({
  page,
  lab,
}) => {
  await lab.open('toolbar-row');
  const { strip, action, note, lastAction } = openRow(page);
  await action('Undo').click();
  await note.fill('Draft');
  await action('Save').click();
  await expect(lastAction).toHaveText('Save');
  await expect(action('Save')).toBeFocused();
  await note.focus();
  await page.keyboard.press('Tab');
  await expect(action('Save')).toBeFocused();
  // The strip scrolls, and still is no stop of its own for an arrow, a press or Tab.
  await action('Undo').focus();
  await page.keyboard.press('ArrowLeft');
  await expect(action('Undo')).toBeFocused();
  const [undo, redo] = [await action('Undo').boundingBox(), await action('Redo').boundingBox()];
  if (!undo || !redo) throw new Error('An action is not visible');
  await page.mouse.click((undo.x + undo.width + redo.x) / 2, undo.y + undo.height / 2);
  await expect(action('Undo')).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(note).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(action('Undo')).toBeFocused();
  await expect(strip).not.toBeFocused();
});

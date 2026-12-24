import type { Locator, Page } from '@playwright/test';
import { expect, matrixCell, test } from './fixtures.js';

function popovers(page: Page): Locator {
  return page.locator('.ui-menu-popover');
}

function item(page: Page, name: string | RegExp): Locator {
  return popovers(page).getByRole('menuitem', { name });
}

function section(page: Page, title: string): Locator {
  return page.locator(`[data-lab-section="${title}"]`);
}

async function centre(locator: Locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error('not rendered');
  return { x: box.x + box.width / 2, y: box.y + box.height / 2, box };
}

const touchOn = async (target: Locator) => {
  await target.scrollIntoViewIfNeeded();
  const { x, y } = await centre(target);
  const touch = { pointerType: 'touch', pointerId: 7, isPrimary: true, clientX: x, clientY: y };
  await target.dispatchEvent('pointerdown', touch);
  return async () => target.dispatchEvent('pointerup', touch);
};
test.describe('Context Menu lab', () => {
  test('UIC-CONTEXT-MENU-1.8 preserves selected text in a non-modal menu action', async ({
    page,
    lab,
  }) => {
    await lab.open('context-menu');
    const target = matrixCell(page, 'mode=non-modal').getByText('Selected text remains readable.');
    await target.dblclick({ position: { x: 20, y: 8 } });
    await expect
      .poll(() => page.evaluate(() => window.getSelection()?.toString()))
      .toBe('Selected');
    await target.click({ button: 'right', position: { x: 20, y: 8 } });
    await expect(item(page, 'Copy selection')).toBeFocused();
    expect(
      await target.evaluate((node) => node.closest('[inert], [aria-hidden="true"]') === null),
    ).toBe(true);
    expect(await page.evaluate(() => document.documentElement.style.overflow)).not.toBe('hidden');
    expect(await page.evaluate(() => window.getSelection()?.toString())).toBe('Selected');
    await item(page, 'Copy selection').click();
    await expect(popovers(page)).toHaveCount(0);
    await expect(page.locator('[data-lab-output="Selected text"]')).toHaveText('Selected');
  });

  test('UIC-CONTEXT-MENU-1.8 keeps the default menu modal', async ({ page, lab }) => {
    await lab.open('context-menu');
    const target = matrixCell(page, 'mode=modal').getByText('Selected text remains readable.');
    await target.click({ button: 'right', position: { x: 20, y: 8 } });
    await expect(item(page, 'Copy selection')).toBeFocused();
    expect(await target.evaluate((node) => node.closest('[inert]') !== null)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.style.overflow)).toBe('hidden');
    await page.keyboard.press('Escape');
    await expect(popovers(page)).toHaveCount(0);
  });

  test('UIC-CONTEXT-MENU-1.1 UIC-CONTEXT-MENU-1.4 opens at the pointer and returns focus to the target', async ({
    page,
    lab,
  }) => {
    await lab.open('context-menu');
    const target = matrixCell(page, 'target=focusable size=md').locator('[data-lab-target]');
    const { x, y } = await centre(target);
    await page.mouse.click(x, y, { button: 'right' });
    const popover = popovers(page);
    await expect(popover).toHaveAttribute('data-layer', 'context-menu');
    await expect(popover).toHaveCSS('z-index', '140');
    const box = await popover.boundingBox();
    // After the pointer, its top edge on the pointer (UIC-CONTEXT-MENU-1.9).
    expect(Math.abs((box?.x ?? 0) - (x + 2))).toBeLessThan(1);
    expect(Math.abs((box?.y ?? 0) - y)).toBeLessThan(1);
    await expect(item(page, /^Open/)).toBeFocused();
    await expect(page.getByRole('menu', { name: 'Context menu' })).toBeVisible();
    await lab.expectAccessible('.ui-menu-popover');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(popover).toHaveCount(0);
    await expect(page.locator('[data-lab-output="Action"]')).toHaveText('rename (md)');
    await expect(target).toBeFocused();
    await lab.expectAccessible();
  });

  test('UIC-CONTEXT-MENU-1.1 stays inside the viewport near its edges', async ({ page, lab }) => {
    await page.setViewportSize({ width: 700, height: 500 });
    await lab.open('context-menu');
    const target = matrixCell(page, 'target=text size=lg').locator('[data-lab-target]');
    await target.evaluate((node) => node.scrollIntoView({ block: 'end' }));
    const { box } = await centre(target);
    const x = box.x + box.width - 4;
    const y = box.y + box.height - 4;
    await page.mouse.click(x, y, { button: 'right' });
    const menu = await popovers(page).boundingBox();
    if (!menu) throw new Error('menu not rendered');
    // It slides up beside the pointer and flips to the pointer's start side (UIC-CONTEXT-MENU-1.9).
    expect(menu.y + menu.height).toBeLessThanOrEqual(500);
    expect(menu.x + menu.width).toBeLessThanOrEqual(x);
    expect(menu.y).toBeLessThan(y);
    await expect(popovers(page)).toHaveAttribute('data-placement', 'left');
  });

  test('UIC-MENU-4.3 opens beside the pointer on the left of a page with reserved scrollbar space', async ({
    page,
    lab,
  }) => {
    await page.setViewportSize({ width: 700, height: 500 });
    await lab.open('context-menu');
    await page.addStyleTag({ content: 'html { scrollbar-gutter: stable; }' });
    const target = matrixCell(page, 'target=text size=lg').locator('[data-lab-target]');
    await target.evaluate((node) => node.scrollIntoView({ block: 'center' }));
    const { box } = await centre(target);
    const x = box.x + box.width - 4;
    await page.mouse.click(x, box.y + box.height / 2, { button: 'right' });
    await expect(popovers(page)).toHaveAttribute('data-placement', 'left');
    await expect(async () => {
      const menu = await popovers(page).boundingBox();
      if (!menu) throw new Error('menu not rendered');
      expect(Math.abs(x - menu.x - menu.width)).toBeLessThanOrEqual(3);
    }).toPass();
  });

  test('UIC-CONTEXT-MENU-1.2 opens below the focused target from the keyboard', async ({
    page,
    lab,
  }) => {
    await lab.open('context-menu');
    const target = matrixCell(page, 'target=focusable size=sm').locator('[data-lab-target]');
    await target.focus();
    await page.keyboard.press('Shift+F10');
    await expect(item(page, /^Open/)).toBeFocused();
    const targetBox = await target.boundingBox();
    const menu = await popovers(page).boundingBox();
    expect(
      Math.abs((menu?.y ?? 0) - ((targetBox?.y ?? 0) + (targetBox?.height ?? 0) + 4)),
    ).toBeLessThan(1);
    await expect(popovers(page)).toHaveCount(1);
    await page.keyboard.press('Escape');
    await expect(target).toBeFocused();
    await page.keyboard.press('ContextMenu');
    await expect(item(page, /^Open/)).toBeFocused();
    await expect(popovers(page)).toHaveCount(1);
  });

  test('UIC-CONTEXT-MENU-1.3 opens at a resting touch', async ({ page, lab }) => {
    await lab.open('context-menu');
    const target = matrixCell(page, 'target=text size=md').locator('[data-lab-target]');
    const { x, y } = await centre(target);
    const touch = { pointerType: 'touch', pointerId: 9, isPrimary: true, clientX: x, clientY: y };
    await target.dispatchEvent('pointerdown', touch);
    await expect(popovers(page)).toHaveCount(1, { timeout: 2000 });
    const box = await popovers(page).boundingBox();
    expect(Math.abs((box?.x ?? 0) - (x + 2))).toBeLessThan(1);
    await target.dispatchEvent('pointerup', touch);
    await expect(popovers(page)).toHaveCount(1);
  });
  test('UIC-CONTEXT-MENU-1.3 UIC-CONTEXT-MENU-1.7 opens at a resting touch on a button inside the target', async ({
    page,
    lab,
  }) => {
    await page.clock.install();
    await lab.open('context-menu');
    const row = page.getByRole('group', { name: 'Report row' });
    let release = await touchOn(row.getByRole('button', { name: 'Preview' }));
    await expect(page.getByRole('menu', { name: 'Row' })).toBeVisible({ timeout: 2000 });
    await release();
    await page.keyboard.press('Escape');
    await expect(popovers(page)).toHaveCount(0);
    release = await touchOn(row.locator('[data-lab-badge]'));
    await page.clock.runFor(800);
    await expect(popovers(page)).toHaveCount(0);
    await release();
    const inner = page.locator('[data-lab-inner]');
    release = await touchOn(inner.getByRole('button', { name: 'Preview' }));
    await expect(page.getByRole('menu', { name: 'File' })).toBeVisible({ timeout: 2000 });
    await expect(popovers(page)).toHaveCount(1);
    await release();
  });

  test('UIC-CONTEXT-MENU-1.5 closes on outside presses without running an action', async ({
    page,
    lab,
  }) => {
    await lab.open('context-menu');
    const target = matrixCell(page, 'target=focusable size=md').locator('[data-lab-target]');
    const { x, y } = await centre(target);
    await page.mouse.click(x, y, { button: 'right' });
    await expect(popovers(page)).toHaveCount(1);
    await page.mouse.click(x + 400, y + 200, { button: 'right' });
    await expect(popovers(page)).toHaveCount(0);
    await page.mouse.click(x, y, { button: 'right' });
    await expect(popovers(page)).toHaveCount(1);
    await page.mouse.click(x + 400, y + 200);
    await expect(popovers(page)).toHaveCount(0);
    await expect(page.locator('[data-lab-output="Action"]')).toHaveText('none');
    await matrixCell(page, 'target=disabled size=md')
      .locator('[data-lab-target]')
      .click({ button: 'right' });
    await expect(popovers(page)).toHaveCount(0);
  });

  test('UIC-CONTEXT-MENU-1.1 opens only the innermost target menu', async ({ page, lab }) => {
    await lab.open('context-menu');
    await page.locator('[data-lab-inner]').click({ button: 'right' });
    await expect(popovers(page)).toHaveCount(1);
    await expect(page.getByRole('menu', { name: 'File' })).toBeVisible();
    await page.keyboard.press('Enter');
    await expect(page.locator('[data-lab-output="Nested action"]')).toHaveText('file open');
  });

  test('UIC-CONTEXT-MENU-2.2 opens through a controller at a point or below an element', async ({
    page,
    lab,
  }) => {
    await lab.open('context-menu');
    const canvas = page.locator('[data-lab-canvas]');
    await canvas.scrollIntoViewIfNeeded();
    const { box } = await centre(canvas);
    await page.mouse.click(box.x + 30, box.y + 20);
    const menu = await popovers(page).boundingBox();
    expect(Math.abs((menu?.x ?? 0) - (box.x + 32))).toBeLessThan(1);
    await expect(popovers(page)).toHaveAttribute('data-lab-controlled', '');
    await item(page, 'Pear').click();
    await expect(popovers(page)).toHaveCount(0);
    await expect(page.locator('[data-lab-output="Controller action"]')).toHaveText('Pear');

    const button = page.locator('[data-lab-open-below]');
    await button.click();
    const buttonBox = await button.boundingBox();
    const below = await popovers(page).boundingBox();
    expect(
      Math.abs((below?.y ?? 0) - ((buttonBox?.y ?? 0) + (buttonBox?.height ?? 0) + 4)),
    ).toBeLessThan(1);
    await page.keyboard.press('Escape');
    await expect(button).toBeFocused();
  });

  test('UIC-CONTEXT-MENU-2.3 moves an open menu without reopening it', async ({ page, lab }) => {
    await lab.open('context-menu');
    await page.locator('[data-lab-open-move]').click();
    const menu = page.locator('.ui-menu-popover .ui-menu');
    await expect(menu).toBeVisible();
    await menu.evaluate((node) => node.setAttribute('data-lab-mark', 'first'));
    await page.keyboard.press('ArrowDown');
    await expect(item(page, 'Pear')).toBeFocused();
    await expect
      .poll(async () => (await popovers(page).boundingBox())?.x, { timeout: 3000 })
      .toBeCloseTo(242, 0);
    expect((await popovers(page).boundingBox())?.y).toBeCloseTo(360, 0);
    await expect(menu).toHaveAttribute('data-lab-mark', 'first');
    await expect(item(page, 'Pear')).toBeFocused();
  });

  test('UIC-CONTEXT-MENU-2.4 stacks the context-menu layer above the dropdown layer', async ({
    page,
    lab,
  }) => {
    await lab.open('context-menu');
    await section(page, 'Layers').getByRole('button', { name: 'Open on two layers' }).click();
    await expect(popovers(page)).toHaveCount(2);
    await expect(page.locator('.ui-menu-popover[data-layer="dropdown"]')).toHaveCSS(
      'z-index',
      '130',
    );
    await expect(page.locator('.ui-menu-popover[data-layer="context-menu"]')).toHaveCSS(
      'z-index',
      '140',
    );
    // Each modal menu makes the other inert, which hit testing skips; lift that to read paint order.
    const top = await page.evaluate(() => {
      for (const node of document.querySelectorAll<HTMLElement>('[inert]')) node.inert = false;
      return document
        .elementFromPoint(150, 330)
        ?.closest('.ui-menu-popover')
        ?.getAttribute('data-layer');
    });
    expect(top).toBe('context-menu');
  });

  test('UIC-CONTEXT-MENU-1.6 stays accessible in the dark theme', async ({ page, lab }) => {
    await lab.open('context-menu', { theme: 'dark' });
    await lab.expectAccessible();
    await matrixCell(page, 'target=focusable size=md')
      .locator('[data-lab-target]')
      .click({ button: 'right' });
    await expect(popovers(page)).toHaveCount(1);
    await lab.expectAccessible('.ui-menu-popover');
  });

  test('UIC-CONTEXT-MENU-1.7 leaves a secondary click the badge cancelled to the badge', async ({
    page,
    lab,
  }) => {
    await lab.open('context-menu');
    const row = page.getByRole('group', { name: 'Report row' });
    await row.locator('[data-lab-badge]').click({ button: 'right' });
    await expect(page.locator('[data-lab-output="Handled action"]')).toHaveText('badge handled it');
    await expect(page.getByRole('menu', { name: 'Row' })).toHaveCount(0);
    await row.click({ button: 'right', position: { x: 10, y: 10 } });
    await expect(page.getByRole('menu', { name: 'Row' })).toBeVisible();
  });

  test('UIC-CONTEXT-MENU-1.2 leaves Shift+F10 in a text field inside the target to the field', async ({
    page,
    lab,
  }) => {
    await lab.open('context-menu');
    const row = page.getByRole('group', { name: 'Report row' });
    const note = row.getByRole('textbox', { name: 'Report note' });
    await note.focus();
    await page.keyboard.press('Shift+F10');
    await expect(page.getByRole('menu', { name: 'Row' })).toHaveCount(0);
    await expect(note).toBeFocused();
    await row.focus();
    await page.keyboard.press('Shift+F10');
    await expect(page.getByRole('menu', { name: 'Row' })).toBeVisible();
  });

  test('UIC-CONTEXT-MENU-1.9 slides a menu that fits the window up beside the pointer, uncut', async ({
    page,
    lab,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await lab.open('context-menu');
    const target = page.locator('[data-lab-long="20"]');
    // Low in the window: the menu is taller than the room below or above the pointer.
    await target.evaluate((node) => node.scrollIntoView({ block: 'end' }));
    const { box } = await centre(target);
    const pointer = { x: box.x + 20, y: box.y + box.height - 4 };
    expect(pointer.y).toBeGreaterThan(600);
    await page.mouse.click(pointer.x, pointer.y, { button: 'right' });
    await expect(item(page, /^Entry 1$/)).toBeFocused();
    const shape = await popovers(page).evaluate((node) => {
      const rect = node.getBoundingClientRect();
      return {
        top: rect.top,
        bottom: rect.bottom,
        left: rect.left,
        cut: node.scrollHeight > node.clientHeight + 1,
      };
    });
    expect(shape.cut).toBe(false);
    expect(shape.bottom).toBeLessThanOrEqual(900 - 8 + 0.5);
    expect(shape.top).toBeLessThan(pointer.y);
    expect(Math.abs(shape.left - (pointer.x + 2))).toBeLessThan(1);
    await expect(item(page, 'Entry 20')).toBeInViewport({ ratio: 1 });
    await page.keyboard.press('Escape');

    await target.focus();
    await page.keyboard.press('Shift+F10');
    await expect(item(page, /^Entry 1$/)).toBeFocused();
    expect(await popovers(page).evaluate((node) => node.scrollHeight > node.clientHeight + 1)).toBe(
      false,
    );
    await expect(item(page, 'Entry 20')).toBeInViewport({ ratio: 1 });
  });

  test('UIC-CONTEXT-MENU-1.9 caps only a menu taller than the window, which scrolls', async ({
    page,
    lab,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await lab.open('context-menu');
    const target = page.locator('[data-lab-long="40"]');
    await target.evaluate((node) => node.scrollIntoView({ block: 'center' }));
    const { x, y } = await centre(target);
    await page.mouse.click(x, y, { button: 'right' });
    await expect(item(page, /^Entry 1$/)).toBeFocused();
    const shape = await popovers(page).evaluate((node) => {
      const rect = node.getBoundingClientRect();
      return { top: rect.top, bottom: rect.bottom, scrolls: node.scrollHeight > node.clientHeight };
    });
    expect(shape.scrolls).toBe(true);
    expect(shape.top).toBeCloseTo(8, 0);
    expect(shape.bottom).toBeCloseTo(900 - 8, 0);
  });
});

import type { Locator, Page } from '@playwright/test';
import { expect, matrixCell, test } from './fixtures.js';

// What the primitives correct in every overlay React Aria places (specs/PRIMITIVES.md).

async function box(locator: Locator) {
  const rect = await locator.boundingBox();
  if (!rect) throw new Error('Element is not visible');
  return rect;
}

/** Zooms the whole page, as a desktop shell or a text size setting does. */
async function zoomPage(page: Page, zoom: number) {
  await page.addStyleTag({ content: `html { zoom: ${zoom} }` });
}

for (const zoom of [1.5, 0.8]) {
  test(`UIC-PRIMITIVES-3.5 opens overlays beside their triggers on a page zoomed to ${zoom}`, async ({
    page,
    lab,
  }) => {
    await page.setViewportSize({ width: 1400, height: 1000 });
    await lab.open('dropdown-menu');
    await zoomPage(page, zoom);
    const button = page.locator('#lab-root .ui-button[aria-haspopup]').first();
    await button.evaluate((node) => node.scrollIntoView({ block: 'center' }));
    await button.click();
    const menu = page.locator('.ui-menu-popover');
    await expect(menu).toBeVisible();
    await expect(async () => {
      const trigger = await box(button);
      const surface = await box(menu);
      expect(Math.abs(surface.x - trigger.x)).toBeLessThan(3);
      const gap = surface.y - (trigger.y + trigger.height);
      expect(gap).toBeGreaterThanOrEqual(-1);
      expect(gap).toBeLessThan(10);
    }).toPass();

    await lab.open('select-field');
    await zoomPage(page, zoom);
    const select = page.locator('#lab-root .ui-select-field__trigger:enabled').first();
    await select.evaluate((node) => node.scrollIntoView({ block: 'center' }));
    await select.click();
    const list = page.locator('.ui-select-field__popover');
    await expect(list).toBeVisible();
    await expect(async () => {
      const trigger = await box(select);
      const surface = await box(list);
      expect(Math.abs(surface.x - trigger.x)).toBeLessThan(3);
      expect(surface.width).toBeGreaterThanOrEqual(trigger.width - 3);
      expect(surface.y - (trigger.y + trigger.height)).toBeLessThan(10);
      expect(surface.y + surface.height).toBeLessThanOrEqual(1001);
    }).toPass();
  });
}

/** Expects `tooltip` above `trigger`, with it and its arrow on the trigger's middle. */
async function expectCentredAbove(tooltip: Locator, trigger: Locator) {
  await expect(async () => {
    const anchor = await box(trigger);
    const surface = await box(tooltip);
    const arrow = await box(tooltip.locator('.ui-tooltip__arrow'));
    const middle = anchor.x + anchor.width / 2;
    expect(Math.abs(surface.x + surface.width / 2 - middle)).toBeLessThan(3);
    expect(Math.abs(arrow.x + arrow.width / 2 - middle)).toBeLessThan(3);
    expect(surface.y + surface.height).toBeLessThanOrEqual(anchor.y + 1);
    expect(surface.y + surface.height).toBeGreaterThan(anchor.y - 20);
  }).toPass();
}

test('UIC-PRIMITIVES-3.5 centres a tooltip and its arrow over the trigger on a zoomed page', async ({
  page,
  lab,
}) => {
  await lab.open('tooltip');
  await zoomPage(page, 1.5);
  const trigger = matrixCell(page, 'placement=top').getByRole('button');
  await trigger.evaluate((node) => node.scrollIntoView({ block: 'center' }));
  await trigger.hover();
  const hint = page.getByRole('tooltip', { name: 'Placed top' });
  await expectCentredAbove(hint, trigger);

  // The pointer leaves, or the scrolling below brings another hint's trigger under it.
  await page.mouse.move(0, 0);
  await expect(hint).toHaveCount(0);
  const bar = page.getByRole('img', { name: 'Tue' });
  await bar.evaluate((node) => node.scrollIntoView({ block: 'center' }));
  await bar.focus();
  await expectCentredAbove(page.getByRole('tooltip', { name: '30 visits' }), bar);
});

test('UIC-PRIMITIVES-3.4 ignores a press on a menu or list that is fading out', async ({
  page,
  lab,
}) => {
  await lab.open('menubar');
  await page.addStyleTag({
    content: `.ui-menu-popover, .ui-select-field__popover { transition: opacity 1500ms }
      .ui-menu-popover[data-exiting], .ui-select-field__popover[data-exiting] { opacity: 0 }`,
  });
  await page.locator('#lab-root [role=menubar] [role=menuitem]:visible').first().click();
  const menu = page.locator('.ui-menu-popover');
  const item = await box(menu.locator('[role=menuitem]:not([aria-disabled=true])').first());
  const press = () => page.mouse.click(item.x + item.width / 2, item.y + item.height / 2);
  await press();
  await expect(menu).toHaveAttribute('data-exiting', 'true');
  await expect(menu).toHaveAttribute('inert', '');
  await expect(menu).toHaveCount(0);

  await lab.open('select-field');
  await page.addStyleTag({
    content: `.ui-select-field__popover { transition: opacity 1500ms }
      .ui-select-field__popover[data-exiting] { opacity: 0 }`,
  });
  const select = page.locator('#lab-root .ui-select-field__trigger:enabled').first();
  await select.click();
  const list = page.locator('.ui-select-field__popover');
  const options = list.getByRole('option');
  const first = await box(options.nth(0));
  const second = await box(options.nth(1));
  await page.mouse.click(first.x + first.width / 2, first.y + first.height / 2);
  await expect(list).toHaveAttribute('data-exiting', 'true');
  const chosen = await select.textContent();
  await page.mouse.click(second.x + second.width / 2, second.y + second.height / 2);
  await expect(list).toHaveCount(0);
  await expect(select).toHaveText(chosen ?? '');
  await expect(select).toBeFocused();
});

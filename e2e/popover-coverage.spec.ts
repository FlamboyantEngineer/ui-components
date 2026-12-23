import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures.js';

const demo = (page: Page, name: string) => page.locator(`[data-lab-demo="${name}"]`);

async function boxOf(locator: Locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error('not rendered');
  return box;
}

/** Scrolls the trigger just below the lab's sticky header, near the top of the window. */
async function toTop(trigger: Locator) {
  await trigger.evaluate((element) => {
    const header = document.querySelector('header')?.getBoundingClientRect().bottom ?? 0;
    element.scrollIntoView({ block: 'start' });
    window.scrollBy(0, -(header + 8));
  });
}

test.describe('Popover lab coverage', () => {
  test('UIC-POPOVER-1.3 flips near the top of the window and keeps its container padding', async ({
    page,
    lab,
  }) => {
    await lab.open('popover');
    const area = demo(page, 'popover-geometry');
    const trigger = area.getByRole('button', { name: 'Crate details' });
    const popover = page.locator('[data-lab-popover="tuned"]');
    await page.evaluate(() => (document.body.style.paddingBottom = '100vh'));
    await toTop(trigger);
    await trigger.click();
    await expect(popover).toHaveAttribute('data-placement', 'bottom');
    await page.keyboard.press('Escape');

    await area.getByText('Flip when it does not fit').click();
    await toTop(trigger);
    await trigger.click();
    await expect(popover).toHaveAttribute('data-placement', 'top');
    await expect.poll(async () => Math.round((await boxOf(popover)).y)).toBe(24);
    await page.keyboard.press('Escape');
    await expect(popover).toHaveCount(0);

    const padding = area.getByRole('textbox', { name: 'Container padding' });
    await padding.fill('8');
    await padding.press('Enter');
    await expect(page.locator('[data-lab-output="position"]')).toContainText('containerPadding 8');
    await padding.blur();
    await toTop(trigger);
    await trigger.click();
    await expect(popover).toHaveAttribute('data-placement', 'top');
    await expect.poll(async () => Math.round((await boxOf(popover)).y)).toBe(8);
  });

  test('UIC-POPOVER-1.1 a trigger with defaultOpen opens its popover when it mounts', async ({
    page,
    lab,
  }) => {
    await lab.open('popover');
    const area = demo(page, 'popover-default-open');
    await area.getByRole('button', { name: 'Add the tip' }).click();
    const popover = page.locator('[data-lab-popover="default-open"]');
    await expect(popover).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(popover).toHaveCount(0);
    await expect(page.locator('[data-lab-output="Tip changes"]')).toHaveText('closed');
  });

  test('UIC-POPOVER-2.2 UIC-PRIMITIVES-3.8 returns to the opener of an inner popover closed half a second after the outer one opened', async ({
    page,
    lab,
  }) => {
    await page.clock.install();
    await lab.open('popover');
    // The inner popover still fades out as the half second ends.
    await page.addStyleTag({ content: '.ui-popover[data-exiting] { animation-duration: 1s; }' });
    await page.clock.pauseAt(Date.now() + 60_000);
    await page.getByRole('button', { name: 'Basket' }).click();
    const outer = page.getByRole('dialog', { name: 'Basket' });
    await expect(outer).toBeFocused();
    await page.clock.runFor(499);
    const options = outer.getByRole('button', { name: 'Options' });
    await options.press('Enter');
    const inner = page.locator('[data-lab-popover="inner"]');
    await expect(inner.getByRole('dialog')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(inner).toHaveAttribute('data-exiting', 'true');
    await expect(page.locator('body')).toBeFocused();
    await page.clock.runFor(1);
    await expect(inner).toHaveCount(0);
    await page.clock.runFor(100);
    await expect(options).toBeFocused();
    await expect(outer).toBeVisible();
  });
});

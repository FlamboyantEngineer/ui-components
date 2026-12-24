import type { Locator, Page } from '@playwright/test';
import { expect } from './fixtures.js';

/** Expects Escape to close a hovered `card` while the page, not the card, holds the focus. */
export async function expectEscapeClosesHoveredCard(page: Page, trigger: Locator, card: Locator) {
  await trigger.scrollIntoViewIfNeeded();
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      }),
  );
  await trigger.hover();
  await expect(card).toBeVisible();
  await card.hover();
  await expect(page.locator('body')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(card).toHaveCount(0);
  await expect(page.locator('body')).toBeFocused();
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');
}

interface CardKeyboard {
  /** The control before the trigger in the tab order. */
  readonly previous: Locator;
  readonly trigger: Locator;
  readonly card: Locator;
  /** The card's first control, which Tab reaches. */
  readonly control: Locator;
  /** Further checks while the control has the focus. */
  readonly inside?: () => Promise<void>;
}

/**
 * Expects the card to open as Tab reaches its trigger, to let Tab in and to return the focus on
 * Escape. The page's clock is paused.
 */
export async function expectCardKeyboard(
  page: Page,
  { previous, trigger, card, control, inside }: CardKeyboard,
) {
  await previous.focus();
  await page.clock.runFor(100);
  await page.keyboard.press('Tab');
  await expect(trigger).toBeFocused();
  await page.clock.runFor(600);
  await expect(card).toBeVisible();
  await expect(trigger).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(control).toBeFocused();
  await inside?.();
  await page.keyboard.press('Escape');
  await page.clock.runFor(1000);
  await expect(card).toHaveCount(0);
  // Focus returns in an animation frame once the card has gone.
  await page.clock.runFor(100);
  await expect(trigger).toBeFocused();
  await page.clock.resume();
  await page.clock.runFor(600);
}

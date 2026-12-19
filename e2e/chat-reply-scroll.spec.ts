import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures.js';

const demo = (page: Page, name: string) => page.locator(`[data-lab-demo="${name}"]`);
const viewportOf = (page: Page, name: string) =>
  demo(page, name).locator('.ui-chat-transcript__log .ui-scroll-region__viewport');
const range = (viewport: Locator) =>
  viewport.evaluate((element) => ({
    top: element.scrollTop,
    end: element.scrollHeight - element.clientHeight,
  }));
const offsetInView = (message: Locator) =>
  message.evaluate((element) => {
    const viewport = element.closest('.ui-scroll-region__viewport');
    return element.getBoundingClientRect().top - (viewport?.getBoundingClientRect().top ?? 0);
  });

test.describe('Chat reply scrolling lab', () => {
  test('UIC-CHAT-43.4 glides a sent message to the top, then ends the range at the conversation once the reader scrolls up', async ({
    page,
    lab,
  }) => {
    await lab.open('chat-reply-scroll');
    const viewport = viewportOf(page, 'scroll-back');
    await viewport.scrollIntoViewIfNeeded();
    await demo(page, 'scroll-back').getByRole('button', { name: 'Send, short reply' }).click();
    const sent = demo(page, 'scroll-back')
      .getByRole('article')
      .filter({ hasText: 'A short one, please.' });
    await expect.poll(() => offsetInView(sent)).toBeLessThan(16);
    await expect(demo(page, 'scroll-back').getByText('The last ferry leaves at')).toBeVisible();
    // At rest on the message, at the end of the range the kept space gives.
    await expect
      .poll(async () => {
        const { end, top } = await range(viewport);
        return end - top;
      })
      .toBeLessThan(2);
    const anchored = await range(viewport);
    await viewport.evaluate((element) => element.scrollBy({ top: -60 }));
    await expect.poll(async () => (await range(viewport)).end).toBeLessThan(anchored.end - 40);
  });

  test('UIC-CHAT-43.4 keeps the view still for a steer', async ({ page, lab }) => {
    await lab.open('chat-reply-scroll');
    const chat = demo(page, 'mid-session');
    await chat.scrollIntoViewIfNeeded();
    await chat.getByRole('button', { name: 'Send, long reply' }).click();
    await expect(chat.getByText('Stop 1.')).toBeVisible();
    const sent = chat.getByRole('article').filter({ hasText: 'The long version, please.' });
    const before = await offsetInView(sent);
    await chat.getByRole('button', { name: 'Steer now' }).click();
    await expect(
      chat.getByRole('article').filter({ hasText: 'Actually, a short one.' }),
    ).toBeVisible();
    // The steer's own reply has streamed by now, long after any glide would have ended.
    await expect(
      chat.getByRole('article').filter({ hasText: 'The last ferry leaves at' }),
    ).toBeVisible();
    expect(await offsetInView(sent)).toBeCloseTo(before, 0);
  });
});

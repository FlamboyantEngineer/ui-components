import type { Locator, Page } from '@playwright/test';
import { expect, labTest } from './fixtures.js';

const test = labTest('chat-transcript', { section: 'Virtualized history' });

/** Sets `display` on the box around the transcript, as a tab panel does, and lets frames pass. */
async function setDisplay(viewport: Locator, display: 'none' | '') {
  await viewport.evaluate(async (node, value) => {
    const frame = node.closest('.ui-chat-transcript')?.parentElement;
    if (!frame) throw new Error('The transcript has no box around it.');
    frame.style.display = value;
    for (let frames = 0; frames < 4; frames += 1) {
      await new Promise((resolve) => {
        requestAnimationFrame(resolve);
      });
    }
  }, display);
}

const firstInView = (viewport: Locator) =>
  viewport.evaluate((node) => {
    const box = node.getBoundingClientRect();
    const first = [...node.querySelectorAll('article')].find((article) => {
      const { top, bottom } = article.getBoundingClientRect();
      return bottom > box.top && top < box.bottom;
    });
    return first
      ? { id: first.id, offset: Math.round(first.getBoundingClientRect().top - box.top) }
      : null;
  });

const viewportOf = (page: Page) =>
  page.locator('[data-lab-transcript="virtualized"] .ui-scroll-region__viewport');

for (const receives of [false, true]) {
  test(`UIC-CHAT-TRANSCRIPT-4.2 keeps the reader's place while hidden${receives ? ' as messages arrive' : ''}`, async ({
    page,
  }) => {
    const viewport = viewportOf(page);
    await expect(page.locator('#long-m5000')).toBeVisible();
    await viewport.evaluate((node) => node.scrollTo({ top: node.scrollHeight / 2 }));
    await expect.poll(async () => (await firstInView(viewport))?.id).not.toBeUndefined();
    // The rows measured on the way settle before the place is read.
    await setDisplay(viewport, '');
    const before = await firstInView(viewport);
    await setDisplay(viewport, 'none');
    if (receives) await page.getByRole('button', { name: 'Receive 100 messages' }).click();
    await setDisplay(viewport, '');
    await expect.poll(() => firstInView(viewport)).toEqual(before);
  });
}

test('UIC-CHAT-TRANSCRIPT-4.2 follows the latest message that arrived while hidden', async ({
  page,
}) => {
  const viewport = viewportOf(page);
  await expect(page.locator('#long-m5000')).toBeVisible();
  await setDisplay(viewport, 'none');
  await page.getByRole('button', { name: 'Receive a message' }).click();
  await setDisplay(viewport, '');
  await expect(
    page.getByText('The harbour café is open late tonight.', { exact: true }),
  ).toBeInViewport();
});

import { expect, test } from './fixtures.js';

const distanceToEnd = (element: HTMLElement | SVGElement) =>
  element.scrollHeight - element.scrollTop - element.clientHeight;

test('UIC-TABLE-7.7 follows added lines at the end and stops once the reader scrolls up', async ({
  page,
  lab,
}) => {
  await lab.open('table', { section: 'Stick to bottom' });
  const demo = page.locator('[data-lab="stick-to-bottom"]');
  const scroller = demo.locator('.ui-table__scroll');
  const grid = demo.getByRole('grid', { name: 'Build log' });
  await expect(grid.getByRole('rowheader', { name: 'Step 12 finished' })).toBeInViewport();
  await expect.poll(() => scroller.evaluate(distanceToEnd)).toBeLessThanOrEqual(2);

  await demo.getByRole('button', { name: 'Add 20 lines' }).click();
  await expect(grid.getByRole('rowheader', { name: 'Step 32 finished' })).toBeInViewport();

  await scroller.evaluate((element) => element.scrollTo({ top: 0 }));
  await demo.getByRole('button', { name: 'Add a line' }).click();
  await expect(grid.getByRole('rowheader', { name: 'Step 33 finished' })).toBeAttached();
  await expect(grid.getByRole('rowheader', { name: 'Step 1 finished' })).toBeInViewport();
  await expect(grid.getByRole('rowheader', { name: 'Step 33 finished' })).not.toBeInViewport();

  await scroller.evaluate((element) => element.scrollTo({ top: element.scrollHeight }));
  await demo.getByRole('button', { name: 'Add a line' }).click();
  await expect(grid.getByRole('rowheader', { name: 'Step 34 finished' })).toBeInViewport();
});

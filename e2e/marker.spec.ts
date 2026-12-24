import { expect, labTest } from './fixtures.js';
import { boxOf } from './rects.js';

const test = labTest('marker');

test('UIC-MARKER-1.1 rules a separator on both sides and a border beneath', async ({
  page,
  lab,
}) => {
  const separator = page.getByRole('group', { name: 'separator text marker' });
  const rules = await separator.evaluate((marker) => [
    getComputedStyle(marker, '::before').height,
    getComputedStyle(marker, '::after').height,
  ]);
  expect(rules).toEqual(['1px', '1px']);
  const content = await boxOf(separator.locator('.ui-marker__content'));
  const frame = await boxOf(separator);
  expect(Math.abs(content.x + content.width / 2 - (frame.x + frame.width / 2))).toBeLessThan(2);
  const border = page.getByRole('group', { name: 'border text marker' });
  expect(await border.evaluate((marker) => getComputedStyle(marker).borderBottomWidth)).toBe('1px');
  const plain = page.getByRole('group', { name: 'default icon and link marker' });
  await expect(plain.getByRole('link', { name: 'Reply stopped' })).toBeVisible();
  await lab.expectAccessible();
});

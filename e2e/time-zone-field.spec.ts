import { expect, labTest } from './fixtures.js';

const test = labTest('time-zone-field');

test('UIC-TIME-ZONE-FIELD-1.1 UIC-TIME-ZONE-FIELD-1.2 orders zones by offset at the reference month and finds them by name, id or offset', async ({
  page,
}) => {
  const demo = page.locator('[data-lab-demo="supported"]');
  const trigger = demo.locator('.ui-select-field__trigger');
  await expect(trigger).toContainText('Australia/Lord Howe');
  await trigger.click();
  const option = (name: RegExp) => page.getByRole('listbox').getByRole('option', { name });
  // The list is virtualized and opens scrolled to the chosen zone, so a zone far from it is found
  // by searching rather than expected among the rendered rows.
  const search = page.getByRole('searchbox');
  await expect(option(/Lord Howe/)).toContainText('GMT+11:00');
  await search.fill('new york');
  await expect(option(/New York/)).toContainText('GMT-05:00');
  await page.keyboard.press('Escape');
  await demo.getByRole('radio', { name: 'July' }).click();
  await trigger.click();
  await expect(option(/Lord Howe/)).toContainText('GMT+10:30');
  await search.fill('new york');
  await expect(option(/New York/)).toContainText('GMT-04:00');
  await search.fill('india');
  await expect(page.getByRole('listbox').getByRole('option')).toHaveCount(1);
  await search.fill('+05:45');
  // Typing moves the list's virtual focus to the first match and scrolls it into view a moment
  // later; a pointer press racing that scroll can release off the row, so choose it with Enter.
  await expect(option(/Kathmandu/)).toHaveAttribute('data-focused', 'true');
  await page.keyboard.press('Enter');
  await expect(demo.locator('[data-lab-output="zone"]')).toHaveText('Asia/Kathmandu');
  await expect(trigger).toBeFocused();
  await expect(trigger).toContainText('Asia/Kathmandu');
});

test('UIC-TIME-ZONE-FIELD-1.2 lists every platform zone in a virtualized list and moves by keyboard', async ({
  page,
}) => {
  const trigger = page.getByRole('button', { name: /Meeting zone$/ });
  await trigger.click();
  const options = page.getByRole('listbox').getByRole('option');
  await expect(page.getByRole('searchbox')).toBeFocused();
  await expect(page.locator('.ui-select-field__option-description').first()).toHaveCSS(
    'font-variant-numeric',
    'tabular-nums',
  );
  await expect(options.first()).toBeVisible();
  expect(await options.count()).toBeLessThan(100);
  // The rows keep 4 pixels from both edges without making the list scroll sideways.
  const list = page.getByRole('listbox');
  expect(await list.evaluate((node) => node.scrollWidth - node.clientWidth)).toBe(0);
  const gaps = await options.first().evaluate((option) => {
    const box = option.closest('[role="listbox"]');
    if (!box) return null;
    const outer = box.getBoundingClientRect();
    const inner = option.getBoundingClientRect();
    return {
      start: inner.left - outer.left - box.clientLeft,
      end: outer.left + box.clientLeft + box.clientWidth - inner.right,
    };
  });
  expect(gaps).toEqual({ start: 4, end: 4 });
  await page.keyboard.type('tokyo');
  await expect(options).toHaveCount(1);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(trigger).toContainText('Asia/Tokyo');
});

test('UIC-TIME-ZONE-FIELD-1.2 finds a renamed zone, a stored identifier and a plain offset', async ({
  lab,
  page,
}) => {
  await lab.open('time-zone-field');
  await page.getByRole('button', { name: /Meeting zone$/ }).click();
  const search = page.getByRole('searchbox');
  const options = page.getByRole('listbox').getByRole('option');
  for (const text of ['kolkata', 'Kyiv', 'Asia/Ho_Chi_Minh', 'America/New_York', 'GMT+5:45']) {
    await search.fill(text);
    await expect(options).toHaveCount(1);
  }
});

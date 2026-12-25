import type { Locator, Page } from '@playwright/test';
import { expect, labField, labOutput, matrixCell, test } from './fixtures.js';
import { colorDistance, paintedFill } from './painted-fill.js';

function cell(page: Page, id: string): Locator {
  return matrixCell(page, id);
}

test.describe('Tag Group lab', () => {
  test('UIC-TAG-GROUP-1.1 UIC-TAG-GROUP-2.2 presses a button in a tag and still removes the tag', async ({
    page,
    lab,
  }) => {
    await lab.open('tag-group');
    const demo = page.locator('[data-lab-demo="tag-controls"]');
    await demo.getByRole('button', { name: 'Edit Plum' }).click();
    await expect(demo.locator('[data-lab-output="edited"]')).toHaveText('Plum');
    await expect(demo.getByRole('row')).toHaveCount(2);
    await demo
      .getByRole('row', { name: 'Pear' })
      .getByRole('button', { name: /^Remove/ })
      .click();
    await expect(demo.getByRole('row')).toHaveCount(1);
  });

  test('UIC-TAG-GROUP-1.1 UIC-TAG-GROUP-1.3 UIC-TAG-GROUP-1.4 draws every tone and size', async ({
    page,
    lab,
  }) => {
    await lab.open('tag-group');
    await expect(page.locator('table[data-lab-matrix="tone size"] td[data-lab-cell]')).toHaveCount(
      15,
    );
    const heights = { sm: '18px', md: '22px', lg: '26px' };
    for (const [size, height] of Object.entries(heights)) {
      const tag = cell(page, `tone=info size=${size}`).getByRole('row', { name: 'Apple' });
      await expect(tag).toHaveCSS('height', height);
      await expect(tag).toHaveAttribute('data-tone', 'info');
    }
    await expect(
      cell(page, 'tone=danger size=md').getByRole('grid', { name: 'Fruit, danger' }),
    ).toBeVisible();
    await expect(
      cell(page, 'state=disabled size=md').getByRole('row', { name: 'Pear' }),
    ).toHaveAttribute('data-disabled', 'true');
    await expect(
      cell(page, 'state=selected size=md').getByRole('row', { name: 'Apple' }),
    ).toHaveAttribute('aria-selected', 'true');
    await expect(cell(page, 'state=empty size=md').locator('.ui-tag-group__empty')).toHaveText(
      'No fruit',
    );
  });

  test('UIC-TAG-GROUP-2.1 UIC-TAG-GROUP-2.2 moves and removes with the keyboard and the button', async ({
    page,
    lab,
  }) => {
    await lab.open('tag-group');
    const basket = labField(page, 'basket');
    await basket.getByRole('row', { name: 'Apple' }).focus();
    await page.keyboard.press('ArrowRight');
    await expect(basket.getByRole('row', { name: 'Pear' })).toBeFocused();
    await page.keyboard.press('Delete');
    await expect(labOutput(page, 'Basket')).toHaveText('Apple, Plum');
    await expect(basket.getByRole('row', { name: 'Plum' })).toBeFocused();
    await page.keyboard.press('End');
    await expect(basket.getByRole('row', { name: 'Plum' })).toBeFocused();
    await page.keyboard.press('Backspace');
    await expect(labOutput(page, 'Basket')).toHaveText('Apple');
    await expect(basket.getByRole('row', { name: 'Apple' })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(basket.getByRole('button', { name: 'Remove Apple' })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'Refill' })).toBeFocused();
    await basket.getByRole('button', { name: 'Remove Apple' }).click();
    await expect(labOutput(page, 'Basket')).toHaveText('empty');
    await expect(basket.locator('.ui-tag-group__list')).toHaveAttribute('data-empty', 'true');
    await expect(basket.locator('.ui-tag-group__empty')).toHaveText('The basket is empty.');
    await page.getByRole('button', { name: 'Refill' }).click();
    await expect(basket.getByRole('row')).toHaveCount(3);
  });

  test('UIC-TAG-GROUP-2.4 UIC-TAG-GROUP-1.6 selects tags and keeps caller marks', async ({
    page,
    lab,
  }) => {
    await lab.open('tag-group');
    const picker = labField(page, 'picker');
    await picker.getByRole('row', { name: 'Plum' }).click();
    await expect(labOutput(page, 'Selected')).toHaveText('pear, plum');
    await expect(picker.getByRole('row', { name: 'Plum' })).toHaveAttribute(
      'data-selected',
      'true',
    );
    const marked = labField(page, 'marked');
    await expect(marked.getByRole('row', { name: 'Oslo' })).toHaveAttribute('data-change', 'added');
    await expect(marked.getByRole('row', { name: 'Oslo' })).toHaveAttribute('data-tone', 'success');
    await expect(marked.getByRole('row', { name: 'Lima, capital' })).toBeVisible();
  });

  test('UIC-TAG-GROUP-2.4 UIC-TAG-GROUP-2.3 picks one tag and refuses a tag disabled on its own', async ({
    page,
    lab,
  }) => {
    await lab.open('tag-group');
    const group = labField(page, 'single');
    const tag = (name: string) => group.getByRole('row', { name });
    await tag('Okra').click();
    await expect(labOutput(page, 'Picked')).toHaveText('okra');
    await expect(tag('Okra')).toHaveAttribute('aria-selected', 'true');
    await expect(tag('Kale')).toHaveAttribute('aria-selected', 'false');
    const leek = tag('Leek (sold out)');
    await expect(leek).toHaveAttribute('aria-disabled', 'true');
    // oxlint-disable-next-line playwright/no-force-option -- proves a press on the disabled tag picks nothing
    await leek.click({ force: true });
    await expect(labOutput(page, 'Picked')).toHaveText('okra');
    await expect(leek).toHaveAttribute('data-disabled', 'true');
    await expect(leek.locator('.ui-tag-group__remove')).toHaveCount(0);
    await expect(tag('Okra').locator('.ui-tag-group__remove')).toHaveCount(1);
    await tag('Kale').focus();
    await page.keyboard.press('ArrowRight');
    await expect(tag('Okra')).toBeFocused();
    await page.keyboard.press('Delete');
    await expect(labOutput(page, 'Vegetables')).toHaveText('Kale, Leek (sold out), Pea');
  });

  test('UIC-TAG-GROUP-1.4 UIC-TAG-GROUP-1.5 fills a neutral tag with the muted color of the dark theme', async ({
    page,
    lab,
  }) => {
    await lab.open('tag-group', { theme: 'dark' });
    await expect(cell(page, 'tone=neutral size=md').getByRole('row', { name: 'Apple' })).toHaveCSS(
      'background-color',
      'rgb(21, 27, 35)',
    );
  });
});

test('UIC-TAG-GROUP-1.7 identity pills meet the avatar and retain name-only labels', async ({
  page,
  lab,
}) => {
  await lab.open('tag-group');
  const person = page
    .getByRole('grid', { name: 'People' })
    .getByRole('row', { name: 'Alex Morgan' });
  const gaps = await person.evaluate((tag) => {
    const avatar = tag.querySelector('.ui-avatar');
    if (!avatar) throw new Error('Expected an identity avatar');
    const outer = tag.getBoundingClientRect();
    const face = avatar.getBoundingClientRect();
    return [face.left - outer.left, face.top - outer.top, outer.bottom - face.bottom];
  });
  expect(gaps.every((gap) => Math.abs(gap) <= 1)).toBe(true);
  const service = page.getByRole('grid', { name: 'People' }).getByRole('row', { name: 'Service' });
  await expect(service).toBeVisible();
  await expect(service.locator('.ui-avatar')).toHaveCount(0);
});

test('UIC-LABS-3.11 fills a selected tag apart from the others in the dark shadcn/ui sheet', async ({
  page,
  lab,
}) => {
  await lab.open('tag-group', { stylesheet: 'shadcn', theme: 'dark' });
  const picker = labField(page, 'picker');
  const chosen = await paintedFill(picker.getByRole('row', { selected: true }).first());
  const other = await paintedFill(picker.getByRole('row', { selected: false }).first());
  expect(colorDistance(chosen, other)).toBeGreaterThan(30);
});

test('UIC-TAG-GROUP-2.4 UIC-LABS-3.11 fills the initials of a tag apart from the tag in shadcn/ui', async ({
  page,
  lab,
}) => {
  for (const theme of ['light', 'dark']) {
    await lab.open('tag-group', { stylesheet: 'shadcn', theme, section: 'Identity tags' });
    const tag = page
      .locator('.ui-tag-group__tag')
      .filter({ has: page.locator('.ui-avatar__initials') })
      .first();
    const initials = tag.locator('.ui-avatar__initials');
    expect(
      colorDistance(await paintedFill(initials), await paintedFill(tag)),
      theme,
    ).toBeGreaterThan(5);
  }
});

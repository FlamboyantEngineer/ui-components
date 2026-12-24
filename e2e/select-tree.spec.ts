import type { Locator, Page } from '@playwright/test';
import { cellSelector, expect, familySelector, test } from './fixtures.js';

function field(page: Page, name: string): Locator {
  return page.locator(`${familySelector('tree')} [data-lab-field="${name}"]`);
}

function output(page: Page, name: string): Locator {
  return page.locator(`${familySelector('tree')} [data-lab-output="${name}"]`);
}

async function openPopover(page: Page, trigger: Locator, label: string) {
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: label });
  await expect(dialog.locator('xpath=..')).not.toHaveAttribute('data-entering', /.*/);
  return dialog;
}

test.describe('Select Field tree choices lab', () => {
  test('UIC-SELECT-FIELD-9.1 UIC-SELECT-FIELD-9.4 draws every field state and display', async ({
    page,
    lab,
  }) => {
    await lab.open('select-field', {
      section: ['Tree choices: Field states', 'Tree choices: Choice and display'],
    });
    const cell = (id: string) => page.locator(`${familySelector('tree')} ${cellSelector(id)}`);
    await expect(
      cell('state=resting layout=label-control').locator('.ui-select-field__value'),
    ).toHaveText('Oslo');
    await expect(
      cell('state=required layout=label-control').locator('.ui-select-field__value'),
    ).toHaveAttribute('data-placeholder', 'true');
    await expect(cell('mode=single display=path').locator('.ui-select-field__value')).toHaveText(
      'Europe/Norway/Bergen',
    );
    await expect(cell('mode=multiple display=label').locator('.ui-select-field__chip')).toHaveText([
      'Portugal',
      'Ecuador',
    ]);
    await expect(cell('mode=multiple display=path').locator('.ui-select-field__chip')).toHaveText([
      'Europe/Portugal',
      'Americas/Ecuador',
    ]);
    await expect(
      cell('state=disabled layout=label-control').getByRole('button').first(),
    ).toBeDisabled();
    await lab.expectAccessible();
  });

  test('UIC-SELECT-FIELD-9.2 UIC-SELECT-FIELD-9.3 UIC-SELECT-FIELD-10.1 searches, chooses from the keyboard and clears', async ({
    page,
    lab,
  }) => {
    await lab.open('select-field', { section: 'Tree choices: Single choice' });
    const single = field(page, 'single');
    const trigger = single.locator('.ui-select-field__trigger');
    const dialog = await openPopover(page, trigger, 'Office');
    await expect(dialog.getByRole('searchbox', { name: 'Filter office' })).toBeFocused();
    await page.keyboard.type('lis');
    await expect(dialog.getByRole('row')).toHaveText(['Europe', 'Portugal', 'Lisbon']);
    await page.keyboard.press('ArrowDown');
    await expect(dialog.getByRole('row', { name: 'Europe' })).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(dialog).toHaveCount(0);
    await expect(output(page, 'single')).toHaveText('lisbon');
    await expect(single.locator('.ui-select-field__value')).toHaveText('Europe/Portugal/Lisbon');
    await expect(trigger).toBeFocused();
    await trigger.click();
    await expect(page.getByRole('dialog').getByRole('row', { name: 'Lisbon' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expect(page.getByRole('dialog').getByRole('searchbox')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await single.getByRole('button', { name: 'Clear Office' }).click();
    await expect(output(page, 'single')).toHaveText('null');
  });

  test('UIC-SELECT-FIELD-10.2 UIC-SELECT-FIELD-10.3 chooses a branch with cascading checkboxes and removes its chip', async ({
    page,
    lab,
  }) => {
    await lab.open('select-field', { section: 'Tree choices: Multiple choice' });
    const regions = field(page, 'cascade');
    const dialog = await openPopover(page, regions.locator('.ui-select-field__trigger'), 'Regions');
    await dialog
      .getByRole('row', { name: 'Europe' })
      .getByRole('button', { name: /Expand/ })
      .click();
    await dialog.getByRole('row', { name: 'Norway' }).locator('.ui-tree__checkbox').click();
    await expect(output(page, 'cascade')).toHaveText('oslo, bergen, tromso');
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(regions.locator('.ui-select-field__chip')).toHaveText(['Norway']);
    await expect(regions.locator('.ui-select-field__value')).toHaveText('1 selected');
    await regions.getByRole('button', { name: 'Remove Norway' }).click();
    await expect(output(page, 'cascade')).toHaveText('none');
    const stops = field(page, 'independent');
    const second = await openPopover(page, stops.locator('.ui-select-field__trigger'), 'Stops');
    await second.getByRole('row', { name: 'Europe' }).locator('.ui-tree__checkbox').click();
    await expect(output(page, 'independent')).toHaveText('europe');
  });

  test('UIC-SELECT-FIELD-9.6 opens branches on press and chooses leaves, or open branches when asked', async ({
    page,
    lab,
  }) => {
    await lab.open('select-field', { section: 'Tree choices: Branches and leaves' });
    const city = field(page, 'leaves');
    const dialog = await openPopover(page, city.locator('.ui-select-field__trigger'), 'City');
    const europe = dialog.getByRole('row', { name: 'Europe' });
    await europe.click();
    await expect(europe).toHaveAttribute('aria-expanded', 'true');
    await expect(dialog).toBeVisible();
    await europe.click();
    await expect(europe).toHaveAttribute('aria-expanded', 'false');
    await europe.click();
    await dialog.getByRole('row', { name: 'Norway' }).click();
    await dialog.getByRole('row', { name: 'Bergen' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(output(page, 'leaves')).toHaveText('bergen');
    const area = field(page, 'branches');
    const second = await openPopover(page, area.locator('.ui-select-field__trigger'), 'Area');
    const americas = second.getByRole('row', { name: 'Americas' });
    await americas.click();
    await expect(americas).toHaveAttribute('aria-expanded', 'true');
    await expect(output(page, 'branches')).toHaveText('null');
    await americas.click();
    await expect(second).toHaveCount(0);
    await expect(output(page, 'branches')).toHaveText('americas');
    await expect(area.locator('.ui-select-field__value')).toHaveText('Americas');
  });

  test('UIC-SELECT-FIELD-10.4 UIC-SELECT-FIELD-9.5 loads a branch lazily', async ({
    page,
    lab,
  }) => {
    await lab.open('select-field', { section: 'Tree choices: Lazy branches' });
    const lazy = field(page, 'lazy');
    await expect(lazy.locator('.ui-select-field__value')).toHaveAttribute('data-missing', 'true');
    await expect(lazy.locator('.ui-select-field__value')).toHaveText('vietnam');
    const dialog = await openPopover(
      page,
      lazy.locator('.ui-select-field__trigger'),
      'Destination',
    );
    await dialog
      .getByRole('row', { name: 'Asia' })
      .getByRole('button', { name: /Expand/ })
      .click();
    await expect(dialog.getByRole('row', { name: 'Vietnam' })).toBeVisible();
    await expect(lazy.locator('.ui-select-field__value')).toHaveText('Vietnam');
    await expect(lazy.locator('.ui-select-field__value')).not.toHaveAttribute('data-missing', /.*/);
  });

  test('UIC-SELECT-FIELD-9.2 passes axe in the dark theme with the popover open', async ({
    page,
    lab,
  }) => {
    await lab.open('select-field', { theme: 'dark', section: 'Tree choices: Single choice' });
    await openPopover(page, field(page, 'single').locator('.ui-select-field__trigger'), 'Office');
    await lab.expectAccessible('.ui-select-field__popover');
    await lab.expectAccessible();
  });

  test('UIC-SELECT-FIELD-10.2 takes a child added later into a chosen branch', async ({
    page,
    lab,
  }) => {
    await lab.open('select-field', { section: 'Tree choices: Growing branch' });
    await expect(output(page, 'growing')).toHaveText('team, alpha');
    await page.getByRole('button', { name: 'Add Blue' }).click();
    await expect(output(page, 'growing')).toHaveText('team, alpha, blue');
  });
});

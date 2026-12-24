import { expect, labField, labOutput, matrixCell, test } from './fixtures.js';
import { boxOf } from './rects.js';

test.describe('Transfer List lab', () => {
  test('UIC-TRANSFER-LIST-1.1 UIC-TRANSFER-LIST-1.3 draws every state', async ({ page, lab }) => {
    await lab.open('transfer-list');
    const cell = (state: string) => matrixCell(page, `state=${state}`);
    await expect(
      cell('chosen').locator('[data-side="chosen"] .ui-transfer-list__count'),
    ).toHaveText('2 items');
    await expect(
      cell('chosen').getByRole('grid', { name: 'Available' }).getByRole('row'),
    ).toHaveCount(3);
    await expect(cell('reorderable').getByRole('button', { name: 'Move up' })).toBeDisabled();
    await expect(cell('disabled items').getByRole('row', { name: 'Quito' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    await expect(
      cell('disabled').getByRole('searchbox', { name: 'Filter Available' }),
    ).toBeDisabled();
    await expect(cell('empty').locator('.ui-transfer-list__empty')).toHaveText([
      'No items',
      'No items',
    ]);
    const list = cell('resting').getByRole('grid', { name: 'Available' });
    await expect(list).toHaveCSS('height', '220px');
    await lab.expectAccessible();
  });

  test('UIC-TRANSFER-LIST-2.1 UIC-TRANSFER-LIST-2.2 UIC-TRANSFER-LIST-2.3 moves by button, double click and Enter', async ({
    page,
    lab,
  }) => {
    await lab.open('transfer-list');
    const columns = labField(page, 'columns');
    const hidden = columns.getByRole('grid', { name: 'Hidden columns' });
    const shown = columns.getByRole('grid', { name: 'Shown columns' });
    await hidden.getByRole('row', { name: 'Owner' }).dblclick();
    await expect(labOutput(page, 'columns')).toHaveText('name, status, owner');
    await hidden.getByRole('row', { name: 'Due date' }).click();
    await page.keyboard.press('Shift+ArrowDown');
    await expect(columns.locator('[data-side="available"] .ui-transfer-list__count')).toHaveText(
      '5 items, 2 selected',
    );
    await columns.getByRole('button', { name: 'Move selected to shown columns' }).click();
    await expect(labOutput(page, 'columns')).toHaveText('name, status, owner, due, created');
    await expect(shown.getByRole('row', { name: 'Created' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await shown.getByRole('row', { name: 'Status' }).click();
    await page.keyboard.press('Enter');
    await expect(labOutput(page, 'columns')).toHaveText('name, owner, due, created');
    await expect(hidden.getByRole('row', { name: 'Size' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  test('UIC-TRANSFER-LIST-2.4 reorders the chosen side by buttons and keyboard drag and drop', async ({
    page,
    lab,
  }) => {
    await lab.open('transfer-list');
    const columns = labField(page, 'columns');
    const shown = columns.getByRole('grid', { name: 'Shown columns' });
    await shown.getByRole('row', { name: 'Status' }).click();
    await columns.getByRole('button', { name: 'Move up' }).click();
    await expect(labOutput(page, 'columns')).toHaveText('status, name');
    await expect(columns.getByRole('button', { name: 'Move up' })).toBeDisabled();
    await shown.getByRole('row', { name: 'Status' }).focus();
    await page.keyboard.press('ArrowRight');
    await expect(shown.locator('.ui-list-view-item__drag-handle').first()).toBeFocused();
    await page.keyboard.press('Enter');
    // Spots beside the dragged row would move nothing, so the first spot offered is after Name.
    await expect(shown.locator('.ui-list-view__drop-indicator[data-drop-target]')).toHaveCount(1);
    await page.keyboard.press('Enter');
    await expect(labOutput(page, 'columns')).toHaveText('name, status');
  });

  test('UIC-TRANSFER-LIST-1.4 UIC-TRANSFER-LIST-2.2 filters a side and moves all it shows', async ({
    page,
    lab,
  }) => {
    await lab.open('transfer-list');
    const itinerary = labField(page, 'itinerary');
    await itinerary.getByRole('searchbox', { name: 'Filter Available' }).fill('LI');
    await expect(itinerary.getByRole('grid', { name: 'Available' }).getByRole('row')).toHaveCount(
      2,
    );
    await itinerary.getByRole('button', { name: 'Move all to Chosen' }).click();
    await expect(labOutput(page, 'itinerary')).toHaveText('lisbon, lima');
    await itinerary.getByRole('searchbox', { name: 'Filter Available' }).fill('zz');
    await expect(itinerary.locator('[data-side="available"] .ui-transfer-list__empty')).toHaveText(
      'No results',
    );
    await lab.expectAccessible();
  });

  test('UIC-TRANSFER-LIST-2.6 passes axe in the dark theme', async ({ page, lab }) => {
    await lab.open('transfer-list', { theme: 'dark' });
    await labField(page, 'columns').getByRole('row', { name: 'Owner' }).click();
    await lab.expectAccessible();
  });

  test('UIC-TRANSFER-LIST-1.5 UIC-TRANSFER-LIST-2.1 keeps a filtered select-all fixed in both list modes', async ({
    page,
    lab,
  }) => {
    await lab.open('transfer-list');
    const selectMatches = async (name: string, query: string, firstRow: string) => {
      const example = labField(page, name);
      const filter = example.getByRole('searchbox', { name: 'Filter Available' });
      await filter.fill(query);
      await example.getByRole('row', { name: firstRow }).press('Control+a');
      await filter.fill('');
      await example.getByRole('button', { name: 'Move selected to Chosen' }).click();
    };

    await selectMatches('itinerary', 'LI', 'Lisbon');
    await expect(labOutput(page, 'itinerary')).toHaveText('lisbon, lima');

    await selectMatches('records', 'record 00', 'Record 0001');
    await expect(labOutput(page, 'records')).toHaveText('185 chosen');
  });

  test('UIC-TRANSFER-LIST-1.5 virtualized sides render bounded rows and reach the last record', async ({
    page,
    lab,
  }) => {
    await lab.open('transfer-list');
    const records = labField(page, 'records');
    await expect(records).toHaveAttribute('data-virtualized', 'true');
    const available = records.getByRole('grid', { name: 'Available' });
    await expect(available.getByRole('row').first()).toBeVisible();
    expect(await available.getByRole('row').count()).toBeLessThan(40);
    await available.getByRole('row').first().click();
    await page.keyboard.press('End');
    await expect(available.getByRole('row', { name: 'Record 5000' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(labOutput(page, 'records')).toHaveText('1 chosen');
    await records.getByRole('button', { name: 'Move all to Chosen' }).click();
    await expect(labOutput(page, 'records')).toHaveText('5000 chosen');
    const chosen = records.getByRole('grid', { name: 'Chosen' });
    await expect(chosen.locator('.ui-transfer-list__count')).toHaveCount(0);
    await expect(records.locator('[data-side="chosen"] .ui-transfer-list__count')).toHaveText(
      '5,000 items, 4,999 selected',
    );
    expect(await chosen.getByRole('row').count()).toBeLessThan(40);
    await lab.expectAccessible('[data-lab-field="records"]');
  });
});

test('UIC-TRANSFER-LIST-3.1 keeps row handles and checkboxes left of vertically centered content', async ({
  page,
  lab,
}) => {
  await lab.open('transfer-list');
  const rows = page.locator('[data-lab-field="columns"] .ui-list-view-item');
  const count = await rows.count();
  expect(count).toBeGreaterThan(0);
  let controls = 0;
  for (let index = 0; index < count; index += 1) {
    const row = rows.nth(index);
    const content = await boxOf(row.locator('.ui-list-row-content'));
    for (const control of await row
      .locator('.ui-list-view-item__checkbox, .ui-list-view-item__drag-handle')
      .all()) {
      const box = await boxOf(control);
      expect(box.x + box.width).toBeLessThanOrEqual(content.x);
      expect(Math.abs(box.y + box.height / 2 - content.y - content.height / 2)).toBeLessThanOrEqual(
        1,
      );
      controls += 1;
    }
  }
  expect(controls).toBeGreaterThan(0);
});

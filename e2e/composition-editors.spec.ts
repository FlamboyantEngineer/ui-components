import { readFileSync } from 'node:fs';
import { expectCompositionGeometry } from './composition-geometry.js';
import { expect, labSection, test } from './fixtures.js';
import { boxOf } from './rects.js';

test('UIC-COMPOSITION-6.3 keeps editor recipes usable with reference styling at compact and wide widths', async ({
  page,
  lab,
}) => {
  for (const name of ['composition-editors', 'composition-editors-grid']) {
    const source = readFileSync(`labs/src/${name}.tsx`, 'utf8');
    expect(source).not.toMatch(/\b(?:style|className)\s*=/);
    expect(source).not.toMatch(/import\s+['"][^'"]+\.css/);
  }
  await lab.open('composition-editors');
  await expect(page.locator('#ui-lab-stylesheet')).toHaveAttribute('href', /reference\.css/);
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await expectCompositionGeometry(page, 7);
  }
});

test('UIC-COMPOSITION-6.4 validates and saves a host event draft in a compact modal', async ({
  page,
  lab,
}) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await lab.open('composition-editors');
  await labSection(page, 'Event drafts')
    .getByRole('button', { name: /^Review,/ })
    .click();
  const dialog = page.getByRole('dialog', { name: 'Edit event' });
  const title = dialog.getByRole('textbox', { name: 'Title', exact: true });
  await title.fill('');
  await expect(dialog.getByRole('button', { name: 'Save', exact: true })).toBeDisabled();
  await title.fill('Planning');
  const geometry = await dialog.evaluate((element) => ({
    width: element.clientWidth,
    scroll: element.scrollWidth,
  }));
  expect(geometry.scroll).toBeLessThanOrEqual(geometry.width + 1);
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(
    labSection(page, 'Event drafts').getByRole('button', { name: /^Planning,/ }),
  ).toBeVisible();
});

test('UIC-COMPOSITION-6.4 preserves selected-row scope and raw source cancellation', async ({
  page,
  lab,
}) => {
  await lab.open('composition-editors');
  const table = labSection(page, 'Selected row actions');
  const selected = table.getByRole('row', { name: 'Maple', exact: true }).getByRole('checkbox');
  await selected.focus();
  await selected.press('Space');
  await table.getByRole('textbox', { name: 'Group for selected rows' }).fill('Woodland');
  await table.getByRole('button', { name: 'Set group', exact: true }).click();
  await table.getByRole('button', { name: 'Export selected rows' }).click();
  await expect(table.getByLabel('CSV preview')).toContainText('Maple,Woodland');
  await expect(table.getByLabel('CSV preview')).not.toContainText('Mint');
  const formula = labSection(page, 'Raw source editing');
  const raw = formula.getByRole('textbox', { name: 'Raw cell content' });
  await raw.fill('=2+2');
  await formula.getByRole('button', { name: 'Apply', exact: true }).click();
  await expect(formula.getByText('A1: =2+2', { exact: true })).toBeVisible();
  await raw.fill('=3+3');
  await raw.press('Escape');
  await expect(raw).toHaveValue('=2+2');
});

test('UIC-COMPOSITION-6.4 composes asynchronous asset selection with proportional placement', async ({
  page,
  lab,
}) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await lab.open('composition-editors');
  const placement = labSection(page, 'Asset placement');
  await placement.getByRole('row', { name: 'Sample image', exact: true }).click();
  await placement.getByRole('button', { name: 'Insert', exact: true }).click();
  await placement.getByRole('textbox', { name: 'Alternative text' }).fill('A sample');
  await placement.getByRole('textbox', { name: 'Width', exact: true }).fill('400');
  await placement.getByRole('textbox', { name: 'Width', exact: true }).press('Tab');
  await expect(placement.getByRole('textbox', { name: 'Height', exact: true })).toHaveValue('300');
  await placement.getByRole('button', { name: 'Place image' }).click();
  await expect(
    placement.getByText('Sample image: A sample, 400 pixels, start', { exact: true }),
  ).toBeVisible();
  await expectCompositionGeometry(page, 7);
});

test("UIC-COMPOSITION-6.4 switches a typed row's numeric field and bounds host-owned rows", async ({
  page,
  lab,
}) => {
  await lab.open('composition-editors');
  const rows = labSection(page, 'Typed rows');
  await rows.getByRole('button', { name: /Step 1 kind/ }).click();
  await page.getByRole('option', { name: 'Repeat', exact: true }).click();
  const count = rows.getByRole('textbox', { name: 'Count', exact: true });
  await expect(count).toHaveValue('3');
  await expect(rows.getByRole('textbox', { name: 'Duration (s)' })).toHaveCount(0);
  await count.fill('40');
  await count.press('Tab');
  await expect(rows).toContainText('Enter 20 or less.');
  await expect(rows.getByRole('textbox', { name: 'Target (%)' })).toHaveValue('80');

  const add = rows.getByRole('button', { name: 'Add step', exact: true });
  await add.click();
  await expect(rows.getByRole('button', { name: /Step 3 kind/ })).toBeFocused();
  await add.click();
  await add.click();
  await expect(add).toBeDisabled();
  await rows.getByRole('button', { name: 'Remove step 1', exact: true }).click();
  await expect(rows.getByRole('button', { name: /Step 1 kind/ })).toBeFocused();
  await expect(rows.getByRole('textbox', { name: 'Target (%)' })).toHaveValue('80');

  await rows.getByText('Lock sequence').click();
  await expect(rows.getByRole('textbox', { name: 'Target (%)' })).toBeDisabled();
  await expect(rows.getByRole('textbox', { name: 'Target (%)' })).toHaveValue('80');
  await expect(add).toBeDisabled();
});

test('UIC-COMPOSITION-6.4 stands buttons on the line of the fields beside them', async ({
  page,
  lab,
}) => {
  await lab.open('composition-editors');
  for (const [section, fieldName, buttonName] of [
    ['Raw source editing', 'Cell reference', 'Apply'],
    ['Selected row actions', 'Group for selected rows', 'Set group'],
  ] as const) {
    const scope = labSection(page, section);
    const field = await boxOf(scope.getByRole('textbox', { name: fieldName }));
    const button = await boxOf(scope.getByRole('button', { name: buttonName, exact: true }));
    expect(Math.abs(field.y + field.height - button.y - button.height), section).toBeLessThan(2);
  }
});

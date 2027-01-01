import { expect, test } from './fixtures.js';

test('UIC-CHART-18.2 UIC-CHART-18.3 draws states as steps or segments with their names', async ({
  page,
  lab,
}) => {
  await lab.open('chart', { section: 'State channels' });
  const chart = page.getByRole('figure', { name: 'Power-up' });
  const mode = chart.getByRole('region', { name: 'Mode' });
  await mode.scrollIntoViewIfNeeded();
  await expect(mode.locator('.ui-linked-line-chart__states')).toHaveAttribute(
    'data-style',
    'steps',
  );
  await expect(mode.locator('.ui-chart-axis__label', { hasText: 'Fault' })).toBeVisible();
  await expect(
    mode.locator('.ui-linked-line-chart__state-name[data-tone="danger"]', { hasText: 'Fault' }),
  ).toBeVisible();
  const enable = chart.getByRole('region', { name: 'Enable' });
  await expect(enable.locator('.ui-linked-line-chart__state[data-floating]')).toHaveCount(1);
  const readings = chart.getByRole('table');
  await expect(readings.getByRole('row').filter({ hasText: 'Cursor B' })).toContainText('Fault');

  await page.getByRole('switch', { name: 'Mode as segments' }).press('Space');
  await expect(mode.locator('.ui-linked-line-chart__states')).toHaveAttribute(
    'data-style',
    'segments',
  );
  await expect(mode.locator('.ui-linked-line-chart__segment[data-state="2"]')).toHaveCount(1);
  await expect(mode.locator('.ui-linked-line-chart__state-name', { hasText: 'Run' })).toHaveCount(
    2,
  );
  await expect(mode.locator('.ui-chart-axis__label', { hasText: 'Fault' })).toHaveCount(0);
});

test('UIC-CHART-18.5 UIC-CHART-18.6 decodes a bus in the reader’s radix and marks where lines are read', async ({
  page,
  lab,
}) => {
  await lab.open('chart', { section: 'SPI bus' });
  const chart = page.getByRole('figure', { name: 'SPI transfers' });
  const bytes = chart.getByRole('region', { name: 'MOSI data' });
  await bytes.scrollIntoViewIfNeeded();
  await expect(
    bytes.locator('.ui-linked-line-chart__state-name', { hasText: '0x9F' }),
  ).toBeVisible();
  // A pointer opens the radix on the bus's axis, left of the plot.
  await bytes.getByRole('group', { name: 'MOSI data' }).click({
    button: 'right',
    position: { x: 8, y: 30 },
  });
  await page.getByRole('menuitemradio', { name: 'Decimal', exact: true }).click();
  await expect(
    bytes.locator('.ui-linked-line-chart__state-name', { hasText: '159' }),
  ).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Dec' })).toBeChecked();

  const mosi = chart.getByRole('region', { name: 'MOSI', exact: true });
  // One point a rising clock edge: 8 bits in each of five bytes.
  await expect(mosi.locator('.ui-linked-line-chart__sample-point')).toHaveCount(40);
  const miso = chart.getByRole('region', { name: 'MISO', exact: true });
  await expect(miso.locator('.ui-linked-line-chart__sample-point')).toHaveCount(40);
  await page.getByRole('radio', { name: 'Diamond' }).click();
  await page.getByRole('radio', { name: 'Warning' }).click();
  await expect(mosi.locator('.ui-linked-line-chart__sample-point').first()).toHaveAttribute(
    'data-shape',
    'diamond',
  );
  await expect(mosi.locator('.ui-linked-line-chart__sample-point').first()).toHaveAttribute(
    'data-tone',
    'warning',
  );
});

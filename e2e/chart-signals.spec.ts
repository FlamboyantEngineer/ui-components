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

test('UIC-CHART-15.10 draws an I2C capture as named rows whose gutter opens each row’s menu', async ({
  page,
  lab,
}) => {
  await lab.open('chart', { section: 'I2C bus' });
  const chart = page.getByRole('figure', { name: 'I2C transaction' });
  const rows = chart.getByRole('region', { name: 'I2C transaction' });
  await rows.scrollIntoViewIfNeeded();
  await expect(rows.locator('.ui-linked-line-chart__row-name')).toHaveText([
    'SCL',
    'SDA',
    'SDA data',
  ]);
  await expect(rows.locator('.ui-linked-line-chart__row-separator')).toHaveCount(2);
  await expect(
    rows.locator('.ui-linked-line-chart__state-name', { hasText: '0x50' }).first(),
  ).toBeVisible();
  // A pointer in the decoded row's gutter opens its radix.
  const name = rows.locator('.ui-linked-line-chart__row-name', { hasText: 'SDA data' });
  await name.click({ button: 'right' });
  await page.getByRole('menuitemradio', { name: 'Decimal', exact: true }).click();
  await expect(
    rows.locator('.ui-linked-line-chart__state-name', { hasText: '80' }).first(),
  ).toBeVisible();

  await lab.open('chart', { section: 'State channels' });
  await page.getByRole('radio', { name: 'Rows' }).click();
  const power = page.getByRole('figure', { name: 'Power-up' });
  const supply = power
    .locator('.ui-linked-line-chart__series')
    .filter({ has: page.locator('.ui-linked-line-chart__row-name', { hasText: 'Supply (V)' }) });
  // The supply's row fits its samples and labels its first and last nice tick.
  await expect(supply.locator('.ui-chart-axis__label')).toHaveText(['0', '3']);
});

test('UIC-CHART-15.11 sets an axis range from its gutter in a compact dialog', async ({
  page,
  lab,
}) => {
  await lab.open('chart', { section: 'State channels' });
  const supply = page.getByRole('region', { name: 'Supply' });
  await supply.scrollIntoViewIfNeeded();
  await supply
    .getByRole('group', { name: 'Supply' })
    .click({ button: 'right', position: { x: 8, y: 40 } });
  await page.getByRole('menuitem', { name: 'Set range…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Set range' });
  const minimum = dialog.getByRole('textbox', { name: 'Minimum' });
  const maximum = dialog.getByRole('textbox', { name: 'Maximum' });
  await expect(minimum).toBeFocused();
  // The bounds sit side by side.
  const [low, high] = [await minimum.boundingBox(), await maximum.boundingBox()];
  expect(high?.y).toBe(low?.y);
  expect(high?.x ?? 0).toBeGreaterThan((low?.x ?? 0) + (low?.width ?? 0));
  // Typing replaces the selected minimum; Control+Enter applies the typed maximum.
  await page.keyboard.type('1');
  await page.keyboard.press('Tab');
  await page.keyboard.type('2.5');
  await page.keyboard.press('Control+Enter');
  await expect(dialog).toBeHidden();
  await expect(
    supply.locator('.ui-chart-axis[data-position="left"] .ui-chart-axis__label'),
  ).toHaveText(['1.0', '1.5', '2.0', '2.5']);
});

test('UIC-CHART-19.2 follows streaming rows, holds a moved view and follows again on Live', async ({
  page,
  lab,
}) => {
  await page.clock.install();
  await lab.open('chart', { section: 'Live capture' });
  const capture = page.locator('[data-lab-case="live-capture"]');
  const viewport = capture.getByRole('group', { name: 'Bench streams' });
  const live = capture.getByRole('button', { name: 'Live' });
  await viewport.scrollIntoViewIfNeeded();
  await expect(live).toHaveAttribute('aria-pressed', 'true');
  // A young stream fills the window from its oldest sample.
  await page.clock.runFor(3000);
  await expect(viewport).toHaveAttribute('data-range-end', '10');
  await page.clock.runFor(10_000);
  await expect(viewport).not.toHaveAttribute('data-range-end', '10');
  // A pan holds the view while the streams go on.
  await viewport.press('ArrowLeft');
  await expect(live).toHaveAttribute('aria-pressed', 'false');
  const held = await viewport.getAttribute('data-range-end');
  await page.clock.runFor(2000);
  await expect(viewport).toHaveAttribute('data-range-end', held ?? '');
  await live.click();
  await expect(live).toHaveAttribute('aria-pressed', 'true');
  await expect(viewport).not.toHaveAttribute('data-range-end', held ?? '');
});

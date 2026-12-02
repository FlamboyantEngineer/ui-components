import { expect, test } from './fixtures.js';

test('UIC-CHART-15.5 UIC-CHART-15.6 moves a host Start cursor across one overlay plot', async ({
  page,
  lab,
}) => {
  await lab.open('chart');
  const chart = page.getByRole('figure', { name: 'Pulse capture' });
  const overlay = chart.getByRole('region', { name: 'Pulse capture' });
  await overlay.scrollIntoViewIfNeeded();
  await expect(overlay.locator('svg.ui-chart__plot')).toHaveCount(1);
  await expect(overlay.locator('.ui-linked-line-chart__y-axis')).toHaveCount(2);
  const legend = chart.locator('.ui-linked-line-chart__legend-group');
  await expect(legend).toHaveCount(2);
  const plotBox = await overlay.locator('svg.ui-chart__plot').boundingBox();
  const legendBox = await legend.first().boundingBox();
  expect((legendBox?.x ?? 0) >= (plotBox?.x ?? 0) + (plotBox?.width ?? 0) - 1).toBe(true);
  await expect(chart.getByRole('table')).toHaveCount(0);

  const start = overlay.getByRole('slider', { name: 'Start', exact: true });
  const before = Number(await start.getAttribute('data-coordinate'));
  const reference = overlay.locator('[data-key="voltage"] .ui-linked-line-chart__comparison');
  const path = await reference.getAttribute('d');
  await start.focus();
  await page.keyboard.press('Shift+ArrowRight');
  await expect
    .poll(async () => Number(await start.getAttribute('data-coordinate')))
    .toBeGreaterThan(before);
  await expect(reference).not.toHaveAttribute('d', path ?? '');
  await page.keyboard.press('Delete');
  await expect(start).toBeVisible();

  const table = page.locator('.overlay-capture .readings');
  await table.getByRole('button', { name: 'Peak', exact: true }).click();
  await expect(overlay.locator('.ui-linked-line-chart__sample-ring')).toHaveCount(2);
  await overlay.getByRole('slider', { name: 'A', exact: true }).focus();
  await expect(table.locator('tr[aria-current]')).toHaveAttribute('data-row', 'cursor:A');

  await chart.getByRole('button', { name: 'Band' }).first().click();
  await expect(overlay.locator('[data-key="voltage"] .ui-linked-line-chart__envelope')).toHaveCount(
    0,
  );
  await expect(overlay.locator('[data-key="current"] .ui-linked-line-chart__envelope')).toHaveCount(
    1,
  );

  await overlay
    .getByRole('group', { name: 'Pulse capture' })
    .click({ button: 'right', position: { x: 600, y: 120 } });
  await page.getByRole('menuitem', { name: 'Move Start here' }).click();
  await expect
    .poll(async () => Number(await start.getAttribute('data-coordinate')))
    .toBeGreaterThan(30e-6);
});

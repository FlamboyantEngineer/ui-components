import type { Locator, Page } from '@playwright/test';
import { expect, type LabFixture, test } from './fixtures.js';

test('UIC-CHART-15.5 UIC-CHART-15.6 moves a host Start cursor across one overlay plot', async ({
  page,
  lab,
}) => {
  await lab.open('chart', { section: 'Overlay capture' });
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

async function openOverlay(page: Page, lab: LabFixture) {
  await lab.open('chart', { section: 'Overlay capture' });
  const overlay = page
    .getByRole('figure', { name: 'Pulse capture' })
    .getByRole('region', { name: 'Pulse capture' });
  await overlay.scrollIntoViewIfNeeded();
  const viewport = overlay.locator('.ui-chart__viewport');
  const status = page.locator('.overlay-capture output').filter({ hasText: /^Y /u });
  return { overlay, viewport, status };
}

/** A Ctrl+wheel notch toward the reader, which zooms in, at a point on the page. */
async function ctrlWheel(page: Page, at: { x: number; y: number }, deltaY = -100) {
  await page.mouse.move(at.x, at.y);
  await page.keyboard.down('Control');
  await page.mouse.wheel(0, deltaY);
  await page.keyboard.up('Control');
}

/** A point inside an axis's gutter: its strip ends at its axis line, under its right-aligned title. */
async function gutterPoint(overlay: Locator, index: number) {
  const title = await overlay.locator('.ui-linked-line-chart__axis-title').nth(index).boundingBox();
  const plot = await overlay.locator('svg.ui-chart__plot').boundingBox();
  if (!title || !plot) throw new Error('The overlay has not laid out.');
  return { x: title.x + title.width - 6, y: plot.y + plot.height / 2 };
}

const verticalExtent = (trace: Locator) =>
  trace.evaluate((path: SVGGraphicsElement) => {
    const box = path.getBBox();
    return { top: box.y, height: box.height };
  });

const traceOf = (overlay: Locator, key: string) =>
  overlay.locator(`[data-key="${key}"] .ui-linked-line-chart__line`).first();

test('UIC-CHART-15.7 Ctrl+wheel over one gutter zooms only that axis and keeps the x range', async ({
  page,
  lab,
}) => {
  const { overlay, viewport, status } = await openOverlay(page, lab);
  await expect(status).toHaveText('Y axes at full range');
  const axes = overlay.locator('.ui-linked-line-chart__y-axis');
  await expect(axes).toHaveCount(2);
  const volts = await axes.nth(0).textContent();
  const amps = await axes.nth(1).textContent();
  const range = [
    await viewport.getAttribute('data-range-start'),
    await viewport.getAttribute('data-range-end'),
  ];
  const voltageTrace = await verticalExtent(traceOf(overlay, 'voltage'));

  await ctrlWheel(page, await gutterPoint(overlay, 1));
  await expect(status).toHaveText(/^Y ranges: current -?\d/u);
  await expect(axes.nth(1)).not.toHaveText(amps ?? '');
  await expect(axes.nth(0)).toHaveText(volts ?? '');
  // A wider zoomed label may widen the gutters once, which moves x pixels but no y pixel.
  const voltageZoomed = await verticalExtent(traceOf(overlay, 'voltage'));
  expect(voltageZoomed.top).toBeCloseTo(voltageTrace.top, 0);
  expect(voltageZoomed.height).toBeCloseTo(voltageTrace.height, 0);
  await expect(viewport).toHaveAttribute('data-range-start', range[0] ?? '');
  await expect(viewport).toHaveAttribute('data-range-end', range[1] ?? '');

  await ctrlWheel(page, await gutterPoint(overlay, 0));
  await expect(status).toHaveText(/^Y ranges: current .*, volts /u);
  const zoomed = await status.textContent();

  const plot = await overlay.locator('svg.ui-chart__plot').boundingBox();
  await ctrlWheel(page, { x: (plot?.x ?? 0) + (plot?.width ?? 0) / 2, y: (plot?.y ?? 0) + 100 });
  await expect(viewport).not.toHaveAttribute('data-range-start', range[0] ?? '');
  await expect(status).toHaveText(zoomed ?? '');
});

test('UIC-CHART-15.7 channels sharing an axis zoom together and the plot menu resets them', async ({
  page,
  lab,
}) => {
  const { overlay, viewport, status } = await openOverlay(page, lab);
  const probe = page.getByRole('switch', { name: 'Second voltage probe (shares the V axis)' });
  await probe.focus();
  await page.keyboard.press('Space');
  await expect(overlay.locator('.ui-linked-line-chart__y-axis')).toHaveCount(2);
  const before = {
    voltage: await traceOf(overlay, 'voltage').getAttribute('d'),
    probe: await traceOf(overlay, 'probe').getAttribute('d'),
    current: await traceOf(overlay, 'current').getAttribute('d'),
  };
  await ctrlWheel(page, await gutterPoint(overlay, 0));
  await ctrlWheel(page, await gutterPoint(overlay, 0));
  await expect(status).toHaveText(/^Y ranges: volts [^,]+$/u);
  await expect(traceOf(overlay, 'voltage')).not.toHaveAttribute('d', before.voltage ?? '');
  await expect(traceOf(overlay, 'probe')).not.toHaveAttribute('d', before.probe ?? '');
  await expect(traceOf(overlay, 'current')).toHaveAttribute('d', before.current ?? '');

  await ctrlWheel(page, await gutterPoint(overlay, 0), 100);
  await expect(status).toHaveText(/^Y ranges: volts [^,]+$/u);

  // The keyboard's plot menu holds every axis action that a pointer finds on the axes.
  await viewport.focus();
  await page.keyboard.press('Shift+F10');
  await page.getByRole('menuitem', { name: 'Reset vertical axes' }).click();
  await expect(status).toHaveText('Y axes at full range');
  await expect(traceOf(overlay, 'voltage')).toHaveAttribute('d', before.voltage ?? '');
});

test('UIC-CHART-15.7 a wheel without Ctrl over a gutter scrolls the page', async ({
  page,
  lab,
}) => {
  const { overlay, status } = await openOverlay(page, lab);
  const top = await page.evaluate(() => window.scrollY);
  const gutter = await gutterPoint(overlay, 0);
  await page.mouse.move(gutter.x, gutter.y);
  await page.mouse.wheel(0, 200);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(top);
  await expect(status).toHaveText('Y axes at full range');
});

test('UIC-CHART-15.8 UIC-CHART-15.9 a Ctrl+drag moves one axis and its zero snaps to the middle', async ({
  page,
  lab,
}) => {
  const { overlay, viewport, status } = await openOverlay(page, lab);
  const amps = await overlay.locator('.ui-linked-line-chart__y-axis').nth(1).textContent();
  const volts = await gutterPoint(overlay, 0);

  await page.mouse.click(volts.x, volts.y, { button: 'right' });
  const menu = page.getByRole('menu');
  await expect(menu.getByRole('menuitem')).toHaveText([
    'Center zero',
    'Align zero with Current (A)',
    'Reset axis',
  ]);
  await menu.getByRole('menuitem', { name: 'Center zero' }).click();
  await expect(status).toHaveText(/^Y ranges: volts -(\S+) to \1$/u);
  const centered = await status.textContent();

  // Held within 8 pixels of the middle, zero stays there and the guide shows it.
  await page.mouse.move(volts.x, volts.y);
  await page.keyboard.down('Control');
  await page.mouse.down();
  await page.mouse.move(volts.x, volts.y + 5, { steps: 5 });
  await expect(viewport).toHaveAttribute('data-gesture', 'move-axis');
  await expect(overlay.locator('.ui-linked-line-chart__zero-guide')).toHaveCount(1);
  await expect(status).toHaveText(centered ?? '');
  await page.keyboard.down('Alt');
  await page.mouse.move(volts.x, volts.y + 6, { steps: 2 });
  await expect(overlay.locator('.ui-linked-line-chart__zero-guide')).toHaveCount(0);
  await expect(status).not.toHaveText(centered ?? '');
  await page.keyboard.up('Alt');
  await page.mouse.move(volts.x, volts.y + 60, { steps: 5 });
  await page.mouse.up();
  await page.keyboard.up('Control');
  await expect(overlay.locator('.ui-linked-line-chart__zero-guide')).toHaveCount(0);
  await expect(status).toHaveText(/^Y ranges: volts [^,]+$/u);
  await expect(overlay.locator('.ui-linked-line-chart__y-axis').nth(1)).toHaveText(amps ?? '');
});

test('UIC-CHART-15.9 the menu below the plot holds the x axis entries', async ({ page, lab }) => {
  const { overlay } = await openOverlay(page, lab);
  const plot = await overlay.locator('svg.ui-chart__plot').boundingBox();
  if (!plot) throw new Error('The overlay has not laid out.');
  await page.mouse.click(plot.x + plot.width / 2, plot.y + plot.height - 8, { button: 'right' });
  await expect(page.getByRole('menu').getByRole('menuitem')).toHaveText([
    'Zoom between cursors',
    'Reset view',
  ]);
});

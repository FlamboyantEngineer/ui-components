import type { Page } from '@playwright/test';
import { requireDefined } from '../src/utils/require-defined.js';
import { expect, labDemo, matrixCell, test } from './fixtures.js';

test('UIC-CHART-2.1 UIC-CHART-3.1 UIC-CHART-3.2 keeps numeric and text identities distinct after reordering', async ({
  page,
  lab,
}) => {
  await lab.open('chart', { section: 'Typed identities' });
  const demo = page.locator('[data-lab-demo="typed-keys"]');
  const numeric = demo.getByRole('button', { name: 'Numeric series' });
  const text = demo.getByRole('button', { name: 'Text series' });
  const hidden = demo.locator('[data-lab-output="typed-hidden"]');
  await numeric.click();
  await expect(hidden).toHaveText('number 1');
  await demo.getByRole('button', { name: 'Reverse typed entries' }).click();
  await expect(numeric).toHaveAttribute('aria-pressed', 'false');
  await expect(text).toHaveAttribute('aria-pressed', 'true');
  await expect(demo.locator(':scope > svg .ui-chart-axis__label')).toHaveText([
    'Text 1',
    'Number 1',
  ]);
  await numeric.click();
  await text.click();
  await expect(hidden).toHaveText('string 1');
  // A bar keeps its element, and its series, when the series reorder.
  const bar = demo.getByRole('img', { name: 'Text series, Second: 5' });
  await bar.evaluate((element) => element.setAttribute('data-lab-mark', 'kept'));
  const series = await bar.getAttribute('data-series');
  await demo.getByRole('button', { name: 'Reverse typed entries' }).click();
  await expect(demo.locator('[data-lab-mark="kept"]')).toHaveAccessibleName(
    'Text series, Second: 5',
  );
  await expect(demo.locator('[data-lab-mark="kept"]')).not.toHaveAttribute(
    'data-series',
    series ?? '',
  );
});
const tooltip = (page: Page) => page.locator('.ui-chart__tooltip');

test.describe('Chart lab', () => {
  test('UIC-CHART-1.1 UIC-CHART-3.2 UIC-CHART-4.6 UIC-CHART-5.1 UIC-CHART-5.2 UIC-CHART-8.1 draws grouped and stacked bars both ways', async ({
    page,
    lab,
  }) => {
    await lab.open('chart', { section: 'Bar layouts' });
    await expect(
      page.locator('table[data-lab-matrix="layout orientation"] td[data-lab-cell]'),
    ).toHaveCount(4);
    const grouped = matrixCell(page, 'layout=grouped orientation=vertical');
    const figure = grouped.getByRole('figure', { name: 'Crates by quarter' });
    await expect(figure).toHaveAttribute('data-layout', 'grouped');
    await expect(figure.locator('.ui-bar-chart__bar')).toHaveCount(12);
    await expect(figure.locator('.ui-chart__plot')).toHaveAttribute('width', '420');
    await expect(figure.locator('.ui-chart-axis__grid').first()).toBeAttached();
    const fills = await figure
      .locator('.ui-bar-chart__bar')
      .evaluateAll((bars) => bars.slice(0, 3).map((bar) => getComputedStyle(bar).fill));
    expect(new Set(fills).size).toBe(3);
    const stacked = matrixCell(page, 'layout=stacked orientation=horizontal').getByRole('figure');
    await expect(stacked).toHaveAttribute('data-orientation', 'horizontal');
    const [first, second] = await stacked
      .locator('.ui-bar-chart__bar')
      .evaluateAll((bars) => bars.slice(0, 2).map((bar) => bar.getBoundingClientRect()));
    expect(Math.abs(requireDefined(first).right - requireDefined(second).left)).toBeLessThan(1.5);
  });

  test('UIC-CHART-2.1 keeps the legend to show a hidden series left alone', async ({
    page,
    lab,
  }) => {
    await lab.open('chart', { section: 'Controlled legend and view' });
    const demo = page.locator('[data-lab-demo="shrinking"]');
    await demo.getByRole('button', { name: 'Pears' }).click();
    await demo.getByRole('button', { name: 'Remove Apples' }).click();
    const pears = demo.getByRole('button', { name: 'Pears' });
    await expect(pears).toHaveAttribute('aria-pressed', 'false');
    await pears.click();
    await expect(demo.getByRole('img', { name: /^Pears/ })).toHaveCount(4);
    await lab.expectAccessible('[data-lab-demo="shrinking"]');
  });

  test('UIC-CHART-6.4 lists every reading with all series hidden', async ({ page, lab }) => {
    await lab.open('chart', { section: 'States' });
    const table = page.locator('[data-lab-demo="all-hidden"]').getByRole('table');
    await expect(table.getByRole('row')).toHaveCount(9);
    await expect(table.getByRole('row').nth(1)).toHaveText('0104');
  });

  test('UIC-CHART-4.3 moves between unevenly sampled series by x', async ({ page, lab }) => {
    await lab.open('chart', { section: 'Line charts' });
    const figure = page.locator('[data-lab-demo="uneven"]').getByRole('figure');
    await figure.getByRole('img', { name: 'Hourly reading, 24: 16' }).focus();
    await page.keyboard.press('ArrowDown');
    await expect(figure.getByRole('img', { name: 'Spot check, 24: 12' })).toBeFocused();
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowUp');
    await expect(figure.getByRole('img', { name: 'Hourly reading, 0: 10' })).toBeFocused();
    // The reading without a usable hour neither draws nor stretches the value axis.
    await expect(figure.locator('.ui-line-chart__point')).toHaveCount(10);
    await expect(figure.locator('.ui-chart-axis__label').filter({ hasText: '400' })).toHaveCount(0);
    await lab.expectAccessible('[data-lab-demo="uneven"]');
  });

  test('UIC-CHART-4.2 UIC-CHART-4.3 UIC-CHART-4.4 names, focuses and describes each value', async ({
    page,
    lab,
  }) => {
    await lab.open('chart', { section: 'Bar layouts' });
    const figure = matrixCell(page, 'layout=grouped orientation=vertical').getByRole('figure');
    const apples = figure.getByRole('img', { name: 'Apples, Q1: 42' });
    await apples.focus();
    await expect(apples).toHaveAttribute('data-active', 'true');
    await expect(tooltip(page)).toBeVisible();
    await expect(tooltip(page)).toContainText('Q1');
    await expect(tooltip(page).locator('.ui-chart__tooltip-value')).toHaveText('42');
    await page.keyboard.press('ArrowRight');
    await expect(figure.getByRole('img', { name: 'Apples, Q2: 55' })).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(figure.getByRole('img', { name: 'Pears, Q2: 31' })).toBeFocused();
    await expect(tooltip(page).locator('.ui-chart__tooltip-label')).toHaveText('Pears');
    await page.keyboard.press('Escape');
    await expect(tooltip(page)).toHaveCount(0);
    await figure.getByRole('img', { name: 'Plums, Q3: 26' }).hover();
    await expect(tooltip(page).locator('.ui-chart__tooltip-value')).toHaveText('26');
    await page.mouse.move(0, 0);
    await expect(tooltip(page)).toHaveCount(0);
  });

  test('UIC-CHART-1.3 UIC-CHART-2.1 UIC-CHART-2.3 toggles series and the table view', async ({
    page,
    lab,
  }) => {
    await lab.open('chart', { section: 'Controlled legend and view' });
    const controlled = labDemo(page, 'controlled');
    const output = controlled.locator('[data-lab-output="hidden"]');
    await expect(output).toHaveText('Hidden: plums; view: chart');
    await expect(controlled.locator('.ui-bar-chart__bar')).toHaveCount(8);
    await controlled.getByRole('button', { name: 'Plums' }).click();
    await expect(output).toHaveText('Hidden: none; view: chart');
    await expect(controlled.locator('.ui-bar-chart__bar')).toHaveCount(12);
    await page.keyboard.press('ArrowLeft');
    await expect(controlled.getByRole('button', { name: 'Pears' })).toBeFocused();
    await page.keyboard.press('Space');
    await expect(output).toHaveText('Hidden: pears; view: chart');
    await controlled.getByRole('button', { name: 'Show as table' }).click();
    await expect(output).toHaveText('Hidden: pears; view: table');
    const table = controlled.getByRole('table', { name: 'Crates by quarter' });
    await expect(table.getByRole('row').first()).toHaveText('CategoryApplesPearsPlums');
    await expect(controlled.getByRole('figure')).toHaveAttribute('data-view', 'table');
    await lab.expectAccessible();
  });

  test('UIC-CHART-6.1 UIC-CHART-6.2 draws lines and areas over dates and numbers', async ({
    page,
    lab,
  }) => {
    await lab.open('chart', { section: 'Line charts' });
    const area = matrixCell(page, 'variant=area').getByRole('figure', { name: 'Sprint burndown' });
    await expect(area).toHaveAttribute('data-variant', 'area');
    await expect(area.locator('.ui-line-chart__area')).toHaveCount(2);
    await expect(area.locator('.ui-line-chart__line').first()).toHaveAttribute('d', /M.*M/);
    await expect(area.getByRole('img', { name: 'Remaining, Mar 2, 2026: 40' })).toBeAttached();
    await expect(area.locator('.ui-chart-axis[data-position="bottom"]')).toContainText('Mar 8');
    const line = matrixCell(page, 'variant=line').locator('.ui-line-chart__line').first();
    expect(await line.evaluate((node) => getComputedStyle(node).fill)).toBe('none');
    await expect(
      labDemo(page, 'numeric').getByRole('img', { name: 'Build minutes, 1,201: 6.2' }),
    ).toBeAttached();
  });

  test('UIC-CHART-7.1 UIC-CHART-4.4 draws donut slices around the total', async ({ page, lab }) => {
    await lab.open('chart', { section: ['Donuts', 'Large amounts'] });
    const donut = matrixCell(page, 'data=results').getByRole('figure', { name: 'Run results' });
    await expect(donut.locator('.ui-donut-chart__slice')).toHaveCount(4);
    await expect(donut.locator('.ui-donut-chart__total')).toHaveText('231 total');
    const passed = donut.getByRole('img', { name: 'Passed: 214, 92.6%' });
    await passed.hover({ position: { x: 110, y: 12 } });
    await expect(tooltip(page).locator('.ui-chart__tooltip-value')).toHaveText('214 (92.6%)');
    const box = await donut.locator('.ui-chart__plot').boundingBox();
    expect([box?.width, box?.height]).toEqual([160, 160]);
    await expect(matrixCell(page, 'data=small').locator('.ui-chart__plot')).toHaveAttribute(
      'width',
      '96',
    );
    const large = page.getByRole('figure', { name: 'Large amounts' });
    await expect(large.getByRole('img', { name: /50%$/ })).toHaveCount(2);
    await expect(large.locator('.ui-donut-chart__slice').first()).toHaveAttribute(
      'd',
      /A80,80 0 0 1 80,160/,
    );
    const stacked = page.getByRole('figure', { name: 'Large stacked amounts' });
    const sizes = await stacked
      .locator('.ui-bar-chart__bar')
      .evaluateAll((bars) =>
        bars.map((bar) => [bar.getAttribute('y'), bar.getAttribute('height')]),
      );
    expect(sizes).toHaveLength(4);
    for (const size of sizes)
      expect(size.every((value) => Number.isFinite(Number(value)))).toBe(true);
    expect(sizes[0]?.[1]).toBe(sizes[1]?.[1]);
  });

  test('UIC-CHART-1.2 UIC-CHART-4.5 shows a summary, a table and an empty chart', async ({
    page,
    lab,
  }) => {
    await lab.open('chart', { section: ['States', 'Custom drawing'] });
    await expect(matrixCell(page, 'state=summary').locator('.ui-chart__summary')).toBeVisible();
    await expect(matrixCell(page, 'state=summary').locator('.ui-chart__summary')).toHaveText(
      '2 series, 8 values, from 24 to 61',
    );
    await expect(matrixCell(page, 'state=table').getByRole('table')).toBeVisible();
    const empty = matrixCell(page, 'state=empty').getByRole('figure');
    await expect(empty).toHaveAttribute('data-empty', 'true');
    await expect(empty.locator('.ui-chart__empty')).toHaveText('No data');
    await expect(labDemo(page, 'custom').locator('.ui-chart__summary')).toBeVisible();
  });
});

test('UIC-CHART-1.4 a custom chart owns its empty state through isEmpty', async ({ page, lab }) => {
  await lab.open('chart', { section: 'Custom drawing' });
  const chart = page.locator('[data-lab-demo="custom"]');
  await expect(chart).not.toHaveAttribute('data-empty');
  await expect(chart.getByRole('group', { name: 'Room use cells' })).toBeVisible();
  await page.getByRole('switch', { name: 'No readings yet' }).press('Space');
  await expect(chart).toHaveAttribute('data-empty', 'true');
  await expect(chart.locator('.ui-chart__summary')).toHaveText('No readings yet');
  await expect(chart.locator('[data-lab-custom-empty]')).toBeVisible();
  await expect(chart.getByRole('group', { name: 'Room use cells' })).toHaveCount(0);
  await expect(chart.locator('.ui-chart-legend')).toHaveCount(0);
  await lab.expectAccessible('[data-lab-demo="custom"]');
  await chart.getByRole('button', { name: 'Show as table' }).click();
  await expect(chart.getByRole('table').getByRole('row')).toHaveCount(1);
  await chart.getByRole('button', { name: 'Show as table' }).click();
  await page.getByRole('switch', { name: 'No readings yet' }).press('Space');
  await expect(chart).not.toHaveAttribute('data-empty');
  await expect(chart.getByRole('img', { name: 'Lab B, 16:00: 9 people' })).toBeVisible();
});

test('UIC-CHART-6.5 breaks lines at null values, skips them by keyboard and connects on request', async ({
  page,
  lab,
}) => {
  await lab.open('chart', { section: 'Missing values' });
  const demo = page.locator('[data-lab-demo="missing-values"]');
  const north = demo.locator('.ui-line-chart__line[data-series="0"]');
  await expect(north).toHaveAttribute('d', /^M[^M]+M[^M]+$/);
  await expect(demo.getByRole('img', { name: /^North sensor/ })).toHaveCount(4);
  await demo
    .getByRole('img', { name: /^North sensor/ })
    .nth(1)
    .focus();
  await page.keyboard.press('ArrowRight');
  await expect(demo.getByRole('img', { name: /^North sensor/ }).nth(2)).toBeFocused();
  await expect(demo.getByRole('img', { name: /^North sensor/ }).nth(2)).toHaveAccessibleName(
    /: 9$/,
  );
  await demo.getByText('Connect missing values').click();
  await expect(north).toHaveAttribute('d', /^M[^M]+$/);
  for (const path of await demo.locator('.ui-line-chart__line, .ui-line-chart__area').all()) {
    await expect(path).not.toHaveAttribute('d', /NaN|Infinity/);
  }
});

test('UIC-CHART-9.1 UIC-CHART-9.2 draws references under the values, which keep their tooltips', async ({
  page,
  lab,
}) => {
  await lab.open('chart');
  const bars = page.locator('[data-lab-demo="bar-references"]');
  await expect(bars.locator('.ui-chart__reference')).toHaveCount(2);
  await expect(bars.locator('.ui-chart__reference-label')).toHaveText(['Goal', 'Usual range']);
  // The labels stand over the bars that would hide them.
  const isLabelOnTop = await bars.locator('.ui-chart__plot').evaluate((plot) => {
    const labels = plot.querySelector('.ui-chart__reference-labels');
    const values = [...plot.querySelectorAll('.ui-bar-chart__bar')];
    return values.every(
      (bar) =>
        labels !== null &&
        (bar.compareDocumentPosition(labels) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0,
    );
  });
  expect(isLabelOnTop).toBe(true);
  const goal = bars.locator('.ui-chart__reference-line');
  await expect(goal).toHaveAttribute('y1', (await goal.getAttribute('y2')) ?? '');
  const bar = bars.getByRole('img', { name: 'Crates, Q2: 28' });
  await bar.hover();
  await expect(page.getByRole('tooltip')).toContainText('28');
  await bars.getByText('Horizontal bars').click();
  await expect(bars.locator('.ui-chart__reference').first()).toHaveAttribute('data-axis', 'x');
  await expect(goal).toHaveAttribute('x1', (await goal.getAttribute('x2')) ?? '');
  await expect(bars.getByRole('figure')).toHaveAccessibleDescription(
    /Marked: Goal: 50, Usual range: 20 to 35, Stretch goal: 500$/,
  );
  const lines = page.locator('[data-lab-demo="line-references"]');
  await expect(lines.locator('.ui-chart__reference[data-axis="x"]')).toHaveCount(2);
  for (const shape of await page
    .locator('.ui-chart__reference-line, .ui-chart__reference-band')
    .all()) {
    for (const attribute of ['x1', 'y1', 'x', 'y', 'width', 'height']) {
      const value = await shape.getAttribute(attribute);
      if (value !== null) expect(Number.isFinite(Number(value))).toBe(true);
    }
  }
});

test('UIC-CHART-4.7 writes units per series, compact axis labels and a custom tooltip', async ({
  page,
  lab,
}) => {
  await lab.open('chart', { section: 'Value formatters and custom tooltips' });
  const demo = page.locator('[data-lab-demo="chart-format"]');
  const point = demo.getByRole('img', { name: /^Energy, .*: 6\.1 kWh$/ });
  await expect(point).toBeVisible();
  await expect(demo.getByRole('img', { name: /^Seats taken, .*: 100% of seats$/ })).toBeVisible();
  await expect(demo.locator('.ui-chart-axis[data-position="left"] text').last()).toHaveText(/K$/);
  await point.hover();
  await expect(page.locator('[data-lab-tooltip="room"]')).toHaveText(/^Energy at .*: 6\.1 kWh$/);
  await page.mouse.move(0, 0);
  await point.focus();
  await expect(page.locator('[data-lab-tooltip="room"]')).toHaveText(/^Energy at .*: 6\.1 kWh$/);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('tooltip')).toHaveCount(0);
});

test('UIC-CHART-1.3 UIC-CHART-6.6 UIC-CHART-1.5 downsamples a dense series by itself and keeps the drawing across frame renders', async ({
  page,
  lab,
}) => {
  await lab.open('chart', { section: 'Dense series' });
  const demo = page.locator('[data-lab-demo="dense-series"]');
  const points = demo.locator('.ui-line-chart__point');
  await expect(demo.getByRole('img', { name: 'Load, 12,345: 250' })).toHaveCount(1);
  const sampled = await points.count();
  expect(sampled).toBeLessThan(5000);
  await expect(demo.locator('.ui-line-chart__line')).toHaveAttribute('d', /^M[^M]+M[^M]+$/);
  await points.first().evaluate((element) => element.setAttribute('data-lab-mark', 'kept'));
  await demo.getByText('Show summary').click();
  await expect(demo.locator('.ui-chart__summary')).toContainText('19,600 values');
  await expect(points.first()).toHaveAttribute('data-lab-mark', 'kept');
  await demo.getByText('Draw every value').click();
  await expect(points).toHaveCount(19_600);
  await demo.getByRole('button', { name: 'Show as table' }).click();
  // The table lists every value and draws the rows in its own view.
  const table = demo.getByRole('grid', { name: 'Load over a day' });
  await expect(table).toHaveAttribute('aria-rowcount', '20001');
  await expect(table.getByRole('rowheader', { name: '0', exact: true })).toBeVisible();
  expect(await table.getByRole('row').count()).toBeLessThan(100);
  await demo.locator('.ui-table__scroll').evaluate((area) => area.scrollTo(0, area.scrollHeight));
  await expect(table.getByRole('rowheader', { name: '19,999' })).toBeVisible();
});

test('UIC-CHART-6.7 hides the resting points of a dense series and shows the focused one', async ({
  page,
  lab,
}) => {
  await lab.open('chart', { section: 'Dense series' });
  const demo = page.locator('[data-lab-demo="dense-series"]');
  const spike = demo.getByRole('img', { name: 'Load, 12,345: 250' });
  await expect(spike).toHaveCSS('opacity', '1');
  await demo.getByText('Points at rest').click();
  await expect(demo.getByRole('figure', { name: 'Load over a day' })).toHaveAttribute(
    'data-points',
    'active',
  );
  await expect(spike).toHaveCSS('opacity', '0');
  await expect(demo.locator('.ui-line-chart__point').first()).toHaveCSS('opacity', '0');
  await spike.focus();
  await expect(spike).toHaveCSS('opacity', '1');
  await expect(page.getByRole('tooltip')).toContainText('250');
});

test('UIC-CHART-17.1 UIC-CHART-17.2 draws the ramp and hides the tick labels that would overlap', async ({
  page,
  lab,
}) => {
  await lab.open('chart', { section: 'Color legend' });
  const vertical = matrixCell(page, { orientation: 'vertical' }).getByRole('img', {
    name: 'Room [°C]',
  });
  const ramp = vertical.locator('.ui-color-legend__ramp');
  await expect(ramp).toHaveCSS('background-image', /linear-gradient/u);
  const labels = vertical.locator('.ui-color-legend__tick-label');
  await expect(labels).toHaveCount(8);
  await expect(labels.first()).toBeVisible();
  await expect(labels.last()).toBeVisible();
  const horizontal = matrixCell(page, { orientation: 'horizontal' }).getByRole('img', {
    name: 'Room [°C]',
  });
  await horizontal.evaluate((element) => {
    const frame = element.parentElement;
    if (frame !== null) frame.style.inlineSize = '6rem';
  });
  const shown = horizontal.locator('.ui-color-legend__tick-label:not([data-hidden])');
  await expect(horizontal.locator('.ui-color-legend__tick-label[data-hidden]')).not.toHaveCount(0);
  await expect(shown.first()).toHaveText('15');
  await expect(shown.last()).toHaveText('35');
  const boxes = await shown.evaluateAll((labels) =>
    labels.map((label) => {
      const { left, right } = label.getBoundingClientRect();
      return { left, right };
    }),
  );
  for (const [index, box] of boxes.slice(1).entries()) {
    expect(box.left - requireDefined(boxes[index]).right).toBeGreaterThanOrEqual(4);
  }
  await expect(horizontal).toHaveAccessibleDescription(
    '15, 18, 21, 24, 27, 30, 33, 35, Below 15, Above 35, Missing',
  );
});

test('UIC-CHART-10.1 UIC-CHART-10.2 draws observations that keep their identity and focus as they move', async ({
  page,
  lab,
}) => {
  await lab.open('chart', { section: 'Scatter chart' });
  const demo = page.locator('[data-lab-demo="scatter"]');
  const points = demo.locator('.ui-scatter-chart__point');
  await expect(points).toHaveCount(8);
  const plot1 = demo.getByRole('img', { name: 'East field, Plot 1: Rain (mm) 12, Yield (t) 3.1' });
  const plot6 = demo.getByRole('img', { name: 'West field, Plot 6: Rain (mm) 12, Yield (t) 3.1' });
  await expect(plot1).toHaveAttribute('cx', (await plot6.getAttribute('cx')) ?? '');
  await plot1.focus();
  await page.keyboard.press('ArrowRight');
  const plot2 = demo.getByRole('img', { name: /^East field, Plot 2:/ });
  await expect(plot2).toBeFocused();
  await expect(page.getByRole('tooltip')).toContainText('Rain (mm) 18, Yield (t) 4.2');
  await plot2.evaluate((element) => element.setAttribute('data-lab-mark', 'kept'));
  await demo.getByRole('button', { name: 'Raise yields' }).click();
  const moved = demo.getByRole('img', { name: 'East field, Plot 2: Rain (mm) 18, Yield (t) 4.7' });
  await expect(moved).toHaveAttribute('data-lab-mark', 'kept');
  for (const point of await points.all()) {
    await expect(point).not.toHaveAttribute('cy', /NaN|Infinity/);
  }
  await demo.getByRole('button', { name: 'Show as table' }).click();
  await expect(demo.getByRole('row')).toHaveCount(10);
});

test('UIC-CHART-11.1 UIC-CHART-11.2 UIC-CHART-11.3 draws a quarter of days by week, moves by day and week, and replaces its data', async ({
  page,
  lab,
}) => {
  await lab.open('chart', { section: 'Calendar heatmap' });
  const demo = page.locator('[data-lab-demo="calendar-heatmap"]');
  const cells = demo.locator('.ui-calendar-heatmap__cell');
  await expect(cells).toHaveCount(91);
  const leap = demo.getByRole('img', { name: /^Feb 29, 2028: / });
  await expect(leap).toHaveCount(1);
  await expect(demo.getByRole('img', { name: 'Feb 10, 2028: 48' })).toHaveAttribute(
    'data-outlier',
    'high',
  );
  await expect(demo.locator('.ui-calendar-heatmap__cell[data-state="missing"]')).toHaveCount(5);
  await expect(demo.locator('.ui-calendar-heatmap__cell[data-state="absent"]')).toHaveCount(3);
  // 2028-02-29 is a Tuesday: one row below Monday's.
  const mondayY = Number(await leap.getAttribute('y'));
  await leap.focus();
  await page.keyboard.press('ArrowUp');
  await expect(demo.getByRole('img', { name: /^Feb 28, 2028: / })).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(demo.getByRole('img', { name: /^Mar 6, 2028: / })).toBeFocused();
  await expect(page.getByRole('tooltip')).toContainText('Mar 6, 2028');
  await demo.getByText('Weeks start on Monday').click();
  await expect(leap).not.toHaveAttribute('y', String(mondayY));
  for (const cell of await cells.all()) {
    await expect(cell).not.toHaveAttribute('x', /NaN|Infinity/);
  }
  await demo.getByRole('button', { name: 'Next quarter' }).click();
  await expect(demo.getByRole('img', { name: /^Apr 1, 2028: / })).toHaveCount(1);
  await expect(leap).toHaveCount(0);
  await demo.getByRole('button', { name: 'Show as table' }).click();
  await expect(demo.getByRole('row')).toHaveCount(89);
});

test('UIC-CHART-6.1 UIC-SCALES-2.4 labels a narrow chart of one work week', async ({
  page,
  lab,
}) => {
  await lab.open('chart', { section: 'Narrow time axis' });
  const demo = page.locator('[data-lab-demo="chart-narrow-axis"]');
  await expect(
    demo.locator('.ui-chart-axis[data-position="bottom"] .ui-chart-axis__label'),
  ).not.toHaveCount(0);
  await expect(
    demo.locator('.ui-chart-axis[data-position="bottom"] .ui-chart-axis__label').first(),
  ).toHaveText('Jan 6');
});

for (const theme of ['light', 'dark']) {
  test(`UIC-CHART-4.1 draws the first series and one in the info tone in two colors (${theme})`, async ({
    page,
    lab,
  }) => {
    await lab.open('chart', { theme });
    const [first, info] = await page.evaluate(() => {
      const style = getComputedStyle(document.documentElement);
      return [style.getPropertyValue('--ref-category-0'), style.getPropertyValue('--ref-info')];
    });
    expect(first).not.toBe('');
    expect(first).not.toBe(info);
  });
}

test('UIC-CHART-4.1 cycles the eight category colors for the series after them', async ({
  page,
  lab,
}) => {
  await lab.open('chart', { section: 'Many series' });
  const demo = page.locator('[data-lab-demo="chart-many-series"]');
  const fillOf = (series: number) =>
    demo
      .locator(`.ui-bar-chart__bar[data-series="${series}"]`)
      .first()
      .evaluate((bar) => getComputedStyle(bar).fill);
  const fills = [];
  for (const series of [0, 1, 7, 8, 9, 11]) fills.push(await fillOf(series));
  const [first, second, eighth, ninth, tenth, twelfth] = fills;
  expect(new Set([first, second, eighth]).size).toBe(3);
  expect(ninth).toBe(first);
  expect(tenth).toBe(second);
  expect(twelfth).not.toBe(first);
});

test('UIC-CHART-15.2 stands the values of a movable cursor level with its position', async ({
  page,
  lab,
}) => {
  await lab.open('chart', { section: 'Measurement showcase' });
  const row = page
    .getByRole('figure', { name: 'Captured signals' })
    .locator('tr')
    .filter({ has: page.locator('.ui-inline-edit') })
    .first();
  // The middle of each cell's line of text; an editable one starts with its button's hidden name.
  const centers = await row.evaluate((element) =>
    [...element.children].map((cell) => {
      const walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
      let text: Node = cell;
      while (walker.nextNode()) text = walker.currentNode;
      const range = document.createRange();
      range.selectNodeContents(text);
      const { top, bottom } = range.getBoundingClientRect();
      return (top + bottom) / 2;
    }),
  );
  expect(centers.length).toBeGreaterThan(2);
  expect(Math.max(...centers) - Math.min(...centers)).toBeLessThan(1.5);
});

test('UIC-CHART-4.8 reports the bar or slice the reader chooses', async ({ page, lab }) => {
  await lab.open('chart', { section: 'Choosing a value' });
  const output = page.locator('[data-lab-output="chosen value"]');
  await expect(output).toHaveText('nothing yet');
  await page.getByRole('button', { name: 'Shipped, Q2: 16' }).click();
  await expect(output).toHaveText('Shipped, Q2: 16');
  await expect(page.getByRole('tooltip')).toContainText('Shipped');
  await page.getByRole('button', { name: /^Middle shelf:/ }).focus();
  await page.keyboard.press('Enter');
  await expect(output).toHaveText('Middle shelf, middle: 35');
  await page.getByRole('button', { name: 'Packed, Q4: 21' }).focus();
  await page.keyboard.press('Space');
  await expect(output).toHaveText('Packed, Q4: 21');
});

// A component whose content takes the width it measured must narrow again with the column around it.

import { expect, test } from './fixtures.js';

const cases = [
  ['UIC-CHART-4.6', 'chart', '.ui-bar-chart'],
  ['UIC-CHART-4.6', 'chart', '.ui-line-chart'],
  ['UIC-CHART-4.6', 'chart', '.ui-linked-line-chart'],
  ['UIC-CHART-4.6', 'chart', '.ui-event-chart'],
  ['UIC-STATE-MACHINE-VIEW-4.5', 'state-machine-view', '[data-presentation="sequence"]'],
  ['UIC-IMAGE-HOTSPOTS-1.2', 'image-hotspots', '.ui-image-hotspots'],
  ['UIC-TABLE-7.3', 'table', '.ui-table[data-virtualized]'],
] as const;

for (const [id, name, selector] of cases) {
  test(`${id} narrows ${selector} again after its column was wide`, async ({ page, lab }) => {
    await lab.open(name);
    if (selector === '.ui-event-chart')
      await page.getByRole('tab', { name: 'Elapsed events' }).click();
    const component = page.locator(`#lab-root ${selector}`).first();
    await expect(component).toBeVisible();
    // A column no narrower than its content, as a flex item and a `1fr` track are.
    await component.evaluate((element) => {
      const column = element.ownerDocument.createElement('style');
      column.id = 'lab-column';
      element.parentElement?.setAttribute('data-lab-column', '');
      element.ownerDocument.head.append(column);
    });
    const setColumn = (width: number) =>
      page.evaluate((px) => {
        const column = document.getElementById('lab-column');
        if (column)
          column.textContent = `[data-lab-column] { display: block !important; box-sizing: border-box; width: ${px}px !important; min-width: min-content !important; max-width: none !important; }`;
      }, width);
    const width = () => component.evaluate((element) => element.getBoundingClientRect().width);
    await setColumn(1000);
    await expect.poll(width).toBeGreaterThan(900);
    await setColumn(420);
    await expect.poll(width).toBeLessThanOrEqual(420);
  });
}

import type { Locator } from '@playwright/test';
import { expect, labTest } from './fixtures.js';

const test = labTest('view-overlay');

async function rect(locator: Locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error('Not drawn');
  return box;
}

function overlaps(
  a: { x: number; y: number; width: number; height: number },
  b: typeof a,
): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

test.describe('View overlay', () => {
  test('UIC-VIEW-OVERLAY-1.2 UIC-VIEW-OVERLAY-2.1 places every overlay at its anchor, none over another', async ({
    page,
  }) => {
    const demo = page.locator('[data-lab-demo="anchors"]');
    const view = await rect(demo.getByRole('img', { name: 'Plain view' }));
    const boxes = await Promise.all(
      [
        'top-start',
        'top',
        'top-end',
        'start',
        'center',
        'end',
        'bottom-start',
        'bottom',
        'bottom-end',
      ].map((anchor) => rect(demo.getByRole('group', { name: anchor, exact: true }))),
    );
    for (const [index, box] of boxes.entries()) {
      for (const other of boxes.slice(index + 1)) expect(overlaps(box, other)).toBe(false);
    }
    const [topStart, , topEnd, , center, , , , bottomEnd] = boxes;
    expect(topStart?.x).toBe(view.x + 10);
    expect(topStart?.y).toBe(view.y + 10);
    expect((topEnd?.x ?? 0) + (topEnd?.width ?? 0)).toBe(view.x + view.width - 10);
    expect((bottomEnd?.y ?? 0) + (bottomEnd?.height ?? 0)).toBe(view.y + view.height - 10);
    expect(
      Math.abs((center?.x ?? 0) + (center?.width ?? 0) / 2 - (view.x + view.width / 2)),
    ).toBeLessThanOrEqual(1);
    await expect(demo.getByRole('group', { name: 'center', exact: true })).toHaveCSS(
      'box-shadow',
      /rgb/u,
    );
  });

  test('UIC-VIEW-OVERLAY-2.1 UIC-VIEW-OVERLAY-3.2 stacks the tool cards and lets the view take presses beside them', async ({
    page,
  }) => {
    const demo = page.locator('[data-lab-demo="tools"]');
    const measure = await rect(demo.getByRole('group', { name: 'Measure distance' }));
    const layers = await rect(demo.getByRole('group', { name: 'Layers' }));
    expect(measure.width).toBe(240);
    expect(layers.y - (measure.y + measure.height)).toBe(6);
    const toolbar = await rect(demo.getByRole('toolbar', { name: 'View tools' }));
    expect(overlaps(toolbar, measure)).toBe(false);
    const view = await rect(demo.getByRole('img', { name: 'Map of the sample town' }));
    const under = await page.evaluate(
      ([x, y]) =>
        document
          .elementFromPoint(x ?? 0, y ?? 0)
          ?.closest('svg')
          ?.getAttribute('aria-label'),
      [view.x + view.width / 2, view.y + view.height / 2],
    );
    expect(under).toBe('Map of the sample town');
    await demo
      .getByRole('group', { name: 'Measure distance' })
      .getByRole('button', { name: 'Close' })
      .click();
    await expect(demo.getByRole('group', { name: 'Measure distance' })).toHaveCount(0);
    expect((await rect(demo.getByRole('group', { name: 'Layers' }))).y).toBe(measure.y);
  });
});

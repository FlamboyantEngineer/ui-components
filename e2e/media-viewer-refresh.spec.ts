import type { Page, Route } from '@playwright/test';
import { deferred } from '../test/deferred.js';
import { expect, test } from './fixtures.js';

const sample = '**/landscape.svg?revision=1';

function scene(page: Page) {
  return page.getByRole('group', { name: 'Scene.svg, viewer' });
}

async function view(page: Page) {
  return scene(page).evaluate((element) => ({
    left: element.scrollLeft,
    top: element.scrollTop,
    x: (element.scrollLeft + element.clientWidth / 2) / element.scrollWidth,
    y: (element.scrollTop + element.clientHeight / 2) / element.scrollHeight,
    width: element.scrollWidth,
  }));
}

async function openScene(page: Page) {
  await page.getByRole('button', { name: 'Open changing image' }).click();
  await expect(page.locator('.ui-dialog.ui-media-viewer')).not.toHaveAttribute('data-entering');
  await expect(page.locator('.ui-media-viewer__image')).toHaveCSS('position', 'absolute');
  await page.keyboard.press('+');
  await expect(page.locator('.ui-zoom-control__value')).toHaveText('400%');
}

async function pan(page: Page) {
  await scene(page).evaluate((element) => element.scrollTo(430, 815));
  const before = await view(page);
  expect(before.left).toBe(430);
  expect(before.top).toBe(815);
  return before;
}

test.beforeEach(async ({ page, lab }) => {
  await page.setViewportSize({ width: 980, height: 760 });
  await lab.open('media-viewer');
  await openScene(page);
});

test('UIC-MEDIA-VIEWER-2.1 keeps the panned centre when the zoom control shrinks the image', async ({
  page,
}) => {
  await scene(page).evaluate((node) =>
    node.scrollTo(
      node.scrollWidth * 0.6 - node.clientWidth / 2,
      node.scrollHeight * 0.8 - node.clientHeight / 2,
    ),
  );
  const before = await view(page);
  await page.getByRole('button', { name: 'Zoom out' }).click();
  await expect(page.locator('.ui-zoom-control__value')).toHaveText('300%');
  await expect(async () => {
    const after = await view(page);
    expect(after.x).toBeCloseTo(before.x, 3);
    expect(after.y).toBeCloseTo(before.y, 3);
  }).toPass();
});

for (const control of ['Rotate clockwise', 'Zoom level']) {
  test(`UIC-MEDIA-VIEWER-2.7 UIC-MEDIA-VIEWER-4.1 keeps keyboard focus when refresh disables ${control}`, async ({
    page,
  }) => {
    const request = deferred<Route>();
    await page.route(sample, (route) => request.resolve(route));
    const action = page.getByRole(control === 'Zoom level' ? 'slider' : 'button', {
      name: control,
    });
    await action.focus();
    await expect(action).toBeFocused();
    const before = await pan(page);
    await page.keyboard.press('Shift+L');
    const stage = page.locator('.ui-media-viewer__stage');
    await expect(stage).toHaveAttribute('data-status', 'loading');
    await expect(action).toBeDisabled();
    await expect(scene(page)).toBeFocused();
    expect(await view(page)).toEqual(before);
    const route = await request.promise;
    await route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1200"/>',
    });
    await expect(stage).toHaveAttribute('data-status', 'loaded');
    await expect(scene(page)).toBeFocused();
    await page.keyboard.press('-');
    await expect(page.locator('.ui-zoom-control__value')).toHaveText('300%');
  });
}

test('UIC-MEDIA-VIEWER-2.7 keeps pan, zoom and turn across a same-size refresh', async ({
  page,
}) => {
  await page.getByRole('button', { name: 'Rotate clockwise' }).click();
  const before = await pan(page);
  await page.getByRole('button', { name: 'Refresh', exact: true }).click();
  await expect(page.locator('.ui-media-viewer__image')).toHaveAttribute('style', /rotate\(90deg\)/);
  await expect(page.locator('.ui-zoom-control__value')).toHaveText('400%');
  await expect.poll(() => view(page)).toEqual(before);
});

test('UIC-MEDIA-VIEWER-2.7 preserves the normalized centre when dimensions change', async ({
  page,
}) => {
  const before = await pan(page);
  await page.getByRole('button', { name: 'Reshape' }).click();
  await expect(async () => {
    const after = await view(page);
    expect(after.width).toBeGreaterThan(before.width);
    expect(after.x).toBeCloseTo(before.x, 3);
    expect(after.y).toBeCloseTo(before.y, 3);
  }).toPass({ timeout: 5000 });
});

test('UIC-MEDIA-VIEWER-2.7 keeps the canvas through overlapping requests and ignores the older response', async ({
  page,
}) => {
  const request = deferred<Route>();
  await page.route(sample, (route) => request.resolve(route));
  const before = await pan(page);
  await page.getByRole('button', { name: 'Load sample' }).click();
  const route = await request.promise;
  const stage = page.locator('.ui-media-viewer__stage');
  await expect(stage).toHaveAttribute('data-status', 'loading');
  expect(await view(page)).toEqual(before);
  await expect(scene(page).locator('.ui-media-viewer__loading')).toBeInViewport();
  await page.getByRole('button', { name: 'Refresh', exact: true }).click();
  await expect(stage).toHaveAttribute('data-status', 'loaded');
  await route.fulfill({ contentType: 'image/svg+xml', body: 'invalid' });
  await expect(stage).toHaveAttribute('data-status', 'loaded');
  await expect.poll(() => view(page)).toEqual(before);
});

test('UIC-MEDIA-VIEWER-2.7 retry after a failed refresh returns to the old region', async ({
  page,
}) => {
  const before = await pan(page);
  let attempts = 0;
  await page.route(sample, (route) =>
    route.fulfill({
      contentType: 'image/svg+xml',
      body:
        ++attempts === 1
          ? 'invalid'
          : '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1200"/>',
    }),
  );
  await page.getByRole('button', { name: 'Load sample' }).click();
  await page.getByRole('button', { name: 'Retry' }).click();
  await expect(page.locator('.ui-media-viewer__stage')).toHaveAttribute('data-status', 'loaded');
  await expect.poll(() => view(page)).toEqual(before);
});

test('UIC-MEDIA-VIEWER-2.7 clamps a smaller image at the new scroll limits', async ({ page }) => {
  const viewport = scene(page);
  await viewport.evaluate((node) => node.scrollTo(node.scrollWidth, node.scrollHeight));
  await page.getByRole('button', { name: 'Load sample' }).click();
  await expect(page.locator('.ui-media-viewer__stage')).toHaveAttribute('data-status', 'loaded');
  await expect(async () => {
    const position = await viewport.evaluate((node) => ({
      width: node.scrollWidth,
      right: node.scrollWidth - node.clientWidth - node.scrollLeft,
      bottom: node.scrollHeight - node.clientHeight - node.scrollTop,
    }));
    expect(position).toEqual({ width: 1280, right: 0, bottom: 0 });
  }).toPass();
});

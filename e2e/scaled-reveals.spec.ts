import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures.js';
import { boxOf } from './rects.js';

// Reveals measured in the scroller's own pixels: under an ancestor `transform: scale(0.5)` each one
// still brings its target fully inside its scroller.

/** Draws `target` at half size from its top-left corner, as a zoomed preview or canvas does. */
/** Lets the observers of a changed box measure it and draw. */
const settleLayout = (page: Page) =>
  page.evaluate(
    () =>
      new Promise((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(resolve));
      }),
  );

async function scaleDown(target: Locator) {
  await target.evaluate((element: HTMLElement) => {
    const style = element.style;
    style.transform = 'scale(0.5)';
    style.transformOrigin = '0 0';
  });
}

/** How far `inner` sticks out of `outer` on any side, in viewport pixels (0 when inside). */
async function overhang(inner: Locator, outer: Locator, inset: { top?: number } = {}) {
  const [a, b] = await Promise.all([inner.boundingBox(), outer.boundingBox()]);
  if (!a || !b) return Number.NaN;
  return Math.max(
    0,
    b.y + (inset.top ?? 0) - a.y,
    a.y + a.height - (b.y + b.height),
    b.x - a.x,
    a.x + a.width - (b.x + b.width),
  );
}

test.describe('Reveals under a scaled ancestor', () => {
  test('UIC-RELATION-MATRIX-2.1 keeps the focused cell in view of a scaled matrix', async ({
    page,
    lab,
  }) => {
    await lab.open('relation-matrix', { section: 'Large matrix' });
    const demo = page.locator('[data-lab-demo="large"]');
    await scaleDown(demo);
    const matrix = demo.getByRole('grid', { name: 'Large matrix' });
    await matrix.locator('[role="row"][aria-rowindex="2"] > [aria-colindex="2"]').focus();
    for (let step = 0; step < 12; step += 1) {
      await page.keyboard.press('ArrowRight');
      await page.keyboard.press('ArrowDown');
    }
    const focused = matrix.locator(':focus');
    await expect(focused).toHaveAttribute('aria-colindex', '14');
    const corner = await matrix
      .locator('[role="row"][aria-rowindex="1"] > *')
      .first()
      .boundingBox();
    await expect
      .poll(() => overhang(focused, matrix, { top: corner?.height ?? 0 }))
      .toBeLessThanOrEqual(1);
  });

  test('UIC-COMPLETION-LIST-1.2 keeps the active option in view of a scaled list', async ({
    page,
    lab,
  }) => {
    await lab.open('completion-list');
    const demo = page.locator('[data-lab-demo="shadow-completions"]');
    await demo.scrollIntoViewIfNeeded();
    await scaleDown(demo);
    await demo.getByRole('combobox', { name: 'Shadow city' }).focus();
    const list = demo.getByRole('listbox');
    await expect(list).toBeVisible();
    await page.keyboard.press('ArrowUp');
    const active = list.locator('[role="option"][aria-selected="true"]');
    await expect.poll(() => overhang(active, list)).toBeLessThanOrEqual(1);
    for (let step = 0; step < 3; step += 1) await page.keyboard.press('ArrowDown');
    await expect.poll(() => overhang(active, list)).toBeLessThanOrEqual(1);
  });

  test('UIC-TABS-2.4 centers the selected tab of a scaled strip', async ({ page, lab }) => {
    await lab.open('tabs', { section: 'Overflow' });
    const list = page.getByRole('tablist', { name: 'Cities' });
    await scaleDown(list);
    const middle = list.getByRole('tab', { name: 'Edinburgh castle' });
    await middle.click();
    await expect
      .poll(async () => {
        const [listBox, tabBox] = await Promise.all([list.boundingBox(), middle.boundingBox()]);
        if (!listBox || !tabBox) return Number.NaN;
        return Math.abs(tabBox.x + tabBox.width / 2 - (listBox.x + listBox.width / 2));
      })
      .toBeLessThanOrEqual(1);
  });

  test('UIC-CHAT-TRANSCRIPT-3.1 brings a focused message into view of a scaled feed', async ({
    page,
    lab,
  }) => {
    await lab.open('chat-transcript', { section: 'Keyboard model' });
    const feed = page.getByRole('feed', { name: 'Keyboard conversation' });
    const viewport = feed.locator(
      'xpath=ancestor::*[contains(@class,"ui-scroll-region__viewport")][1]',
    );
    // A short view, so that each message has to be scrolled to.
    await viewport.evaluate((element: HTMLElement) => {
      element.style.height = '120px';
      element.style.maxHeight = '120px';
    });
    await scaleDown(feed.locator('xpath=ancestor::*[contains(@class,"ui-scroll-region")][last()]'));
    await page.getByRole('textbox', { name: 'Message the planner' }).focus();
    await page.keyboard.press('Shift+Tab');
    await expect(feed.locator('#k5')).toBeFocused();
    expect(
      await viewport.evaluate((element) => element.scrollHeight > element.clientHeight * 2),
    ).toBe(true);
    await page.keyboard.press('Home');
    await expect(feed.locator('#k1')).toBeFocused();
    await expect.poll(() => overhang(feed.locator('#k1'), viewport)).toBeLessThanOrEqual(1);
    for (const id of ['#k2', '#k3', '#k4']) {
      await page.keyboard.press('ArrowDown');
      await expect(feed.locator(id)).toBeFocused();
      const box = await feed.locator(id).boundingBox();
      const view = await viewport.boundingBox();
      // Shown whole, or from its top when it is taller than the view.
      if ((box?.height ?? 0) < (view?.height ?? 0)) {
        await expect.poll(() => overhang(feed.locator(id), viewport)).toBeLessThanOrEqual(1);
      }
    }
  });

  test('UIC-SCROLL-REGION-4.5 follows the scroll of a scaled viewport', async ({ page, lab }) => {
    await lab.open('outline');
    const demo = page.locator('[data-lab-demo="reader"]');
    await scaleDown(demo);
    const outline = demo.getByRole('navigation', { name: 'Guide' });
    const current = outline.locator('[aria-current="location"]');
    const viewport = demo.getByRole('region', { name: 'Guide text' });
    // Puts the heading `below` of the viewport's own pixels under its top; the outline tracks 40.
    const place = (below: number) =>
      viewport.evaluate((element: HTMLElement, below) => {
        const view = element;
        const heading = view.querySelector<HTMLElement>('#guide-air');
        if (!heading) throw new Error('The guide has no air heading.');
        const scale = view.getBoundingClientRect().height / view.offsetHeight;
        const top =
          (heading.getBoundingClientRect().top - view.getBoundingClientRect().top) / scale +
          view.scrollTop;
        view.scrollTop = top - below;
      }, below);
    await place(60);
    await expect(current).not.toHaveText('2.2 By air');
    await place(20);
    await expect(current).toHaveText('2.2 By air');
  });

  test('UIC-MERGE-VIEW-1.3 scrolls the panes of a scaled merge together', async ({ page, lab }) => {
    await lab.open('merge-view');
    const settings = page.locator('[data-lab-field="settings"]');
    await scaleDown(settings);
    const viewport = (side: string) =>
      settings.locator(`[data-side="${side}"] .ui-scroll-region__viewport`);
    await viewport('ours').evaluate((element) => {
      element.scrollTop = 60;
    });
    await expect
      .poll(async () => Math.abs((await viewport('theirs').evaluate((e) => e.scrollTop)) - 60))
      .toBeLessThan(2);
  });

  test('UIC-TABLE-7.2 publishes what the header covers in the pixels of a scaled table', async ({
    page,
    lab,
  }) => {
    await lab.open('table', { section: 'Sticky header' });
    const scroller = page.locator('[data-lab-section="Sticky header"] .ui-table__scroll').first();
    const covered = () =>
      scroller.evaluate((element: HTMLElement) =>
        Number.parseFloat(element.style.getPropertyValue('--ui-table-covered-start')),
      );
    await expect.poll(covered).toBeGreaterThan(20);
    const before = await covered();
    await scaleDown(page.locator('[data-lab-section="Sticky header"]'));
    // A focus move reads the covered heights again.
    await scroller.getByRole('columnheader').first().focus();
    await page.keyboard.press('ArrowDown');
    // Half the header's height would be read from the scaled rects.
    expect(Math.abs((await covered()) - before)).toBeLessThanOrEqual(1);
  });

  test('UIC-STATE-MACHINE-VIEW-4.1 lays a scaled sequence out as an unscaled one', async ({
    page,
    lab,
  }) => {
    await lab.open('state-machine-view');
    const demo = page.locator('[data-lab-demo="sequence"]');
    const states = demo.locator('.ui-state-machine-view__state');
    const widths = () =>
      states.evaluateAll((elements) =>
        elements.map((element) => (element instanceof HTMLElement ? element.offsetWidth : 0)),
      );
    await expect(states.first()).toBeVisible();
    // A narrower box is measured again, at the scale it then has.
    const narrow = async (scale: number) => {
      await demo.evaluate((element: HTMLElement, factor) => {
        element.style.transform = `scale(${factor})`;
        element.style.transformOrigin = '0 0';
        element.style.width = '';
      }, scale);
      await settleLayout(page);
      await demo.evaluate((element: HTMLElement) => {
        element.style.width = `${element.offsetWidth - 40}px`;
      });
      await settleLayout(page);
      return widths();
    };
    const unscaled = await narrow(1);
    expect(await narrow(2)).toEqual(unscaled);
  });

  test('UIC-IMAGE-HOTSPOTS-1.2 keeps the point under the pointer of a scaled image as the wheel zooms', async ({
    page,
    lab,
  }) => {
    await lab.open('image-hotspots');
    const demo = page.locator('[data-lab-demo="front-panel"]');
    const viewport = demo.getByRole('group', { name: 'Front panel controls' });
    const frame = demo.locator('.ui-image-hotspots');
    await expect(frame).toHaveAttribute('data-status', 'loaded');
    await scaleDown(frame);
    await viewport.scrollIntoViewIfNeeded();
    const view = await boxOf(viewport);
    const pointer = { x: view.x + view.width * 0.7, y: view.y + view.height * 0.6 };
    const across = async () => {
      const canvas = await boxOf(viewport.locator('.ui-image-hotspots__canvas'));
      return {
        x: (pointer.x - canvas.x) / canvas.width,
        y: (pointer.y - canvas.y) / canvas.height,
        width: canvas.width,
      };
    };
    await page.mouse.move(pointer.x, pointer.y);
    // Steps in until the image is larger than the view both ways, so either can be scrolled.
    const zoom = demo.locator('[data-lab-output="zoom"]');
    for (const percent of ['125', '150', '200', '300']) {
      await page.mouse.wheel(0, -100);
      await expect(zoom).toHaveText(percent);
    }
    const before = await across();
    expect(before.width).toBeGreaterThan(view.width);
    await page.mouse.wheel(0, -100);
    await expect.poll(async () => (await across()).width).toBeGreaterThan(before.width * 1.1);
    await expect.poll(async () => Math.abs((await across()).x - before.x)).toBeLessThan(0.02);
    await expect.poll(async () => Math.abs((await across()).y - before.y)).toBeLessThan(0.02);
  });

  test('UIC-RICH-TEXT-EDITOR-9.1 puts the block handle beside its block in a scaled editor', async ({
    page,
    lab,
  }) => {
    await lab.open('rich-text-editor', {
      section: 'Toolbar, selection toolbar, slash menu and block handle',
    });
    const editor = page.locator('[data-lab-editor="full"]');
    await scaleDown(editor);
    const quote = editor.locator('.ui-rich-text-editor__content blockquote');
    await quote.hover();
    const handle = editor.locator('.ui-block-handle');
    await expect
      .poll(async () => Math.abs((await boxOf(handle)).y - (await boxOf(quote)).y))
      .toBeLessThan(5);
  });
});

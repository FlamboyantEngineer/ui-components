import type { Locator } from '@playwright/test';
import { cellSelector, expect, labTest, twoFrames } from './fixtures.js';
import { boxOf } from './rects.js';

const test = labTest('annotation-layer');

const cell = (id: string) => `${cellSelector(id)} .ui-annotation-layer`;

/** The current card sits level with its anchor, unless the card above it pushes it down. */
async function expectLevelOrPushed(card: Locator, previous: Locator, anchor: Locator) {
  const box = await boxOf(card);
  const above = await boxOf(previous);
  const target = await boxOf(anchor);
  expect(box.y).toBeGreaterThanOrEqual(target.y - 1);
  const pushedTo = above.y + above.height + 8;
  expect(Math.min(Math.abs(box.y - target.y), Math.abs(box.y - pushedTo))).toBeLessThan(1);
}

/** The smallest space between consecutive cards from the `first` to the `last`. */
async function smallestGap(cards: Locator, first: number, last: number) {
  let smallest = Number.POSITIVE_INFINITY;
  for (let index = first + 1; index <= last; index += 1) {
    const above = await boxOf(cards.nth(index - 1));
    const below = await boxOf(cards.nth(index));
    smallest = Math.min(smallest, below.y - (above.y + above.height));
  }
  return smallest;
}

test.describe('Annotation Layer lab', () => {
  test('UIC-ANNOTATION-LAYER-1.1 UIC-ANNOTATION-LAYER-1.2 draws marks over rectangles and elements', async ({
    page,
  }) => {
    const layer = page.locator(cell('current=none gap=8'));
    const marks = layer.locator('.ui-annotation-layer__mark');
    await expect(marks).toHaveCount(3);
    await expect(layer.locator('.ui-annotation-layer__marks')).toHaveAttribute(
      'aria-hidden',
      'true',
    );
    const phrase = await boxOf(layer.locator('[id$="-butter"]'));
    const mark = await boxOf(marks.nth(1));
    expect(Math.abs(mark.x - phrase.x)).toBeLessThan(1);
    expect(Math.abs(mark.y - phrase.y)).toBeLessThan(1);
    expect(Math.abs(mark.width - phrase.width)).toBeLessThan(1);
    const plan = await boxOf(layer.getByRole('img', { name: 'Kitchen plan' }));
    const region = await boxOf(marks.nth(0));
    expect(region.x - plan.x).toBeCloseTo(164, 0);
    expect(region.y - plan.y).toBeCloseTo(8, 0);
  });

  test('UIC-ANNOTATION-LAYER-2.1 UIC-ANNOTATION-LAYER-2.2 stacks cards beside their anchors', async ({
    page,
  }) => {
    const layer = page.locator(cell('current=none gap=8'));
    const margin = layer.getByRole('list', { name: 'Notes, none current, gap 8' });
    const cards = margin.locator('.ui-annotation-layer__card');
    await expect(cards).toHaveCount(4);
    await expect(cards.nth(3)).toHaveAttribute('data-orphaned', 'true');
    const content = await boxOf(layer.locator('[data-lab-notes-content]'));
    const first = await boxOf(cards.nth(0));
    expect(first.x).toBeGreaterThan(content.x + content.width);
    const plan = await boxOf(layer.getByRole('img', { name: 'Kitchen plan' }));
    expect(Math.abs(first.y - (plan.y + 8))).toBeLessThan(1);
    // Cards glide to a new top (a `top` transition) when the layer measures again, so the gaps
    // are read until the stack has settled.
    await expect.poll(() => smallestGap(cards, 0, 3)).toBeGreaterThanOrEqual(7.5);
    const wide = page.locator(cell('current=none gap=24')).locator('.ui-annotation-layer__card');
    await expect.poll(() => smallestGap(wide, 1, 2)).toBeGreaterThanOrEqual(23.5);
    const marginBox = await boxOf(margin);
    const last = await boxOf(cards.nth(3));
    expect(marginBox.y + marginBox.height).toBeGreaterThanOrEqual(last.y + last.height - 1);
  });

  test('UIC-ANNOTATION-LAYER-1.3 UIC-ANNOTATION-LAYER-2.2 activates a pressed mark and aligns its card', async ({
    page,
  }) => {
    const demo = page.locator('[data-lab-demo="live"]');
    const phrase = demo.locator('#live-blind');
    await phrase.click();
    await expect(demo.locator('[data-lab-current]')).toHaveText('blind');
    const card = demo.locator('.ui-annotation-layer__card').filter({ hasText: 'Fifteen minutes' });
    await expect(card).toHaveAttribute('data-current', 'true');
    await expect(demo.locator('.ui-annotation-layer__mark[data-current]')).toHaveCount(1);
    const cards = demo.locator('.ui-annotation-layer__card');
    await expect(async () => {
      await expectLevelOrPushed(card, cards.nth(1), phrase);
    }).toPass();
  });

  test('UIC-ANNOTATION-LAYER-2.3 UIC-ANNOTATION-LAYER-2.4 moves between cards and follows moved anchors', async ({
    page,
  }) => {
    const demo = page.locator('[data-lab-demo="live"]');
    const cards = demo.locator('.ui-annotation-layer__card');
    const intro = demo.getByRole('button', { name: 'Add an intro' });
    await intro.focus();
    await page.keyboard.press('Tab');
    await expect(cards.nth(0)).toBeFocused();
    await expect(demo.locator('[data-lab-current]')).toHaveText('kitchen');
    await page.keyboard.press('ArrowDown');
    await expect(cards.nth(1)).toBeFocused();
    await expect(demo.locator('[data-lab-current]')).toHaveText('butter');
    await page.keyboard.press('End');
    await expect(cards.nth(3)).toBeFocused();
    await page.keyboard.press('Home');
    await expect(cards.nth(0)).toBeFocused();
    await page.keyboard.press('ArrowDown');

    const phrase = demo.locator('#live-butter');
    const before = await boxOf(phrase);
    await intro.click();
    await expect(demo.getByRole('button', { name: 'Remove the intro' })).toBeVisible();
    await expect(async () => {
      const anchor = await boxOf(phrase);
      const mark = await boxOf(demo.locator('.ui-annotation-layer__mark[data-current]'));
      expect(anchor.y).toBeGreaterThan(before.y + 10);
      expect(Math.abs(mark.y - anchor.y)).toBeLessThan(1);
      await expectLevelOrPushed(cards.nth(1), cards.nth(0), phrase);
    }).toPass();
  });

  test('UIC-ANNOTATION-LAYER-1.4 UIC-ANNOTATION-LAYER-1.5 follows a phrase moved by its own content and a nested scroll', async ({
    page,
  }) => {
    const demo = page.locator('[data-lab-demo="scrolling"]');
    const layer = demo.locator('.ui-annotation-layer');
    const phrase = demo.locator('#scroll-step');
    const mark = demo.locator('.ui-annotation-layer__mark');
    const expectMarkOnPhrase = async () => {
      await expect(async () => {
        const anchor = await boxOf(phrase);
        const box = await boxOf(mark);
        expect(Math.abs(box.y - anchor.y)).toBeLessThan(1);
        expect(Math.abs(box.x - anchor.x)).toBeLessThan(1);
      }).toPass();
    };
    await expectMarkOnPhrase();
    const offsetInLayer = async () => (await boxOf(phrase)).y - (await boxOf(layer)).y;
    const layerBefore = await boxOf(layer);
    const before = await offsetInLayer();
    await demo.getByRole('button', { name: 'Add a step above' }).press('Enter');
    await expect(demo.getByText('Added step 1')).toBeVisible();
    expect(await offsetInLayer()).toBeGreaterThan(before + 10);
    expect((await boxOf(layer)).height).toBe(layerBefore.height);
    await expectMarkOnPhrase();
    await demo.getByRole('region', { name: 'Steps' }).evaluate((node) => {
      node.scrollTop = 60;
    });
    await expectMarkOnPhrase();
    await phrase.click();
    await expect(demo.locator('[data-lab-current]')).toHaveText('fold');

    // Scrolled partly out, the mark is cut at the region's edge; fully out, it goes, and returns.
    const add = demo.getByRole('button', { name: 'Add a step above' });
    for (let step = 2; step <= 5; step += 1) {
      await add.press('Enter');
      await expect(demo.getByText(`Added step ${step}`)).toBeVisible();
    }
    const region = demo.getByRole('region', { name: 'Steps' });
    const scrollPhraseTo = (offset: number) =>
      region.evaluate((node, top) => {
        const target = node.querySelector('#scroll-step');
        if (!target) throw new Error('The step to scroll to is missing.');
        const from = target.getBoundingClientRect().top - node.getBoundingClientRect().top;
        node.scrollTop += from - top;
      }, offset);
    await region.evaluate((node) => {
      node.scrollTop = 0;
    });
    await expect(mark).toHaveCount(0);
    const height = await region.evaluate((node) => node.clientHeight);
    await scrollPhraseTo(height - 8);
    await expect(async () => {
      const [edge, box, anchor] = [await boxOf(region), await boxOf(mark), await boxOf(phrase)];
      const border = await region.evaluate((node) => node.clientTop);
      expect(Math.abs(box.y - anchor.y)).toBeLessThan(1);
      expect(Math.abs(box.y + box.height - (edge.y + border + height))).toBeLessThan(2);
      expect(box.height).toBeLessThan(anchor.height);
    }).toPass();
    await scrollPhraseTo(height - 1);
    await expect(async () => {
      const [edge, box] = [await boxOf(region), await boxOf(mark)];
      const border = await region.evaluate((node) => node.clientTop);
      expect(box.height).toBeGreaterThan(0);
      expect(box.height).toBeLessThan(2);
      expect(Math.abs(box.y + box.height - (edge.y + border + height))).toBeLessThan(1);
    }).toPass();
    await scrollPhraseTo(40);
    await expectMarkOnPhrase();
  });

  test('UIC-ANNOTATION-LAYER-1.2 UIC-ANNOTATION-LAYER-1.3 aligns and hits a mark on a zoomed surface', async ({
    page,
  }) => {
    const demo = page.locator('[data-lab-demo="zoomed"]');
    const phrase = demo.locator('#zoomed-glaze');
    const mark = demo.locator('.ui-annotation-layer__mark');
    const card = demo.locator('.ui-annotation-layer__card');
    const current = demo.locator('[data-lab-current]');
    for (const zoom of ['Stretch 150% by 200%', 'Zoom 150%', 'Actual size']) {
      await demo.getByRole('button', { name: zoom }).click();
      await expect(demo.locator(`[data-lab-zoom="${zoom}"]`)).toBeVisible();
      await expect
        .poll(async () => {
          const [target, drawn] = [await boxOf(phrase), await boxOf(mark)];
          return [drawn.x - target.x, drawn.y - target.y, drawn.width - target.width].map(
            (difference) => Math.abs(difference) < 1,
          );
        })
        .toEqual([true, true, true]);
      const target = await boxOf(phrase);
      expect(Math.abs((await boxOf(card)).y - target.y)).toBeLessThan(1);
      // Just past the phrase's left and bottom edges hits nothing; just inside them, the note.
      await page.mouse.click(target.x - 3, target.y + target.height / 2);
      await page.mouse.click(target.x + target.width / 2, target.y + target.height + 3);
      await expect(current).toHaveText('none');
      await page.mouse.click(target.x + 2, target.y + target.height - 2);
      await expect(current).toHaveText('glaze');
      await demo.getByRole('button', { name: 'Clear' }).click();
    }
  });

  test('UIC-ANNOTATION-LAYER-1.2 UIC-PORTAL-1.8 anchors to targets inside its own shadow root', async ({
    page,
  }) => {
    const demo = page.locator('[data-lab-demo="shadow-notes"]');
    await demo.scrollIntoViewIfNeeded();
    const marks = demo.locator('.ui-annotation-layer__mark');
    const card = demo.locator('.ui-annotation-layer__card');
    await expect(marks).toHaveCount(1);
    await expect(card).not.toHaveAttribute('data-orphaned', 'true');
    const phrase = await boxOf(demo.locator('#shadow-blind'));
    const mark = await boxOf(marks.first());
    expect(Math.abs(mark.y - phrase.y)).toBeLessThan(2);
    await page.getByRole('button', { name: 'Remove the phrase' }).click();
    await expect(marks).toHaveCount(0);
    await expect(card).toHaveAttribute('data-orphaned', 'true');
    await page.getByRole('button', { name: 'Restore the phrase' }).click();
    await expect(marks).toHaveCount(1);
    await expect(card).not.toHaveAttribute('data-orphaned', 'true');
  });

  test('UIC-ANNOTATION-LAYER-2.11 acts on a held press of a control in a card below the current one', async ({
    page,
  }) => {
    const demo = page.locator('[data-lab-demo="pressed"]');
    await demo.scrollIntoViewIfNeeded();
    await expect(demo.locator('[data-lab-current]')).toHaveText('oven');
    const card = demo.locator('.ui-annotation-layer__card').filter({ hasText: 'Line the tins' });
    const doneButton = card.getByRole('button', { name: 'Done' });
    // Measured from the demo's top: cases above it may still settle by a pixel or two, which moves
    // the whole demo but not the card within it.
    const offsetInDemo = async () => (await boxOf(doneButton)).y - (await boxOf(demo)).y;
    const done = await boxOf(doneButton);
    const offset = await offsetInDemo();
    await page.mouse.move(done.x + done.width / 2, done.y + done.height / 2);
    await page.mouse.down();
    // A person holds a press for several frames; the card must not move meanwhile.
    await twoFrames(page);
    expect(await offsetInDemo()).toBeCloseTo(offset, 0);
    await page.mouse.up();
    await expect(demo.locator('[data-lab-done]')).toHaveText('tins');
    await expect(card).toHaveCount(0);
  });

  test('UIC-ANNOTATION-LAYER-2.5 UIC-ANNOTATION-LAYER-2.6 shows markers that open several cards', async ({
    page,
    lab,
  }) => {
    const demo = page.locator('[data-lab-demo="icons"]');
    await demo.scrollIntoViewIfNeeded();
    const margin = demo.getByRole('list', { name: 'Note markers' });
    await expect(margin).toHaveAttribute('data-presentation', 'icons');
    const markers = margin.locator('.ui-annotation-layer__marker');
    await expect(markers).toHaveCount(5);
    // The blind and beans notes share a line: their markers stack without overlap.
    const blind = await boxOf(markers.nth(2));
    const beans = await boxOf(markers.nth(3));
    expect(beans.y).toBeGreaterThanOrEqual(blind.y + blind.height);
    await markers.first().click();
    await markers.nth(3).click();
    await expect(demo.locator('[data-lab-open]')).toHaveText('kitchen, beans');
    await expect(margin.locator('.ui-annotation-layer__card')).toHaveCount(2);
    await expect(markers.nth(3)).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('Escape');
    await expect(markers.nth(3)).toHaveAttribute('aria-expanded', 'false');
    await expect(markers.nth(3)).toBeFocused();
    await page.keyboard.press('Home');
    await expect(markers.first()).toBeFocused();
    const empty = page.locator('[data-lab-demo="empty"] .ui-annotation-layer__margin');
    await expect(empty).toHaveAttribute('data-empty', 'true');
    await expect(empty).toBeHidden();
    await lab.expectAccessible('[data-lab-section="Icons"], [data-lab-section="Empty margin"]');
  });

  test('UIC-ANNOTATION-LAYER-2.7 starts each marker at its own sheet edge', async ({ page }) => {
    const demo = page.locator('[data-lab-demo="staggered"]');
    await demo.scrollIntoViewIfNeeded();
    const markers = demo
      .getByRole('list', { name: 'Sheet notes' })
      .locator('.ui-annotation-layer__marker');
    await expect(markers).toHaveCount(2);
    const wide = await boxOf(markers.first());
    const narrow = await boxOf(markers.nth(1));
    expect(Math.round(wide.x - narrow.x)).toBe(120);
    await markers.nth(1).click();
    await expect(demo.locator('.ui-annotation-layer__card')).toHaveText('Note on rest');
  });

  test('UIC-ANNOTATION-LAYER-2.5 leaves the text room beside markers on a phone', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    const layer = page.locator('[data-lab-demo="live"] .ui-annotation-layer');
    await expect(layer.locator('.ui-annotation-layer__marker')).not.toHaveCount(0);
    await expect(layer.locator('.ui-annotation-layer__card')).toHaveCount(0);
    expect((await boxOf(layer.locator('p').first())).width).toBeGreaterThan(160);
  });
});

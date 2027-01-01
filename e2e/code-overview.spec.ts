import { requireDefined } from '../src/utils/require-defined.js';
import { expect, labTest } from './fixtures.js';
import { boxOf, drag } from './rects.js';

const test = labTest('code-editor', { section: 'Diagnostics in the scrollbar' });

test('UIC-CODE-EDITOR-12.3 paints diagnostic marks inside a usable custom scrollbar track', async ({
  page,
  lab,
}) => {
  const field = page.locator('[data-lab-editor="overview"]');
  const input = field.getByRole('textbox', { name: 'Located diagnostics' });
  const track = field.locator('.ui-scroll-region__track[data-orientation="vertical"]');
  const thumb = track.getByRole('scrollbar');
  const marks = track.locator('.ui-code-editor__scroll-marker');
  await expect(marks).toHaveCount(3);
  await expect(marks.first()).toHaveCSS('background-color', 'rgb(207, 34, 46)');
  await expect(async () => {
    const geometry = await marks.evaluateAll((elements) =>
      elements.map((e) => {
        const track = e.parentElement;
        if (!track) throw new Error('A scroll marker has no track.');
        const r = e.getBoundingClientRect();
        const t = track.getBoundingClientRect();
        return { offset: (r.y - t.y) / t.height, inside: r.x >= t.x && r.right <= t.right };
      }),
    );
    expect(geometry.every((mark) => mark.inside)).toBe(true);
    expect(requireDefined(geometry[0]).offset).toBeCloseTo(11 / 90, 1);
    expect(requireDefined(geometry[2]).offset).toBeCloseTo(75 / 90, 1);
  }).toPass();
  await thumb.focus();
  await thumb.press('End');
  await expect.poll(() => input.evaluate((e) => e.scrollTop)).toBeGreaterThan(1000);
  await thumb.press('Home');
  await expect.poll(() => input.evaluate((e) => e.scrollTop)).toBe(0);
  // The thumb is drawn a frame after the scroll: press it where it sits at the top of the track.
  await expect
    .poll(async () => Math.round((await boxOf(thumb)).y - (await boxOf(track)).y))
    .toBeLessThan(2);
  const box = await boxOf(thumb);
  await drag(
    page,
    { x: box.x + box.width / 2, y: box.y + box.height / 2 },
    { x: box.x + box.width / 2, y: box.y + 80 },
    5,
  );
  await expect.poll(() => input.evaluate((e) => e.scrollTop)).toBeGreaterThan(0);
  await input.fill('const fruit = "Pear";');
  await expect(marks).toHaveCount(0);
  await lab.expectAccessible('[data-lab-editor="overview"]');
});

test('UIC-CODE-EDITOR-12.3 remeasures wrapped diagnostic lines and excerpt positions after resizing', async ({
  page,
}) => {
  const field = page.locator('[data-lab-editor="overview"]');
  const input = field.getByRole('textbox', { name: 'Located diagnostics' });
  const mark = field.locator('.ui-code-editor__scroll-marker').first();
  const horizontalTrack = field.locator('.ui-scroll-region__track[data-orientation="horizontal"]');
  await expect(horizontalTrack).toHaveCount(0);
  const initial = await mark.evaluate((e) => {
    const track = e.parentElement;
    if (!track) throw new Error('The scroll marker has no track.');
    return (e.getBoundingClientRect().y - track.getBoundingClientRect().y) / track.clientHeight;
  });
  await input.fill(
    [
      `// ${'Long source text '.repeat(100)}`,
      ...Array.from({ length: 89 }, (_, i) => `const fruit${i + 2} = "Pear";`),
    ].join('\n'),
  );
  await expect(horizontalTrack).toHaveCount(1);
  await field.getByRole('button', { name: 'Wrap diagnostics' }).click();
  await expect(horizontalTrack).toHaveCount(0);
  // Filling leaves the caret, and the view, at the end; the gutter draws the rows near the view.
  await input.evaluate((element) => {
    element.scrollTop = 0;
    element.dispatchEvent(new Event('scroll'));
  });
  await expect(field.locator('.ui-code-editor__line-number').first()).toHaveText('50');
  await page.setViewportSize({ width: 400, height: 900 });
  await expect(async () => {
    const geometry = await field.evaluate((root) => {
      const input = root.querySelector('textarea');
      const gutter = root.querySelector<HTMLElement>('.ui-code-editor__gutter');
      const line = gutter?.querySelectorAll('.ui-code-editor__line')[11];
      const mark = root.querySelector<HTMLElement>('.ui-code-editor__scroll-marker');
      const track = mark?.parentElement;
      if (!input || !gutter || !line || !mark || !track) throw new Error('The editor is missing.');
      return {
        expected:
          (line.getBoundingClientRect().top -
            gutter.getBoundingClientRect().top +
            gutter.scrollTop) /
          input.scrollHeight,
        actual:
          (mark.getBoundingClientRect().top - track.getBoundingClientRect().top) /
          track.clientHeight,
      };
    });
    expect(geometry.actual).toBeCloseTo(geometry.expected, 2);
    expect(geometry.actual).toBeGreaterThan(initial + 0.1);
  }).toPass();
});

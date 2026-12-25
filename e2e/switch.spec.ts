import type { Locator, Page } from '@playwright/test';
import { expect, labOutput, matrixCell, test } from './fixtures.js';
import { type PaintedColor, paintedFill } from './painted-fill.js';
import { boxOf } from './rects.js';

function cell(page: Page, state: string, value: string): Locator {
  return matrixCell(page, `state=${state} value=${value}`).locator(`.ui-switch`);
}

const pairs = (all: number[][]) => all.filter((_, index) => index % 2 === 0);
test.describe('Switch lab', () => {
  test('UIC-SWITCH-1.1 draws a track whose thumb slides to the end when on', async ({
    page,
    lab,
  }) => {
    await lab.open('switch');
    const offTrack = await boxOf(cell(page, 'resting', 'off').locator('.ui-switch__track'));
    expect(offTrack.width).toBe(30);
    expect(offTrack.height).toBe(18);
    const offThumb = await boxOf(cell(page, 'resting', 'off').locator('.ui-switch__thumb'));
    const onTrack = await boxOf(cell(page, 'resting', 'on').locator('.ui-switch__track'));
    const onThumb = await boxOf(cell(page, 'resting', 'on').locator('.ui-switch__thumb'));
    expect(onThumb.x - onTrack.x - (offThumb.x - offTrack.x)).toBe(12);
    await expect(cell(page, 'resting', 'on').getByRole('switch')).toBeChecked();
    await expect(page.getByRole('switch', { name: 'Show the grid' })).toBeChecked();
    await lab.expectAccessible();
  });

  test('UIC-SWITCH-1.2 flips from the label and Space, and not while locked', async ({
    page,
    lab,
  }) => {
    await lab.open('switch');
    await page.getByText('Bluetooth', { exact: true }).click();
    await expect(labOutput(page, 'Settings')).toHaveText('Wi-Fi on, Bluetooth on');
    await page.keyboard.press('Shift+Tab');
    await expect(page.getByRole('switch', { name: 'Wi-Fi' })).toBeFocused();
    await page.keyboard.press('Space');
    await expect(labOutput(page, 'Settings')).toHaveText('Wi-Fi off, Bluetooth on');
    const locked = cell(page, 'read-only', 'on');
    await locked.locator('.ui-switch__label').click();
    await expect(locked.getByRole('switch')).toBeChecked();
    await expect(cell(page, 'disabled', 'off').getByRole('switch')).toBeDisabled();
  });

  test('UIC-SWITCH-1.3 rings the track on keyboard focus and submits its value', async ({
    page,
    lab,
  }) => {
    await lab.open('switch');
    const wifi = page.locator('[data-lab-field="wifi"]');
    await wifi.getByRole('switch').focus();
    await page.keyboard.press('Tab');
    await page.keyboard.press('Shift+Tab');
    await expect(wifi).toHaveAttribute('data-focus-visible', 'true');
    await expect(wifi.locator('.ui-switch__track')).toHaveCSS('outline-style', 'solid');
    await page.getByText('Push', { exact: true }).click();
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(labOutput(page, 'Submitted')).toHaveText('email, push');
  });
  test('UIC-SWITCH-1.4 sizes the track and thumb as a Boolean Field switch does', async ({
    page,
    lab,
  }) => {
    await lab.open('switch');
    const tracks = { xs: [22, 12, 6], sm: [26, 14, 8], md: [30, 18, 10], lg: [34, 20, 12] };
    /** The track and thumb of the bare switch and of the field's, in each size and value. */
    const measure = async () => {
      const result: number[][] = [];
      for (const size of ['xs', 'sm', 'md', 'lg'] as const) {
        for (const value of ['off', 'on', 'unset']) {
          const scope = matrixCell(page, `size=${size} value=${value}`);
          for (const owner of [':scope > .ui-switch', '.ui-boolean-field .ui-switch']) {
            const control = scope.locator(owner);
            const track = await boxOf(control.locator('.ui-switch__track'));
            const thumb = await boxOf(control.locator('.ui-switch__thumb'));
            expect([track.width, track.height, thumb.width]).toEqual(tracks[size]);
            result.push([thumb.x - track.x, thumb.y - track.y]);
          }
        }
      }
      return result;
    };
    const ltr = await measure();
    // The field's switch sits exactly where the bare one does inside its track.
    expect(pairs(ltr)).toEqual(ltr.filter((_, index) => index % 2 === 1));
    // A larger root font leaves the geometry alone, and right to left mirrors it the same way.
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '20px';
      document.documentElement.dir = 'rtl';
    });
    const rtl = await measure();
    expect(pairs(rtl)).toEqual(rtl.filter((_, index) => index % 2 === 1));
    await expect(
      matrixCell(page, 'size=xs value=unset').locator(':scope > .ui-switch'),
    ).toHaveAttribute('data-indeterminate', 'true');
  });

  test('UIC-SWITCH-1.1 fills a track that is on with the accent color in the dark theme', async ({
    page,
    lab,
  }) => {
    await lab.open('switch', { theme: 'dark' });
    await expect(cell(page, 'resting', 'on').locator('.ui-switch__track')).toHaveCSS(
      'background-color',
      'rgb(31, 111, 235)',
    );
  });

  test('UIC-SWITCH-1.1 keeps its thumb circular during mouse presses and the slide', async ({
    page,
    lab,
  }) => {
    await lab.open('switch');
    const root = page.locator('[data-lab-field="bluetooth"]');
    const track = root.locator('.ui-switch__track');
    await track.scrollIntoViewIfNeeded();
    await track.hover();
    await page.mouse.down();
    await expect(root).toHaveAttribute('data-pressed', 'true');
    const thumb = root.locator('.ui-switch__thumb');
    const pressed = await boxOf(thumb);
    expect(pressed.width).toBe(pressed.height);
    await page.mouse.up();
    await expect(root.getByRole('switch')).toBeChecked();
    const frames = await thumb.evaluate(async (element) => {
      const samples = [];
      for (let frame = 0; frame < 16; frame += 1) {
        await new Promise(requestAnimationFrame);
        const bounds = element.getBoundingClientRect();
        samples.push({ width: bounds.width, height: bounds.height });
      }
      return samples;
    });
    expect(frames.every(({ width, height }) => width === height)).toBe(true);
  });

  test('UIC-SWITCH-1.1 draws a label of zero and is named by it', async ({ page, lab }) => {
    await lab.open('switch');
    const field = page.locator('[data-lab-field="zero"]');
    await expect(field.locator('.ui-switch__label')).toHaveText('0');
    await expect(field.getByRole('switch', { name: '0', exact: true })).toHaveCount(1);
  });

  test('UIC-SWITCH-1.2 edges an invalid track apart from a valid one', async ({ page, lab }) => {
    await lab.open('switch');
    const edge = (selector: string) =>
      page
        .locator(`${selector} .ui-switch__track`)
        .first()
        .evaluate((track) => getComputedStyle(track).borderTopColor);
    expect(await edge('.ui-switch[data-invalid]')).not.toBe(
      await edge('.ui-switch:not([data-invalid], [data-selected], [data-disabled])'),
    );
  });

  test('UIC-SWITCH-1.2 UIC-LABS-3.10 keeps the dashes of a read-only track that is on in forced colors', async ({
    page,
    lab,
  }) => {
    await page.emulateMedia({ forcedColors: 'active' });
    await lab.open('switch', { section: 'Values and states' });
    const track = cell(page, 'read-only', 'on').locator('.ui-switch__track');
    await expect(track).toHaveCSS('border-top-style', 'dashed');
    await expect(track).toHaveCSS('background-clip', 'content-box');
  });

  for (const stylesheet of ['reference', 'shadcn'] as const) {
    for (const theme of ['light', 'dark'] as const) {
      test(`UIC-SWITCH-1.2 dashes the edge of a read-only track where it shows (${stylesheet}, ${theme})`, async ({
        page,
        lab,
      }) => {
        await lab.open('switch', { stylesheet, theme, section: 'Values and states' });
        const look = (state: string, value: string) =>
          cell(page, state, value)
            .locator('.ui-switch__track')
            .evaluate((node) => {
              const style = getComputedStyle(node);
              return {
                edge: `${style.borderTopWidth} ${style.borderTopStyle}`,
                edgeColor: style.borderTopColor,
                fill: style.backgroundColor,
                fillArea: style.backgroundClip,
                gap: style.paddingTop,
              };
            });
        const off = await look('read-only', 'off');
        expect(off.edge).toBe('1px dashed');
        expect(off.edgeColor).not.toMatch(/^rgba\(.*, 0\)$/);
        for (const value of ['on']) {
          const locked = await look('read-only', value);
          const editable = await look('resting', value);
          expect(locked.fill).toBe(editable.fill);
          // The dashes take the fill's color, so a pixel of the page's ground parts the two.
          expect(locked).toMatchObject({
            edge: '1px dashed',
            edgeColor: editable.fill,
            fillArea: 'content-box',
            gap: '1px',
          });
          expect(editable.fillArea).toBe('border-box');
        }
      });
    }
  }
});

/** The luminance of a light gray, from its one channel. */
const luminance = ([red]: PaintedColor) => ((red / 255 + 0.055) / 1.055) ** 2.4;

test('UIC-SWITCH-1.1 UIC-LABS-3.11 stands out while off in shadcn/ui, track from page and thumb from track', async ({
  page,
  lab,
}) => {
  await lab.open('switch', { stylesheet: 'shadcn', theme: 'light', section: 'Values and states' });
  const track = cell(page, 'resting', 'off').locator('.ui-switch__track');
  const fill = await paintedFill(track);
  const thumb = await paintedFill(track.locator('.ui-switch__thumb'));
  const canvas = await paintedFill(page.locator('body'));
  for (const light of [thumb, canvas]) {
    expect((luminance(light) + 0.05) / (luminance(fill) + 0.05)).toBeGreaterThan(3);
  }
});

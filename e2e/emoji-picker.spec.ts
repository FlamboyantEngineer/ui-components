import type { Page } from '@playwright/test';
import { expect, type LabFixture, matrixCell, test } from './fixtures.js';
import { labelOf } from './label-of.js';

async function openPopover(page: Page, lab: LabFixture, theme?: string) {
  await lab.open('emoji-picker', {
    section: ['Popover', 'Custom emoji and drawing'],
    ...(theme && { theme }),
  });
  await page.locator('[data-lab-trigger]').click();
  const picker = page.locator('[data-lab-picker="popover"]');
  await expect(picker.getByRole('grid')).toBeVisible();
  return picker;
}

test.describe('Emoji Picker lab', () => {
  test('UIC-EMOJI-PICKER-1.2 keeps the category browsed when recent and custom tabs arrive', async ({
    page,
    lab,
  }) => {
    await lab.open('emoji-picker', { section: 'Tabs that arrive' });
    const demo = page.locator('[data-lab-demo="arriving"]');
    const smileys = demo.getByRole('tab', { name: 'Smileys & Emotion' });
    await expect(smileys).toHaveAttribute('aria-selected', 'true');
    const grid = demo.getByRole('grid', { name: 'Smileys & Emotion' });
    const first = grid.getByRole('row').first();
    await first.focus();
    await page.keyboard.press('Enter');
    await expect(demo.getByRole('tab', { name: 'Recently used' })).toBeVisible();
    await expect(smileys).toHaveAttribute('aria-selected', 'true');
    await expect(first).toBeFocused();
    await demo.getByRole('button', { name: 'Load custom emoji' }).click();
    await expect(demo.getByRole('tab', { name: 'Custom' })).toBeVisible();
    await expect(smileys).toHaveAttribute('aria-selected', 'true');
    await lab.expectAccessible('[data-lab-demo="arriving"]');
  });

  test('UIC-EMOJI-PICKER-1.2 shows every category tab whole at the default width', async ({
    page,
    lab,
  }) => {
    await lab.open('emoji-picker');
    const lists = page.locator('.ui-emoji-picker__categories .ui-tabs__list:visible');
    await expect(lists.first()).toBeVisible();
    for (const list of await lists.all()) {
      const { scrollWidth, clientWidth } = await list.evaluate((node) => ({
        scrollWidth: node.scrollWidth,
        clientWidth: node.clientWidth,
      }));
      expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
      const widths = await list
        .getByRole('tab')
        .evaluateAll((tabs) => tabs.map((tab) => tab.getBoundingClientRect().width));
      expect(Math.min(...widths)).toBeGreaterThanOrEqual(24);
    }
  });

  test('UIC-EMOJI-PICKER-1.6 renders the emoji in view of a virtualized grid and reaches the last', async ({
    page,
    lab,
  }) => {
    await lab.open('emoji-picker', { section: 'Virtualized' });
    const demo = page.locator('[data-lab-demo="virtualized"]');
    const grid = demo.getByRole('grid', { name: 'Smileys & Emotion' });
    await expect(grid).toHaveAttribute('data-virtualized', 'true');
    const count = Number(await grid.getAttribute('aria-rowcount'));
    const shown = await grid.getByRole('row').count();
    expect(shown).toBeGreaterThan(8);
    expect(shown).toBeLessThan(count || 400);
    const box = await grid.getByRole('row').first().boundingBox();
    expect(box && Math.round(box.width)).toBe(Math.round(box?.height ?? 0));
    await grid.getByRole('row').first().focus();
    await page.keyboard.press('End');
    const focused = grid.locator('[role="row"]:focus');
    await expect(focused).toBeVisible();
    await expect(grid.getByRole('row').first()).not.toBeFocused();
    await demo.getByRole('searchbox').focus();
    await page.keyboard.press('ArrowDown');
    await expect(grid.locator('[role="row"]:focus')).toHaveAttribute('aria-rowindex', '1');
    await lab.expectAccessible('[data-lab-demo="virtualized"]');
    const everyCell = page.locator('[data-lab-demo="every-cell"]');
    const plain = everyCell.getByRole('grid', { name: 'Smileys & Emotion' });
    await expect(plain).not.toHaveAttribute('data-virtualized');
    await expect(plain.getByRole('row')).toHaveCount(count);
  });

  test('UIC-EMOJI-PICKER-1.1 UIC-EMOJI-PICKER-2.4 shows the loading, failed and loaded states', async ({
    page,
    lab,
  }) => {
    test.slow(); // axe walks several hundred emoji cells
    await lab.open('emoji-picker', { section: 'States' });
    const loading = matrixCell(page, 'state=loading skin tones=shown');
    await expect(loading.locator('.ui-emoji-picker')).toHaveAttribute('data-loading', 'true');
    await expect(loading.getByRole('status')).toHaveText('Loading');
    const failed = matrixCell(page, 'state=failed skin tones=shown');
    await expect(failed.getByRole('status')).toHaveText('Emoji could not be loaded.');
    // The custom emoji are not shown, so Enter chooses none of them.
    await failed.getByRole('searchbox').fill('ship');
    await page.keyboard.press('Enter');
    await expect(failed.getByRole('status')).toHaveText('Emoji could not be loaded.');
    await expect(failed.getByRole('searchbox')).toHaveValue('ship');
    await failed.getByRole('searchbox').fill('');
    const loaded = matrixCell(page, 'state=loaded skin tones=shown');
    await expect(loaded.getByRole('grid', { name: 'Smileys & Emotion' })).toBeVisible();
    await expect(loaded.getByRole('radio', { name: 'Medium', exact: true })).toBeChecked();
    const hidden = matrixCell(page, 'state=loaded skin tones=hidden');
    await expect(hidden.getByRole('radiogroup')).toHaveCount(0);
    const box = await loaded.locator('.ui-emoji-picker').boundingBox();
    expect(box?.width).toBe(320);
    await lab.expectAccessible();
  });

  test('UIC-EMOJI-PICKER-3.1 UIC-EMOJI-PICKER-2.1 UIC-EMOJI-PICKER-1.4 searches, chooses and returns focus', async ({
    page,
    lab,
  }) => {
    const picker = await openPopover(page, lab);
    const search = picker.getByRole('searchbox', { name: 'Search emoji' });
    await expect(search).toBeFocused();
    await page.keyboard.type('apple');
    await expect(page.locator('[data-lab-output="search"]')).toHaveText('apple');
    const results = picker.getByRole('grid', { name: 'Search results' });
    await expect(results.getByRole('row').first()).toHaveAccessibleName('red apple');
    await page.keyboard.press('ArrowDown');
    await expect(results.getByRole('row').first()).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(picker).toHaveCount(0);
    await expect(page.locator('[data-lab-output="choice"]')).toHaveText('🍎 red apple (default)');
    await expect(page.locator('[data-lab-output="recent"]')).toHaveText('🍎 👍 :ship_it: 🎉');
    await expect(page.locator('[data-lab-trigger]')).toBeFocused();

    await page.keyboard.press('Enter');
    await expect(picker.getByRole('grid', { name: 'Recently used' })).toBeVisible();
    await expect(picker.getByRole('row').first()).toHaveAccessibleName('red apple');
    await page.keyboard.press('Escape');
    await expect(picker).toHaveCount(0);
    await expect(page.locator('[data-lab-trigger]')).toBeFocused();
  });

  test('UIC-EMOJI-PICKER-1.3 UIC-EMOJI-PICKER-1.2 moves through the grid in two dimensions', async ({
    page,
    lab,
  }) => {
    const picker = await openPopover(page, lab);
    await picker.getByRole('tab', { name: 'Smileys & Emotion' }).click();
    const grid = picker.getByRole('grid', { name: 'Smileys & Emotion' });
    const rows = grid.getByRole('row');
    await rows.first().focus();
    await page.keyboard.press('ArrowDown');
    await expect(rows.nth(8)).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect(rows.nth(9)).toBeFocused();
    await page.keyboard.press('ArrowUp');
    await expect(rows.nth(1)).toBeFocused();
    await expect(picker.locator('.ui-emoji-picker__preview-label')).toHaveText(
      'grinning face with big eyes',
    );
    await page.keyboard.press('End');
    await expect(rows.last()).toBeFocused();
    const cell = await rows.first().boundingBox();
    expect(Math.round(cell?.width ?? 0)).toBe(Math.round(cell?.height ?? 0));
  });

  test('UIC-EMOJI-PICKER-2.4 applies the chosen skin tone and reports it', async ({
    page,
    lab,
  }) => {
    const picker = await openPopover(page, lab);
    await labelOf(picker, 'radio', { name: 'Dark', exact: true }).click();
    await expect(page.locator('[data-lab-output="tone"]')).toHaveText('dark');
    await picker.getByRole('tab', { name: 'People & Body' }).click();
    const wave = picker.getByRole('row', { name: 'waving hand' });
    await expect(wave).toHaveText('👋🏿');
    await wave.click();
    await expect(page.locator('[data-lab-output="choice"]')).toHaveText('👋🏿 waving hand (dark)');
  });

  test('UIC-EMOJI-PICKER-2.3 UIC-EMOJI-PICKER-1.3 shows custom emoji and caller-drawn glyphs', async ({
    page,
    lab,
  }) => {
    await lab.open('emoji-picker', { section: 'Custom emoji and drawing' });
    const picker = page.locator('[data-lab-picker="custom"]');
    const custom = picker.getByRole('grid', { name: 'Custom' });
    await expect(custom.getByRole('row')).toHaveCount(3);
    await expect(custom.getByRole('row').nth(1)).toHaveAccessibleName(':plus_one:');
    const image = custom.locator('.ui-emoji-picker__image').first();
    expect((await image.boundingBox())?.width).toBe(22);
    await picker.getByRole('tab', { name: 'Flags' }).click();
    // The grids are virtualized: a search brings a flag far down the tab into the document.
    await picker.getByRole('searchbox').fill('japan');
    await expect(picker.getByRole('row', { name: 'flag: Japan' })).toHaveText('JP');
    await picker.getByRole('searchbox').fill(':plus_one:');
    await expect(picker.getByRole('grid', { name: 'Search results' })).toBeVisible();
    await expect(picker.getByRole('row').first()).toHaveAccessibleName(':plus_one:');
  });

  test('UIC-EMOJI-PICKER-3.2 passes axe in the dark theme with the popover open', async ({
    page,
    lab,
  }) => {
    test.slow(); // axe walks several hundred emoji cells
    await openPopover(page, lab, 'dark');
    await lab.expectAccessible('.ui-emoji-picker__popover');
    await page.keyboard.press('Escape');
    await lab.expectAccessible();
  });

  test('UIC-EMOJI-PICKER-4.4 names and finds emoji in the language of the locale', async ({
    page,
    lab,
  }) => {
    await lab.open('emoji-picker', { section: 'Languages' });
    const french = page.locator('[data-lab-picker="fr-FR"]');
    const smileys = french.getByRole('grid', { name: 'Smileys & Emotion' });
    await expect(smileys.getByRole('row').first()).toHaveAccessibleName('visage rieur');
    await french.getByRole('searchbox').fill('pomme');
    await expect(
      french
        .getByRole('grid', { name: 'Search results' })
        .getByRole('row', { name: 'pomme rouge' }),
    ).toBeVisible();
    const japanese = page.locator('[data-lab-picker="ja-JP"]');
    await expect(
      japanese.getByRole('grid', { name: 'Smileys & Emotion' }).getByRole('row').first(),
    ).toHaveAccessibleName('にっこり笑う');
  });

  test('UIC-EMOJI-PICKER-5.2 UIC-EMOJI-PICKER-5.3 UIC-EMOJI-PICKER-5.4 offers the chosen categories and emoji', async ({
    page,
    lab,
  }) => {
    await lab.open('emoji-picker', { section: 'Offered emoji' });
    const picker = page.locator('[data-lab-picker="offered"]');
    await expect(picker.getByRole('tab')).toHaveText([
      /Food & Drink$/,
      /Animals & Nature$/,
      /Smileys & Emotion$/,
    ]);
    await expect(picker.getByRole('grid', { name: 'Food & Drink' })).toBeVisible();
    await expect(picker.getByRole('row', { name: 'red apple' })).toBeVisible();
    await expect(picker.getByRole('row', { name: 'hamburger' })).toHaveCount(0);
    const search = picker.getByRole('searchbox');
    await search.fill('melting');
    await expect(picker.getByRole('status')).toHaveText('No results');
    await search.fill('smiling face with tear');
    await expect(picker.getByRole('row').first()).toHaveAccessibleName('smiling face with tear');
    await search.fill('rocket');
    await expect(picker.getByRole('status')).toHaveText('No results');
  });

  test('UIC-EMOJI-PICKER-5.1 leaves out the emoji and flags the platform cannot draw', async ({
    page,
    lab,
  }) => {
    // A platform whose canvas draws Emoji 13.1 at most, and country flags as letters.
    await page.addInitScript(() => {
      // oxlint-disable-next-line unicorn/consistent-function-scoping -- Playwright serializes this callback into the page, so its helpers live inside it
      const unsupported = (glyph: string) =>
        (glyph.codePointAt(0) ?? 0) >= 0x1_fa_e0 ||
        glyph === '\u{1F642}\u200D\u2194\uFE0F' ||
        /^[\u{1F1E6}-\u{1F1FF}]{2}$/u.test(glyph);
      function FakeCanvas() {
        const context = {
          font: '',
          textBaseline: '',
          fillStyle: '',
          glyph: '',
          clearRect() {},
          fillText(glyph: string) {
            context.glyph = glyph;
          },
          getImageData() {
            if (!unsupported(context.glyph))
              return { data: Uint8ClampedArray.from([9, 9, 9, 255]) };
            const red = context.fillStyle === '#ff0000';
            return { data: Uint8ClampedArray.from([red ? 255 : 0, 0, red ? 0 : 255, 255]) };
          },
          measureText: () => ({ width: 16 }),
        };
        return { getContext: () => context };
      }
      Object.defineProperty(window, 'OffscreenCanvas', { value: FakeCanvas });
    });
    const picker = await openPopover(page, lab);
    await picker.getByRole('tab', { name: 'Flags' }).click();
    const flags = picker.getByRole('grid', { name: 'Flags' });
    await expect(flags.getByRole('row', { name: 'chequered flag' })).toBeVisible();
    // The grids are virtualized: the search finds a flag wherever it would sit in the tab.
    await picker.getByRole('searchbox').fill('japan');
    await expect(picker.getByRole('grid', { name: 'Search results' })).toBeVisible();
    await expect(picker.getByRole('row', { name: 'flag: Japan' })).toHaveCount(0);
    await picker.getByRole('searchbox').fill('melting');
    await expect(picker.getByRole('status')).toHaveText('No results');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await expect(picker).toHaveCount(0);

    const drawn = page.locator('[data-lab-picker="custom"]');
    await drawn.getByRole('searchbox').fill('japan');
    await expect(drawn.getByRole('row', { name: 'flag: Japan' })).toHaveText('JP');
  });

  test('UIC-EMOJI-PICKER-5.1 keeps the emoji a color emoji font draws', async ({ page, lab }) => {
    const picker = await openPopover(page, lab);
    await picker.getByRole('searchbox').fill('japan');
    await expect(picker.getByRole('row', { name: 'flag: Japan' })).toBeVisible();
    await picker.getByRole('searchbox').fill('melting');
    await expect(picker.getByRole('row', { name: 'melting face' })).toBeVisible();
  });

  test('UIC-EMOJI-PICKER-6.1 UIC-EMOJI-PICKER-6.2 works in a layout the page composes', async ({
    page,
    lab,
  }) => {
    await lab.open('emoji-picker', { section: 'Composed parts' });
    const picker = page.locator('[data-lab-picker="parts"]');
    const tones = picker.locator('.ui-emoji-picker__skin-tones');
    const search = picker.locator('.ui-emoji-picker__search');
    expect((await tones.boundingBox())?.y).toBeLessThan((await search.boundingBox())?.y ?? 0);
    await expect(picker.locator('.ui-emoji-picker__footer')).toHaveCount(0);
    await labelOf(tones, 'radio', { name: 'Dark', exact: true }).click();
    await picker.getByRole('tab', { name: 'People & Body' }).click();
    await picker.getByRole('row', { name: 'waving hand' }).hover();
    await expect(picker.locator('[data-lab-output="active"]')).toHaveText('👋🏿 waving hand (dark)');
    await picker.getByRole('searchbox').fill('banana');
    await expect(picker.getByRole('grid', { name: 'Search results' })).toBeVisible();
    await page.keyboard.press('ArrowDown');
    await expect(picker.getByRole('row', { name: 'banana' })).toBeFocused();
    await expect(picker.locator('[data-lab-output="active"]')).toHaveText('🍌 banana (default)');
  });

  test('UIC-EMOJI-PICKER-5.1 shows every emoji when the browser denies canvas readback', async ({
    page,
    lab,
  }) => {
    await page.addInitScript(() => {
      OffscreenCanvasRenderingContext2D.prototype.getImageData = () => {
        throw new DOMException(
          'The canvas has been tainted by cross-origin data.',
          'SecurityError',
        );
      };
    });
    await lab.open('emoji-picker', { section: 'States' });
    const loaded = matrixCell(page, 'state=loaded skin tones=shown');
    await expect(loaded.getByRole('grid', { name: 'Smileys & Emotion' })).toBeVisible();
  });
});

test.describe('Emoji Picker lifetime', () => {
  test('UIC-EMOJI-PICKER-3.1 a trigger disabled while open closes its picker and stays closed', async ({
    page,
    lab,
  }) => {
    await page.clock.install();
    await lab.open('emoji-picker', { section: 'Disabled while open' });
    await page.clock.pauseAt(Date.now() + 1000);
    const demo = page.locator('[data-lab-demo="locking-trigger"]');
    const react = demo.getByRole('button', { name: 'React', exact: true });
    await demo.getByRole('button', { name: 'Disable in 2 seconds' }).click();
    await react.click();
    const picker = page.locator('.ui-emoji-picker__popover');
    await expect(picker).toBeVisible();
    await page.clock.runFor(2000);
    await expect(picker).toHaveCount(0);
    await expect(demo.locator('[data-lab-output="trigger"]')).toHaveText('disabled');
    await expect(react).toBeDisabled();
    await demo.getByRole('button', { name: 'Enable' }).click();
    await expect(react).toBeEnabled();
    await expect(picker).toHaveCount(0);
    await react.click();
    await expect(picker).toBeVisible();
    await page.keyboard.type('rocket');
    await page.keyboard.press('Enter');
    await expect(demo.locator('[data-lab-output="chosen"]')).toHaveText('🚀');
  });

  test('UIC-EMOJI-PICKER-3.2 UIC-EMOJI-PICKER-3.1 focuses the search on mount only with autoFocus', async ({
    page,
    lab,
  }) => {
    await lab.open('emoji-picker', { section: 'Focus on mount' });
    const demo = page.locator('[data-lab-demo="emoji-autofocus"]');
    const popupSearch = page
      .getByRole('dialog', { name: 'Popup emoji picker' })
      .getByRole('searchbox');
    await demo.getByRole('button', { name: 'Open the popup picker' }).click();
    await expect(popupSearch).toBeFocused();
    await page.keyboard.press('Escape');
    await demo.getByRole('radio', { name: 'off' }).click();
    await demo.getByRole('button', { name: 'Open the popup picker' }).click();
    await expect(page.getByRole('dialog', { name: 'Popup emoji picker' })).toBeFocused();
    await expect(popupSearch).not.toBeFocused();
    await page.keyboard.press('Escape');

    await demo.getByRole('button', { name: 'Mount the inline picker' }).click();
    const inline = demo.getByRole('dialog', { name: 'Inline emoji picker' });
    await expect(inline).toBeVisible();
    await expect(inline.getByRole('searchbox')).not.toBeFocused();
    await demo.getByRole('radio', { name: 'on' }).click();
    await demo.getByRole('button', { name: 'Mount the inline picker' }).click();
    await expect(inline.getByRole('searchbox')).toBeFocused();
    await lab.expectAccessible('[data-lab-demo="emoji-autofocus"]');
  });
});

test.describe('Emoji Picker lab, inside a dialog', () => {
  test('UIC-EMOJI-PICKER-3.2 keeps the ids of a modal and the picker inside it apart', async ({
    page,
    lab,
  }) => {
    await lab.open('emoji-picker', { section: 'Inside a modal' });
    await page.getByRole('button', { name: 'Choose a status emoji' }).click();
    const modal = page.getByRole('dialog', { name: 'Status emoji' });
    await expect(modal).toBeVisible();
    const picker = modal.locator('[data-lab-picker="modal"]');
    await expect(picker).toHaveAttribute('role', 'dialog');
    await expect(picker).not.toHaveAttribute('id', String(await modal.getAttribute('id')));
  });
});

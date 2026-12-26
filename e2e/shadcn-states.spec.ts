import type { Locator } from '@playwright/test';
import { expect, labDemo, labSection, matrixCell, test } from './fixtures.js';
import { boxOf } from './rects.js';

const themes = ['light', 'dark'] as const;

function readFill(bar: Locator) {
  return bar
    .locator('.ui-progress-bar__fill, .ui-meter__fill')
    .first()
    .evaluate((fill) => getComputedStyle(fill).backgroundColor);
}

/** An invalid control of a lab: its root, the part that draws the frame, and what takes focus. */
const invalidControls = {
  checkbox: ['.ui-checkbox[data-invalid]', '.ui-checkbox__box', 'input'],
  switch: ['.ui-switch[data-invalid]', '.ui-switch__track', 'input'],
  'select-field': [
    '.ui-select-field__select[data-invalid]',
    '.ui-select-field__trigger',
    '.ui-select-field__trigger',
  ],
  'text-field': [
    '.ui-text-field[data-validation="invalid"]:not(:has(.ui-text-field__group[data-framed]))',
    '.ui-text-field__input',
    '.ui-text-field__input',
  ],
  combobox: ['.ui-combobox:has(> [data-invalid])', '.ui-combobox__field', 'input'],
  'number-field': [
    '.ui-number-field[data-validation="invalid"]',
    '.ui-number-field__group',
    'input',
  ],
  'date-time-field': [
    '.ui-date-time-field__picker[data-invalid]',
    '.ui-date-time-field__group',
    '[role="spinbutton"]',
  ],
  'tags-input': ['.ui-tags-input[data-validation="invalid"]', '.ui-tags-input__group', 'input'],
} as const;

/** The edge and shadow an element draws, and what the error and focus tokens stand for on it. */
function readFrame(frame: Locator) {
  return frame.evaluate((element) => {
    const probe = document.createElement('i');
    element.after(probe);
    const resolve = (property: 'color' | 'box-shadow', token: string) => {
      probe.style.setProperty(property, `var(${token})`);
      return getComputedStyle(probe).getPropertyValue(property);
    };
    const tokens = {
      invalidEdge: resolve('color', '--ref-shadcn-invalid-edge'),
      invalidHalo: resolve('box-shadow', '--ref-shadcn-invalid-halo'),
      focusHalo: resolve('box-shadow', '--ref-focus-halo'),
    };
    probe.remove();
    const { borderTopColor, boxShadow } = getComputedStyle(element);
    return { edge: borderTopColor, shadow: boxShadow, tokens };
  });
}

test.describe('shadcn/ui stylesheet states', () => {
  for (const theme of themes) {
    test(`UIC-LABS-3.11 shows an error and keyboard focus alike on every control in ${theme}`, async ({
      page,
      lab,
    }) => {
      test.slow();
      await page.emulateMedia({ reducedMotion: 'reduce' });
      for (const [name, [root, part, target]] of Object.entries(invalidControls)) {
        await lab.open(name, { stylesheet: 'shadcn', theme });
        const control = page.locator(root).first();
        const frame = control.locator(part).first();
        const rest = await readFrame(frame);
        expect(rest.edge, `${name} edge`).toBe(rest.tokens.invalidEdge);
        expect(rest.shadow, `${name} halo`).toBe(rest.tokens.invalidHalo);
        await page.keyboard.press('Tab');
        await control.locator(target).first().focus();
        await expect(frame, `${name} focus`).toHaveCSS('box-shadow', rest.tokens.focusHalo);
      }
    });
  }

  test('UIC-LABS-3.11 fills a disabled combobox as a disabled text field in the dark', async ({
    page,
    lab,
  }) => {
    const readBackground = (selector: string) =>
      page
        .locator(selector)
        .first()
        .evaluate((element) => getComputedStyle(element).backgroundColor);
    await lab.open('combobox', { stylesheet: 'shadcn', theme: 'dark' });
    const combobox = await readBackground('.ui-combobox[data-disabled] .ui-combobox__field');
    await lab.open('text-field', { stylesheet: 'shadcn', theme: 'dark' });
    expect(combobox).toBe(
      await readBackground('.ui-text-field[data-disabled] .ui-text-field__input'),
    );
  });

  test('UIC-LABS-3.11 keeps the edge of a changed or warning select under the pointer', async ({
    page,
    lab,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await lab.open('select-field', { stylesheet: 'shadcn' });
    for (const state of ['[data-dirty]', '[data-validation="warning"]']) {
      const trigger = page
        .locator(`.ui-select-field${state}:not([data-disabled]) .ui-select-field__trigger`)
        .first();
      const { edge } = await readFrame(trigger);
      await trigger.hover();
      await expect(trigger).toHaveAttribute('data-hovered', 'true');
      await expect(trigger).toHaveCSS('border-top-color', edge);
    }
  });

  test('UIC-LABS-3.11 derives the changed mark and the last category again in a dark area', async ({
    page,
    lab,
  }) => {
    const readIn = (theme: string) =>
      page.evaluate((name) => {
        const area = document.createElement('div');
        area.dataset.theme = name;
        document.body.append(area);
        const read = (token: string) => {
          area.style.color = `var(${token})`;
          return getComputedStyle(area).color;
        };
        return {
          dirty: read('--ref-dirty'),
          last: read('--ref-category-7'),
          muted: read('--ref-muted'),
        };
      }, theme);
    await lab.open('text-field', { stylesheet: 'shadcn', theme: 'dark' });
    const onDarkPage = await readIn('dark');
    await lab.open('text-field', { stylesheet: 'shadcn', theme: 'light' });
    const inDarkArea = await readIn('dark');
    expect(inDarkArea.dirty).toBe(onDarkPage.dirty);
    expect(inDarkArea.dirty).not.toBe((await readIn('light')).dirty);
    expect(inDarkArea.last).toBe(inDarkArea.muted);
  });

  for (const theme of themes) {
    test(`UIC-LABS-3.11 UIC-PROGRESS-BAR-1.8 keeps each tone of a bar and a meter apart in ${theme}`, async ({
      page,
      lab,
    }) => {
      await lab.open('progress-bar', { stylesheet: 'shadcn', theme });
      for (const root of ['.ui-progress-bar', '.ui-meter']) {
        const linear = `${root}[data-shape="linear"]:not([data-complete])`;
        const fills = await Promise.all(
          ['success', 'warning', 'danger'].map((tone) =>
            readFill(page.locator(`${linear}[data-tone="${tone}"]`).first()),
          ),
        );
        const neutral = await readFill(
          page
            .locator(
              `${linear}:not([data-tone="success"], [data-tone="warning"], [data-tone="danger"])`,
            )
            .first(),
        );
        expect(new Set([...fills, neutral]).size).toBe(4);
      }
    });
  }

  test('UIC-LABS-3.11 UIC-CARD-5.3 gives a checkbox on a card a box of its own', async ({
    page,
    lab,
  }) => {
    await lab.open('card', { section: 'Card grid', stylesheet: 'shadcn' });
    const box = page
      .locator('.ui-card-grid-item__checkbox:not([data-selected]) .ui-checkbox__box')
      .first();
    const canvas = await page.evaluate(
      () => getComputedStyle(document.documentElement).backgroundColor,
    );
    await expect(box).toHaveCSS('background-color', canvas);
  });

  test('UIC-LABS-3.11 UIC-DIALOG-1.4 tints the edge of a dialog with a tone', async ({
    page,
    lab,
  }) => {
    await lab.open('dialog', { stylesheet: 'shadcn', section: 'Tones and sizes' });
    const edges = new Set<string>();
    for (const tone of ['neutral', 'info', 'success', 'warning', 'danger']) {
      await matrixCell(page, `tone=${tone} size=md`).getByRole('button').click();
      const panel = page.locator('.ui-dialog__panel');
      await expect(panel).toBeVisible();
      edges.add(await panel.evaluate((node) => getComputedStyle(node).boxShadow));
      await page.keyboard.press('Escape');
      await expect(panel).toHaveCount(0);
    }
    expect(edges.size).toBe(5);
  });

  test('UIC-LABS-3.11 UIC-FILTER-BAR-2.2 keeps the value field inside the filter editor', async ({
    page,
    lab,
  }) => {
    await lab.open('filter-bar', { stylesheet: 'shadcn', section: 'Field types' });
    await matrixCell(page, 'type=text state=complete')
      .locator('.ui-filter-bar__chip-button')
      .click();
    const body = await boxOf(page.locator('.ui-filter-bar__editor .ui-popover__body'));
    const input = await boxOf(page.locator('.ui-filter-bar__editor .ui-text-field__input'));
    expect(input.x - body.x).toBeGreaterThan(0);
    expect(body.x + body.width - input.x - input.width).toBeCloseTo(input.x - body.x, 0);
  });

  test('UIC-LABS-3.11 keeps the cross of a media viewer off its header actions', async ({
    page,
    lab,
  }) => {
    await lab.open('media-viewer', { stylesheet: 'shadcn' });
    await page.locator('[data-lab-open="photos-last"]').click();
    const header = page.locator('.ui-media-viewer .ui-dialog__header');
    const cross = await boxOf(header.locator('.ui-dialog__close'));
    const actions = await boxOf(header.locator('.ui-dialog__header-actions'));
    expect(actions.x + actions.width).toBeLessThanOrEqual(cross.x);
  });

  test('UIC-LABS-3.11 UIC-DIALOG-4.4 leaves a closing button with a label whole in the footer', async ({
    page,
    lab,
  }) => {
    await lab.open('dialog', { stylesheet: 'shadcn', section: ['Composed dialogs', 'Sheets'] });
    for (const name of ['View delivery details', 'Open end sheet']) {
      await page.getByRole('button', { name }).click();
      const done = page.getByRole('button', { name: 'Done' });
      await expect(done).toBeVisible();
      const button = await boxOf(done);
      const footer = await boxOf(page.locator('.ui-dialog__footer'));
      expect(button.y).toBeGreaterThanOrEqual(footer.y);
      expect(await done.evaluate((node) => node.scrollWidth - node.clientWidth)).toBe(0);
      await page.keyboard.press('Escape');
      await expect(page.locator('.ui-dialog')).toHaveCount(0);
    }
  });

  test('UIC-LABS-3.1 UIC-LABS-3.11 puts the cross of a dialog at the end of its title in both directions', async ({
    page,
    lab,
  }) => {
    await lab.open('dialog', { stylesheet: 'shadcn' });
    await labDemo(page, 'rtl').getByRole('button').first().click();
    const panel = await boxOf(page.locator('.ui-dialog__panel'));
    const cross = await boxOf(page.locator('.ui-dialog__header .ui-dialog__close'));
    const title = await boxOf(page.locator('.ui-dialog__title'));
    expect(cross.x - panel.x).toBe(8);
    expect(title.x).toBeGreaterThanOrEqual(cross.x + cross.width);
    await page.keyboard.press('Escape');
    await expect(page.locator('.ui-dialog')).toHaveCount(0);
    await labSection(page, 'Header, body and dismissal').getByRole('button').first().click();
    const wide = await boxOf(page.locator('.ui-dialog__panel'));
    const end = await boxOf(page.locator('.ui-dialog__header .ui-dialog__close'));
    expect(wide.x + wide.width - (end.x + end.width)).toBe(8);
  });
});

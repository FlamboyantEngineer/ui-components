import type { Locator, Page } from '@playwright/test';
import { controlHeight, expect, labField, labOutput, matrixCell, test } from './fixtures.js';

function cell(page: Page, variant: string, state: string, layout = 'label-control'): Locator {
  return matrixCell(page, `variant=${variant} state=${state} layout=${layout}`);
}

test.describe('Boolean Field lab', () => {
  test('UIC-BOOLEAN-FIELD-1.2 UIC-BOOLEAN-FIELD-1.4 draws each variant and toggles from the label', async ({
    page,
    lab,
  }) => {
    await lab.open('boolean-field');
    const checkbox = cell(page, 'checkbox', 'resting').getByRole('checkbox', { name: 'Ripe' });
    await expect(checkbox).toBeChecked();
    await cell(page, 'checkbox', 'resting').locator('.ui-field__label').click();
    await expect(checkbox).not.toBeChecked();

    const switchCell = cell(page, 'switch', 'resting');
    const toggle = switchCell.getByRole('switch', { name: 'Ripe' });
    await expect(toggle).toBeChecked();
    const track = switchCell.locator('.ui-switch__track');
    const thumb = switchCell.locator('.ui-switch__thumb');
    const on = await thumb.boundingBox();
    const box = await track.boundingBox();
    expect((on?.x ?? 0) - (box?.x ?? 0)).toBeGreaterThan((box?.width ?? 0) / 2);
    await switchCell.locator('.ui-field__label').click();
    await expect(toggle).not.toBeChecked();
    await expect(async () => {
      const off = await thumb.boundingBox();
      expect((off?.x ?? 0) - (box?.x ?? 0)).toBeLessThan((box?.width ?? 0) / 2);
    }).toPass();

    const segmented = cell(page, 'segmented', 'resting');
    await expect(segmented.getByRole('radiogroup', { name: 'Ripe' })).toBeVisible();
    await expect(segmented.getByRole('radio', { name: 'True' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await expect(cell(page, 'checkbox', 'required').getByRole('checkbox')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    await lab.expectAccessible('[data-lab-section="Layouts and states"]');
  });

  test('UIC-BOOLEAN-FIELD-2.1 UIC-BOOLEAN-FIELD-2.2 toggles with Space and cycles back to unset', async ({
    page,
    lab,
  }) => {
    await lab.open('boolean-field');
    const checkbox = labField(page, 'unset-checkbox').getByRole('checkbox');
    await checkbox.focus();
    await page.keyboard.press('Space');
    await expect(labOutput(page, 'Value')).toHaveText('true');
    await page.keyboard.press('Space');
    await expect(labOutput(page, 'Value')).toHaveText('false');
    await page.keyboard.press('Space');
    await expect(labOutput(page, 'Value')).toHaveText('unset');
    await expect(labField(page, 'unset-switch').locator('.ui-switch__label')).toHaveText(
      'Inherited',
    );
    const segmented = labField(page, 'unset-segmented');
    await segmented.getByRole('radio', { name: 'False' }).click();
    await expect(labOutput(page, 'Value')).toHaveText('false');
    await segmented.getByRole('radio', { name: 'Inherited' }).click();
    await expect(labOutput(page, 'Value')).toHaveText('unset');
    await expect(labField(page, 'captioned').locator('.ui-switch__label')).toHaveText('No');
  });

  test('UIC-BOOLEAN-FIELD-2.3 refuses presses while read-only, undoes and restores', async ({
    page,
    lab,
  }) => {
    await lab.open('boolean-field');
    const locked = cell(page, 'switch', 'read-only').getByRole('switch');
    // oxlint-disable-next-line playwright/no-force-option -- proves a press on the read-only switch changes nothing
    await locked.click({ force: true });
    await expect(locked).toBeChecked();

    const dirty = labField(page, 'dirty');
    const checkbox = dirty.getByRole('checkbox', { name: 'Ripe' });
    await dirty.locator('.ui-checkbox__box').click();
    await expect(dirty).toHaveAttribute('data-dirty', 'true');
    await page.keyboard.press('ControlOrMeta+z');
    await expect(checkbox).not.toBeChecked();
    await page.keyboard.press('ControlOrMeta+Shift+z');
    await expect(checkbox).toBeChecked();
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(labOutput(page, 'Saved')).toHaveText('true');
    await expect(dirty).not.toHaveAttribute('data-dirty');
  });

  test('UIC-BOOLEAN-FIELD-1.4 fills a switch that is on with the accent color in the dark theme', async ({
    page,
    lab,
  }) => {
    await lab.open('boolean-field', { theme: 'dark' });
    await expect(cell(page, 'switch', 'resting').locator('.ui-switch__track')).toHaveCSS(
      'background-color',
      'rgb(31, 111, 235)',
    );
  });
  test('UIC-BOOLEAN-FIELD-3.1 UIC-BOOLEAN-FIELD-3.4 picks from the dropdown with the keyboard', async ({
    page,
    lab,
  }) => {
    await lab.open('boolean-field');
    const resting = cell(page, 'dropdown', 'resting');
    const trigger = resting.getByRole('button', { name: 'True Ripe' });
    await expect(trigger).toHaveCSS('height', `${await controlHeight(page, 'md')}px`);
    await trigger.focus();
    await page.keyboard.press('Enter');
    const listbox = page.getByRole('listbox');
    await expect(listbox.getByRole('option')).toHaveText(['True', 'False']);
    await lab.expectAccessible('.ui-select-field__popover');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(listbox).toBeHidden();
    await expect(resting.locator('.ui-field')).toHaveAttribute('data-value', 'false');
    await expect(resting.getByRole('button', { name: 'False Ripe' })).toBeFocused();
    await expect(
      cell(page, 'dropdown', 'dirty').locator('.ui-select-field__previous del'),
    ).toHaveText('True');
    await expect(
      cell(page, 'dropdown', 'read-only').locator('.ui-select-field__trigger'),
    ).toHaveCSS('border-top-style', 'dashed');

    await labField(page, 'unset-dropdown').getByRole('button').first().click();
    await expect(listbox.getByRole('option')).toHaveText(['Inherited', 'True', 'False']);
    await listbox.getByRole('option', { name: 'True' }).click();
    await expect(labOutput(page, 'Value')).toHaveText('true');
    await expect(
      labField(page, 'dropdown-labels').getByRole('button').first(),
    ).toHaveAccessibleName('Express Delivery');
  });

  test('UIC-BOOLEAN-FIELD-3.2 UIC-BOOLEAN-FIELD-3.3 presses the toggle button at a fixed width', async ({
    page,
    lab,
  }) => {
    await lab.open('boolean-field');
    const toggle = labField(page, 'toggle-labels').locator('.ui-boolean-field__toggle-button');
    await expect(toggle).toHaveAccessibleName('Off Night mode');
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await expect(toggle).toHaveText('Off');
    await expect(toggle.locator('.ui-boolean-field__caption')).toHaveCSS(
      '--ui-boolean-field-caption-width',
      /\d+px/,
    );
    const before = await toggle.boundingBox();
    await toggle.focus();
    await page.keyboard.press('Space');
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    await expect(toggle).toHaveText('Enabled');
    const after = await toggle.boundingBox();
    expect(Math.abs((after?.width ?? 0) - (before?.width ?? 0))).toBeLessThan(0.5);
    await page.keyboard.press('Enter');
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');

    const cycling = labField(page, 'unset-toggle-button').getByRole('button').first();
    await expect(cycling).toHaveText('Inherited');
    await cycling.click();
    await expect(labOutput(page, 'Value')).toHaveText('true');
    const locked = cell(page, 'toggle-button', 'read-only').getByRole('button', {
      name: 'True Ripe',
    });
    await locked.click();
    await expect(locked).toHaveAttribute('aria-pressed', 'true');
    await expect(
      cell(page, 'toggle-button', 'disabled').getByRole('button', { name: 'True Ripe' }),
    ).toBeDisabled();
  });

  test('UIC-BOOLEAN-FIELD-2.3 UIC-BOOLEAN-FIELD-3.4 shows, restores and saves a dirty toggle button', async ({
    page,
    lab,
  }) => {
    await lab.open('boolean-field');
    const dirty = labField(page, 'dirty-toggle');
    const toggle = dirty.locator('.ui-boolean-field__toggle-button');
    await expect(toggle).toHaveAccessibleName('Stale Fresh');
    await toggle.click();
    await expect(dirty).toHaveAttribute('data-dirty', 'true');
    await expect(dirty.locator('.ui-boolean-field__previous del')).toHaveText('Stale');
    await page.keyboard.press('ControlOrMeta+z');
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await page.keyboard.press('ControlOrMeta+Shift+z');
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(labOutput(page, 'Saved fresh')).toHaveText('true');
    await expect(dirty).not.toHaveAttribute('data-dirty');
    await lab.expectAccessible('[data-lab-section="Dirty, restore, undo and forms"]');
  });

  test('UIC-BOOLEAN-FIELD-3.1 UIC-BOOLEAN-FIELD-3.2 pass axe in the dark theme, with the list open', async ({
    page,
    lab,
  }) => {
    await lab.open('boolean-field', { theme: 'dark' });
    await expect(
      labField(page, 'toggle-labels').locator('.ui-boolean-field__toggle-button'),
    ).toHaveCSS('border-top-style', 'solid');
    await cell(page, 'dropdown', 'resting').getByRole('button', { name: 'True Ripe' }).click();
    await expect(page.getByRole('listbox')).toBeVisible();
    await lab.expectAccessible('.ui-select-field__popover');
  });

  test('UIC-BOOLEAN-FIELD-1.5 submits false from the checkbox as the toggle button does', async ({
    page,
    lab,
  }) => {
    await lab.open('boolean-field');
    const form = page.locator('[data-lab-form]');
    await form.getByRole('button', { name: 'Save' }).click();
    await expect(labOutput(page, 'Submitted')).toHaveText('ripe=false fresh=false');
    await labField(page, 'dirty').locator('.ui-checkbox__box').click();
    await form.getByRole('button', { name: 'Save' }).click();
    await expect(labOutput(page, 'Submitted')).toHaveText('ripe=true fresh=false');
  });

  test('UIC-BOOLEAN-FIELD-1.1 starts a two-state control false and a choice unset, required either way', async ({
    page,
    lab,
  }) => {
    await lab.open('boolean-field');
    for (const variant of ['checkbox', 'switch', 'toggle-button']) {
      await expect(cell(page, variant, 'required').locator('.ui-boolean-field')).toHaveAttribute(
        'data-value',
        'false',
      );
    }
    await expect(cell(page, 'checkbox', 'required').getByRole('checkbox')).not.toBeChecked({
      indeterminate: true,
    });
    await expect(cell(page, 'checkbox', 'required').getByRole('checkbox')).not.toBeChecked();
    await expect(cell(page, 'segmented', 'required').locator('.ui-boolean-field')).toHaveAttribute(
      'data-value',
      'unset',
    );
    const consent = labField(page, 'required-consent');
    const box = consent.getByRole('checkbox', { name: 'Accept the terms' });
    await expect(box).not.toBeChecked();
    await expect(box).not.toBeChecked({ indeterminate: true });
    await expect(consent).toHaveAttribute('data-validation', 'invalid');
    await consent.locator('.ui-field__label').click();
    await expect(consent).toHaveAttribute('data-validation', 'valid');
    await consent.locator('.ui-field__label').click();
    await expect(box).not.toBeChecked();
    await expect(box).not.toBeChecked({ indeterminate: true });
    await expect(consent).toHaveAttribute('data-validation', 'invalid');
    const choice = labField(page, 'required-choice');
    await expect(choice.getByRole('radio', { checked: true })).toHaveCount(0);
    await choice.getByText('Keep private').click();
    await expect(choice).toHaveAttribute('data-validation', 'valid');
    await lab.expectAccessible(
      '[data-lab-section="Layouts and states"], [data-lab-section="Required: consent or an answer"]',
    );
  });

  test('UIC-BOOLEAN-FIELD-1.2 sizes every variant with the field at xs, sm, md and lg', async ({
    page,
    lab,
  }) => {
    await lab.open('boolean-field');
    const matrixCells = page.locator(
      'table[data-lab-matrix="variant state size"] td[data-lab-cell]',
    );
    expect(await matrixCells.count()).toBe(5 * 5 * 4);
    const sized = (variant: string, size: string, part: string) =>
      matrixCell(page, `variant=${variant} state=true size=${size}`).locator(part).first();
    const heights = { xs: 20, sm: 24, md: 28, lg: 32 } as const;
    const boxes = { xs: 12, sm: 14, md: 16, lg: 18 } as const;
    const tracks = { xs: [22, 12], sm: [26, 14], md: [30, 18], lg: [34, 20] } as const;
    let previousFont = 0;
    for (const size of ['xs', 'sm', 'md', 'lg'] as const) {
      for (const [variant, part] of [
        ['segmented', '.ui-segmented-choice'],
        ['dropdown', '.ui-select-field__trigger'],
        ['toggle-button', '.ui-boolean-field__toggle-button'],
      ] as const) {
        expect((await sized(variant, size, part).boundingBox())?.height).toBe(heights[size]);
      }
      expect((await sized('checkbox', size, '.ui-checkbox__box').boundingBox())?.height).toBe(
        boxes[size],
      );
      const track = await sized('switch', size, '.ui-switch__track').boundingBox();
      expect([track?.width, track?.height]).toEqual([...tracks[size]]);
      const font = await sized('switch', size, '.ui-field__label').evaluate((node) =>
        Number.parseFloat(getComputedStyle(node).fontSize),
      );
      expect(font).toBeGreaterThan(previousFont);
      previousFont = font;
    }
    // The thumb sits at either end, or in the middle while unset, at the smallest size too.
    const thumbGap = async (state: string) => {
      const scope = matrixCell(page, `variant=switch state=${state} size=xs`);
      const track = await scope.locator('.ui-switch__track').boundingBox();
      const thumb = await scope.locator('.ui-switch__thumb').boundingBox();
      return [
        (thumb?.x ?? 0) - (track?.x ?? 0),
        (track?.x ?? 0) + (track?.width ?? 0) - (thumb?.x ?? 0) - (thumb?.width ?? 0),
      ];
    };
    expect(await thumbGap('false')).toEqual([3, 13]);
    expect(await thumbGap('true')).toEqual([13, 3]);
    expect(await thumbGap('unset')).toEqual([8, 8]);
    await expect(
      matrixCell(page, 'variant=checkbox state=unset size=xs').getByRole('checkbox'),
    ).toBeChecked({ indeterminate: true });
    await expect(
      matrixCell(page, 'variant=toggle-button state=disabled size=lg').getByRole('button'),
    ).toBeDisabled();
  });
});

test('UIC-BOOLEAN-FIELD-3.5 UIC-SEGMENTED-CHOICE-1.3 keeps the False label glyphs inside the segmented label', async ({
  page,
  lab,
}) => {
  await lab.open('boolean-field');
  const label = cell(page, 'segmented', 'resting').locator('.ui-segmented-choice__label', {
    hasText: 'False',
  });
  await expect(async () => {
    const fits = await label.evaluate((element) => {
      const style = getComputedStyle(element);
      const context = document.createElement('canvas').getContext('2d');
      if (!context) throw new Error('No 2D canvas context.');
      context.font = style.font;
      const text = context.measureText(element.textContent ?? '');
      const width = element.getBoundingClientRect().width;
      return (
        text.actualBoundingBoxRight + Number.parseFloat(style.paddingLeft) <= width &&
        text.actualBoundingBoxLeft <= Number.parseFloat(style.paddingLeft)
      );
    });
    expect(fits).toBe(true);
  }).toPass();
});

const styleOf = (part: Locator, property: string) =>
  part.evaluate((element, name) => getComputedStyle(element).getPropertyValue(name), property);

for (const stylesheet of ['reference', 'shadcn'] as const) {
  test(`UIC-BOOLEAN-FIELD-1.2 UIC-BOOLEAN-FIELD-1.4 marks disabled, changed and warned controls of every variant (${stylesheet})`, async ({
    page,
    lab,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await lab.open('boolean-field', { stylesheet });
    const toggle = '.ui-boolean-field__toggle-button';
    expect(
      Number(await styleOf(cell(page, 'toggle-button', 'disabled').locator(toggle), 'opacity')),
    ).toBeLessThan(1);
    const trigger = '.ui-select-field__trigger';
    const look = async (state: string) => {
      const control = cell(page, 'dropdown', state).locator(trigger);
      return [await styleOf(control, 'color'), await styleOf(control, 'opacity')];
    };
    expect(await look('disabled')).not.toEqual(await look('resting'));
    const parts = [
      ['switch', '.ui-switch__track'],
      ['checkbox', '.ui-checkbox__box'],
      ['segmented', '.ui-segmented-choice'],
      ['toggle-button', toggle],
      ['dropdown', trigger],
    ] as const;
    for (const [variant, part] of parts) {
      const edge = async (state: string) => {
        const control = cell(page, variant, state).locator(part);
        return `${await styleOf(control, 'border-top-color')} ${await styleOf(control, 'box-shadow')}`;
      };
      const marks = [await edge('resting'), await edge('dirty'), await edge('warning')];
      expect(new Set(marks).size, `${variant}: ${marks.join(' | ')}`).toBe(3);
    }
  });
}

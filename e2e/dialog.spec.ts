import type { Locator, Page } from '@playwright/test';
import { expect, labOutput, matrix, matrixCell, test } from './fixtures.js';
import { boxOf, drag } from './rects.js';

test('UIC-DIALOG-3.1 UIC-DIALOG-3.4 focuses the first usable body field', async ({ page, lab }) => {
  await lab.open('dialog');
  // Before the field stand a hidden or disabled one, or the target the dialog chose cannot take focus.
  for (const mode of ['hidden', 'fieldset', 'chosen-hidden', 'chosen-plain']) {
    await page.getByRole('button', { name: `Open ${mode} focus case` }).click();
    const dialog = page.getByRole('dialog', { name: `Focus after ${mode}` });
    await expect(dialog.getByRole('textbox', { name: 'Ready' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
  }
});

const sizes = [
  ['sm', 400],
  ['md', 560],
  ['lg', 800],
  ['xl', 1120],
] as const;

/** The `data-lab-*` marker of the element topmost at the centre of `target`. */
async function topmostAt(page: Page, target: Locator, attribute: string) {
  const box = await boxOf(target);
  return page.evaluate(
    ([x, y, name]) =>
      document.elementFromPoint(x, y)?.closest(`[${name}]`)?.getAttribute(name) ?? null,
    [box.x + box.width / 2, box.y + box.height / 2, attribute] as const,
  );
}

test.describe('Dialog lab', () => {
  test('UIC-PRIMITIVES-3.10 leaves the page when its exit is cancelled', async ({ page, lab }) => {
    await lab.open('dialog');
    await page.addStyleTag({
      content:
        '@keyframes leave { to { opacity: 0 } } .ui-dialog[data-exiting], .ui-dialog__panel[data-exiting] { animation: leave 30s both; }',
    });
    await page.getByRole('button', { name: 'Open hidden focus case' }).click();
    const overlay = page.locator('.ui-dialog');
    await expect(page.getByRole('dialog', { name: 'Focus after hidden' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(overlay).toHaveAttribute('data-exiting', 'true');
    await page.addStyleTag({ content: '* { animation: none !important; }' });
    await expect(overlay).toHaveCount(0);
  });

  for (const modifier of ['Control', 'Meta']) {
    test(`UIC-DIALOG-6.1 ${modifier}+Enter on focused Cancel saves once and refuses Cancel while disabled or pending`, async ({
      page,
      lab,
    }) => {
      await lab.open('dialog');
      const opener = matrix(page, 'modal-main').locator('[data-lab-open="save"]');
      await opener.click();
      const dialog = page.getByRole('dialog', { name: 'Add a city' });
      const cancel = dialog.getByRole('button', { name: 'Cancel' });
      const save = dialog.getByRole('button', { name: 'Save' });
      await cancel.focus();
      await page.keyboard.press(`${modifier}+Enter`);
      await expect(dialog).toBeVisible();
      await expect(save).not.toHaveAttribute('data-pending');
      await dialog.getByRole('textbox', { name: 'City' }).fill('Lisbon');
      await cancel.focus();
      await page.keyboard.press(`${modifier}+Enter`);
      await expect(save).toHaveAttribute('data-pending', 'true');
      await expect(cancel).toBeFocused();
      await page.keyboard.press(`${modifier}+Enter`);
      await expect(dialog).toBeVisible();
      await expect(save).toHaveAttribute('data-pending', 'true');
      await page.locator('[data-lab-action="finish"]').click();
      await expect(dialog).toHaveCount(0);
      await expect(matrix(page, 'modal-main').locator('[data-lab-output="saved"]')).toHaveText(
        'Lisbon',
      );
    });
  }
  test('UIC-DIALOG-1.1 UIC-DIALOG-1.4 UIC-DIALOG-3.3 opens every tone and size and returns focus to its button', async ({
    page,
    lab,
  }) => {
    await lab.open('dialog');
    const viewport = page.viewportSize();
    for (const tone of ['neutral', 'danger']) {
      for (const [size, width] of [...sizes, ['full', (viewport?.width ?? 0) - 32] as const]) {
        const button = matrixCell(page, `tone=${tone} size=${size}`, {
          family: 'modal-main',
        }).locator(`button`);
        await button.click();
        const overlay = page.locator(`.ui-dialog[data-lab-modal="${tone}-${size}"]`);
        await expect(overlay).toHaveAttribute('data-tone', tone);
        await expect(overlay).toHaveAttribute('data-size', size);
        const dialog = page.getByRole('dialog');
        await expect(dialog).toHaveAccessibleName(
          `${tone === 'danger' ? 'Delete' : 'Rename'} Report.pdf`,
        );
        const panel = await overlay.locator('.ui-dialog__panel').boundingBox();
        expect(panel?.width).toBeCloseTo(width, 0);
        await page.keyboard.press('Escape');
        await expect(dialog).toHaveCount(0);
        await expect(button).toBeFocused();
      }
    }
    await lab.expectAccessible('[data-lab-section="Tones and sizes"]');
  });

  test('UIC-DIALOG-3.1 UIC-DIALOG-3.2 UIC-DIALOG-5.2 UIC-DIALOG-6.1 saves with Control+Enter once and closes', async ({
    page,
    lab,
  }) => {
    await lab.open('dialog');
    const opener = matrix(page, 'modal-main').locator('[data-lab-open="save"]');
    await opener.click();
    const city = page.getByRole('textbox', { name: 'City' });
    await expect(city).toBeFocused();
    await page.keyboard.press('ControlOrMeta+Enter');
    await expect(page.getByRole('dialog')).toBeVisible();
    await city.fill('Lisbon');
    const save = page.getByRole('button', { name: 'Save' });
    await city.dispatchEvent('keydown', { key: 'Enter', ctrlKey: true, keyCode: 229 });
    await expect(save).not.toHaveAttribute('data-pending');
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'Cancel' })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(save).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(city).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(save).toBeFocused();
    await city.focus();
    await page.keyboard.press('Control+Enter');
    await expect(save).toHaveAttribute('data-pending', 'true');
    await page.keyboard.press('Control+Enter');
    // oxlint-disable-next-line playwright/no-force-option -- proves a press on the pending save saves once
    await save.click({ force: true });
    await expect(matrix(page, 'modal-main').locator('[data-lab-output="saved"]')).toHaveText(
      'none',
    );
    await page.locator('[data-lab-action="finish"]').click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(matrix(page, 'modal-main').locator('[data-lab-output="saved"]')).toHaveText(
      'Lisbon',
    );
    await expect(opener).toBeFocused();
  });

  test('UIC-DIALOG-4.5 fills the body with text fields while short values keep their width', async ({
    page,
    lab,
  }) => {
    await lab.open('dialog');
    await page.getByRole('button', { name: 'Schedule a review' }).click();
    const dialog = page.getByRole('dialog', { name: 'Schedule a review' });
    await expect(dialog).toBeVisible();
    const widths = await dialog.evaluate((node) => {
      const body = node.querySelector('.ui-dialog__body');
      if (!body) throw new Error('no body');
      const style = getComputedStyle(body);
      const room =
        body.clientWidth -
        Number.parseFloat(style.paddingLeft) -
        Number.parseFloat(style.paddingRight);
      const width = (selector: string) =>
        [...node.querySelectorAll(selector)].map((field) => field.getBoundingClientRect().width);
      return {
        room,
        text: width('.ui-text-field'),
        number: width('.ui-number-field'),
        date: width('.ui-date-time-field'),
      };
    });
    expect(widths.room).toBeGreaterThan(400);
    for (const width of widths.text) expect(width).toBeCloseTo(widths.room, 0);
    for (const width of [...widths.number, ...widths.date]) {
      expect(width).toBeLessThanOrEqual(280);
    }
  });

  test('UIC-DIALOG-5.3 keeps a failed save open with the error', async ({ page, lab }) => {
    await lab.open('dialog');
    await matrix(page, 'modal-main').locator('[data-lab-open="save"]').click();
    await page.getByRole('textbox', { name: 'City' }).fill('Kyoto');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('button', { name: 'Save' })).toHaveAttribute(
      'data-pending',
      'true',
    );
    await page.locator('[data-lab-action="fail"]').click();
    await expect(page.getByRole('alert')).toHaveText('The list is full.');
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Save' })).not.toHaveAttribute('data-pending');
    await lab.expectAccessible('.ui-dialog');
  });

  test('UIC-DIALOG-6.3 runs the primary action once from Enter in a field', async ({
    page,
    lab,
  }) => {
    await lab.open('dialog');
    await matrix(page, 'modal-main').locator('[data-lab-open="save"]').click();
    const city = page.getByRole('textbox', { name: 'City' });
    await expect(city).toBeFocused();
    await city.fill('Oslo');
    const save = page.getByRole('button', { name: 'Save' });
    await page.keyboard.press('Enter');
    await expect(save).toHaveAttribute('data-pending', 'true');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Control+Enter');
    await page.locator('[data-lab-action="fail"]').click();
    await expect(page.getByRole('alert')).toHaveText('The list is full.');
    await expect(save).not.toHaveAttribute('data-pending');
    await expect(page.locator('[data-lab-action="fail"]')).toBeDisabled();
    await expect(matrix(page, 'modal-main').locator('[data-lab-output="saved"]')).toHaveText(
      'none',
    );
  });

  test('UIC-DIALOG-1.2 UIC-DIALOG-1.3 UIC-DIALOG-2.1 UIC-DIALOG-2.2 stacks modals below the toast layer', async ({
    page,
    lab,
  }) => {
    await lab.open('dialog');
    const opener = matrix(page, 'modal-main').locator('[data-lab-open="stack"]');
    await opener.click();
    const outer = page.locator('.ui-dialog[data-lab-modal="outer"]');
    await expect(outer).toHaveCSS('z-index', '120');
    await expect(outer).toHaveCSS('position', 'fixed');
    expect(await topmostAt(page, opener, 'data-lab-modal')).toBe('outer');

    await page.getByRole('button', { name: 'Show notice' }).click();
    const notice = page.locator('[data-lab-notice] [role="status"]');
    await expect(notice).toBeVisible();
    await page.getByRole('button', { name: 'Edit dates' }).click();
    const inner = page.locator('.ui-dialog[data-lab-modal="inner"]');
    await expect(page.getByRole('dialog', { name: 'Edit dates' })).toBeVisible();
    await expect(inner).toHaveCSS('z-index', '120');
    expect(await topmostAt(page, page.locator('.ui-dialog__panel').last(), 'data-lab-modal')).toBe(
      'inner',
    );
    expect(await topmostAt(page, notice, 'data-lab-notice')).toBe('');
    const followsOuter = await page.evaluate(() => {
      const [first, second] = document.querySelectorAll('body > .ui-dialog');
      return Boolean(first && second && first.compareDocumentPosition(second) & 4);
    });
    expect(followsOuter).toBe(true);

    const panel = await boxOf(inner.locator('.ui-dialog__panel'));
    await drag(page, { x: panel.x + 20, y: panel.y + 20 }, { x: 8, y: 8 });
    await expect(page.getByRole('dialog', { name: 'Edit dates' })).toBeVisible();
    await page.mouse.click(8, 8);
    await expect(page.getByRole('dialog', { name: 'Edit dates' })).toHaveCount(0);
    await expect(page.getByRole('dialog', { name: 'Trip to Oslo' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Edit dates' })).toBeFocused();

    await page.getByRole('button', { name: 'Edit dates' }).click();
    await expect(page.getByRole('dialog', { name: 'Edit dates' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: 'Edit dates' })).toHaveCount(0);
    await page.mouse.click(8, 8);
    await expect(page.getByRole('dialog', { name: 'Trip to Oslo' })).toBeVisible();
    // An outside press keeps focus in the dialog, so Escape still reaches it.
    await expect(page.getByRole('button', { name: 'Edit dates' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(outer).toHaveCount(0);
    await expect(opener).toBeFocused();
  });

  test('UIC-DIALOG-4.1 UIC-DIALOG-6.1 describes the dialog and leaves Control+Enter to a text area', async ({
    page,
    lab,
  }) => {
    await lab.open('dialog');
    await page.getByRole('button', { name: 'Write a note' }).click();
    const dialog = page.getByRole('dialog', { name: 'Note' });
    await expect(dialog).toHaveAccessibleDescription('Notes stay on this device.');
    await expect(dialog.getByRole('heading', { level: 2 })).toHaveText('Note');
    await expect(dialog.locator('.ui-dialog__header-actions')).toHaveText('Step 1 of 2');
    await expect(page.getByRole('textbox', { name: 'Title' })).toBeFocused();
    const text = page.getByRole('textbox', { name: 'Text' });
    await text.focus();
    await page.keyboard.type('Line one');
    await page.keyboard.press('Control+Enter');
    await expect(dialog).toBeVisible();
    await page.getByRole('textbox', { name: 'Title' }).focus();
    await page.keyboard.press('Control+Enter');
    await expect(dialog).toHaveCount(0);
  });

  test('UIC-DIALOG-5.1 shows footer states and passes an accessibility check', async ({
    page,
    lab,
  }) => {
    await lab.open('dialog');
    await matrixCell(page, 'state=error tone=danger', { family: 'modal-main' })
      .locator('button')
      .click();
    await expect(page.getByRole('alert')).toHaveText('Lisbon is not available.');
    const buttons = page.locator('.ui-dialog__actions button');
    await expect(buttons).toHaveText(['Cancel', 'Apply']);
    await expect(buttons.last()).toHaveAttribute('data-variant', 'destructive');
    await lab.expectAccessible('.ui-dialog');
    await page.keyboard.press('Escape');

    await matrixCell(page, 'state=secondary action tone=neutral', { family: 'modal-main' })
      .locator('button')
      .click();
    await expect(buttons).toHaveText(['Cancel', 'Discard', 'Save']);
    await page.getByRole('button', { name: 'Discard' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);

    await matrixCell(page, 'state=action variant tone=neutral', { family: 'modal-main' })
      .locator('button')
      .click();
    await expect(page.getByRole('button', { name: 'Remove', exact: true })).toHaveAttribute(
      'data-variant',
      'destructive',
    );
    await expect(page.getByRole('button', { name: 'Keep' })).toHaveAttribute(
      'data-variant',
      'primary',
    );
  });

  test('UIC-DIALOG-1.1 works without a stylesheet', async ({ page, lab }) => {
    await lab.open('dialog', { stylesheet: 'none' });
    const button = matrixCell(page, 'tone=neutral size=md', { family: 'modal-main' }).locator(
      'button',
    );
    await button.click();
    await expect(page.getByRole('dialog', { name: 'Rename Report.pdf' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(button).toBeFocused();
  });

  test('UIC-DIALOG-1.4 UIC-DIALOG-5.5 passes an accessibility check in the dark theme', async ({
    page,
    lab,
  }) => {
    // Contrast is checked once the reference fade has finished: mid-animation text is translucent.
    const settled = () =>
      expect(page.locator('.ui-dialog[data-entering], .ui-dialog[data-exiting]')).toHaveCount(0);
    await lab.open('dialog', { theme: 'dark' });
    await matrixCell(page, 'state=error tone=danger', { family: 'modal-main' })
      .locator('button')
      .click();
    await expect(page.getByRole('alert')).toHaveText('Lisbon is not available.');
    await settled();
    await lab.expectAccessible('.ui-dialog');
    await page.keyboard.press('Escape');
    await matrixCell(page, 'state=status tone=neutral', { family: 'modal-main' })
      .locator('button')
      .click();
    await expect(page.locator('.ui-dialog').getByRole('status')).toHaveText('Choose a city.');
    await settled();
    await lab.expectAccessible('.ui-dialog');
  });

  test('UIC-DIALOG-1.4 opens the news tones', async ({ page, lab }) => {
    await lab.open('dialog');
    for (const tone of ['info', 'success', 'warning']) {
      await matrixCell(page, `tone=${tone} size=md`, { family: 'modal-main' })
        .locator(`button`)
        .click();
      const overlay = page.locator(`.ui-dialog[data-lab-modal="${tone}-md"]`);
      await expect(overlay).toHaveAttribute('data-tone', tone);
      // The tone tints the panel's whole border, the same width on every edge.
      const panel = overlay.locator('.ui-dialog__panel');
      await expect(panel).toHaveCSS('border-top-width', '1px');
      await expect(panel).not.toHaveCSS('border-top-color', 'rgb(209, 217, 224)');
      await page.keyboard.press('Escape');
      await expect(overlay).toHaveCount(0);
    }
  });

  test('UIC-DIALOG-2.4 UIC-DIALOG-3.4 UIC-DIALOG-1.5 guards a draft and moves focus to chosen targets', async ({
    page,
    lab,
  }) => {
    await lab.open('dialog');
    const outputs = (name: string) => labOutput(matrix(page, 'modal-main'), name);
    await matrix(page, 'modal-main').locator('[data-lab-open="guarded"]').click();
    const dialog = page.getByRole('dialog', { name: 'Postcard' });
    await expect(dialog.getByRole('textbox', { name: 'City' })).toBeFocused();
    await dialog.getByRole('textbox', { name: 'Message' }).fill('Greetings from Oslo');
    await page.keyboard.press('Escape');
    await expect(dialog).toBeVisible();
    await expect(outputs('refused')).toHaveText('Escape');
    await page.mouse.click(4, 4);
    await expect(dialog).toBeVisible();
    await expect(outputs('refused')).toHaveText('outside press');
    await expect(outputs('exits')).toHaveText('0');
    await lab.expectAccessible('.ui-dialog');
    await dialog.getByRole('textbox', { name: 'Message' }).fill('');
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(matrix(page, 'modal-main').locator('[data-lab-after]')).toBeFocused();
    await expect(outputs('exits')).toHaveText('1');
  });

  test('UIC-DIALOG-8.1 floats a non-modal dialog beside a usable page', async ({ page, lab }) => {
    await lab.open('dialog');
    const opener = matrix(page, 'modal-main').locator('[data-lab-open="floating"]');
    await opener.click();
    const overlay = page.locator('.ui-dialog[data-lab-modal="floating"]');
    await expect(overlay).toHaveAttribute('data-non-modal', 'true');
    await expect(overlay).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    const note = page.getByRole('dialog', { name: 'Notes' }).getByRole('textbox', { name: 'Note' });
    await expect(note).toBeFocused();
    // The page around the panel takes pointer presses and typing while the dialog is open.
    const field = matrix(page, 'modal-main').locator('[data-lab-page-field]');
    await field.click();
    await page.keyboard.type('Lima');
    await expect(field).toHaveValue('Lima');
    await expect(field).toBeFocused();
    await expect(overlay).toBeVisible();
    await lab.expectAccessible('[data-lab-section="Non-modal dialog"]');
    await note.click();
    await page.keyboard.press('Escape');
    await expect(overlay).toHaveCount(0);
    await expect(opener).toBeFocused();
  });

  test('UIC-DIALOG-8.2 opens an anchored dialog against its button', async ({ page, lab }) => {
    await lab.open('dialog');
    const opener = matrix(page, 'modal-main').locator('[data-lab-open="anchored"]');
    await opener.click();
    const popover = page.locator('.ui-dialog[data-lab-modal="anchored"]');
    await expect(popover).toHaveAttribute('data-layer', 'dropdown');
    await expect(popover).toHaveCSS('z-index', '130');
    // Below the button, or above it when the viewport has no room below.
    const placement = await popover.getAttribute('data-placement');
    const button = await boxOf(opener);
    const box = await boxOf(popover);
    if (placement === 'bottom') expect(box.y).toBeGreaterThanOrEqual(button.y + button.height);
    else expect(box.y + box.height).toBeLessThanOrEqual(button.y);
    expect(box.x).toBeCloseTo(button.x, 0);
    await expect(page.getByRole('dialog', { name: 'Rename' })).toBeVisible();
    await expect(popover.getByRole('textbox', { name: 'Name' })).toBeFocused();
    await lab.expectAccessible('.ui-dialog');
    await page.keyboard.press('Escape');
    await expect(popover).toHaveCount(0);
    await expect(opener).toBeFocused();
  });

  test('UIC-DIALOG-2.1 keeps each presentation open on an Escape its content handled', async ({
    page,
    lab,
  }) => {
    await lab.open('dialog');
    const cases = [
      { open: page.getByRole('button', { name: 'Blocking' }), name: 'Comment' },
      { open: page.getByRole('button', { name: 'Anchored' }), name: 'Comment' },
      { open: page.locator('[data-lab-open="floating"]'), name: 'Notes' },
    ];
    for (const { open, name } of cases) {
      await open.click();
      const dialog = page.getByRole('dialog', { name });
      const draft = dialog.locator('[data-lab-draft]');
      await draft.fill('Draft');
      await page.keyboard.press('Escape');
      await expect(draft).toHaveValue('');
      await expect(dialog).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0);
    }
  });
});

for (const [device, viewport] of [
  ['desktop', { width: 1440, height: 900 }],
  ['phone', { width: 390, height: 664 }],
] as const) {
  test(`UIC-DIALOG-1.7 keeps tall dialogs on a ${device} screen`, async ({ page, lab }) => {
    await page.setViewportSize(viewport);
    await lab.open('dialog');
    for (const size of ['sm', 'md', 'lg', 'xl', 'full']) {
      const button = page.getByRole('button', { name: `Open the ${size} terms` });
      await button.scrollIntoViewIfNeeded();
      await button.click();
      const dialog = page.getByRole('dialog', { name: 'Terms of travel' });
      const panel = page.locator(`.ui-dialog[data-lab-modal="tall-${size}"] .ui-dialog__panel`);
      await expect(async () => {
        const box = await panel.boundingBox();
        expect(box?.y).toBeGreaterThanOrEqual(0);
        expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(viewport.height);
      }).toPass();
      for (const control of [
        dialog.getByRole('heading', { name: 'Terms of travel' }),
        dialog.getByRole('button', { name: 'Close' }),
        dialog.getByRole('button', { name: 'Accept' }),
      ]) {
        await expect(control).toBeInViewport({ ratio: 1 });
      }
      const body = dialog.locator('.ui-dialog__body');
      const scrolls = await body.evaluate((node) => node.scrollHeight > node.clientHeight);
      expect(scrolls).toBe(true);
      await body.getByText('Section 24.', { exact: false }).scrollIntoViewIfNeeded();
      await expect(body.getByText('Section 24.', { exact: false })).toBeInViewport();
      await page.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0);
      await expect(button).toBeFocused();
    }
  });
}

test('UIC-DIALOG-9.1 UIC-DIALOG-9.2 UIC-DIALOG-9.3 keeps a draft across closing and reopening', async ({
  page,
  lab,
}) => {
  await lab.open('dialog');
  const demo = page.locator('[data-lab-demo="retained"]');
  const opener = demo.getByRole('button', { name: 'Write a letter' });
  await opener.scrollIntoViewIfNeeded();
  await opener.click();
  const dialog = page.getByRole('dialog', { name: 'Letter' });
  const letter = dialog.getByRole('textbox', { name: 'Letter' });
  await expect(letter).toBeFocused();
  await page.keyboard.type('Dear Ana,');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(opener).toBeFocused();
  const overlay = page.locator('.ui-dialog[data-lab-modal="retained"]');
  await expect(overlay).toHaveAttribute('inert', '');
  await expect(overlay).toBeHidden();
  await opener.click();
  await expect(letter).toHaveValue('Dear Ana,');
  await expect(letter).toBeFocused();
  await expect(demo.locator('[data-lab-output="Body mounts"]')).toHaveText('1');
  await lab.expectAccessible('.ui-dialog[data-lab-modal="retained"]');
  await dialog.getByRole('button', { name: 'Save for later' }).click();
  await expect(opener).toBeFocused();
  await opener.click();
  await dialog.getByRole('button', { name: 'Finish earlier save' }).click();
  await expect(dialog.getByRole('button', { name: 'Save for later' })).toBeVisible();
  await expect(letter).toHaveValue('Dear Ana,');
  await dialog.getByRole('button', { name: 'Done' }).click();
  await expect(opener).toBeFocused();
  await page.mouse.click(5, 5);
  await expect(opener).not.toBeFocused();
});

test('UIC-DIALOG-8.1 keeps a non-modal dialog opened from a blocking one usable', async ({
  page,
  lab,
}) => {
  await lab.open('dialog');
  await page.getByRole('button', { name: 'Trip details' }).click();
  await page
    .getByRole('dialog', { name: 'Trip details' })
    .getByRole('button', { name: 'Notes' })
    .click();
  const notes = page.getByRole('dialog', { name: 'Notes' });
  await expect(notes).toBeVisible();
  const note = notes.getByRole('textbox', { name: 'Note' });
  await expect(note).toBeFocused();
  await note.click();
  await page.keyboard.type('Bring a map');
  await expect(note).toHaveValue('Bring a map');
  await expect(note).toBeFocused();
  // The dialog's own button acts and leaves the dialog open (UIC-DIALOG-1.6).
  await notes.getByRole('button', { name: 'Pin note' }).click();
  await expect(notes.getByRole('button', { name: 'Unpin note' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(notes).toHaveCount(0);
  await expect(page.getByRole('dialog', { name: 'Trip details' })).toBeVisible();
});

for (const name of ['Trip form', 'Trip notes']) {
  test(`UIC-DIALOG-8.1 UIC-HOVER-CARD-1.3 closes the overlays in "${name}" before the dialog on Escape`, async ({
    page,
    lab,
  }) => {
    await lab.open('dialog');
    await page.getByRole('button', { name }).click();
    const dialog = page.getByRole('dialog', { name });
    const field = dialog.getByRole('textbox', { name: 'Name' });
    await expect(field).toBeFocused();
    await dialog.getByRole('button', { name: 'About the trip' }).hover();
    const card = page.getByRole('dialog', { name: 'About the trip' });
    await expect(card).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(card).toHaveCount(0);
    await expect(field).toBeFocused();
    const combobox = dialog.getByRole('combobox', { name: 'Next city' });
    await combobox.click();
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('listbox')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('listbox')).toHaveCount(0);
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
  });
}

test('UIC-DIALOG-8.1 closes a list and a popover on a press elsewhere in a non-modal dialog', async ({
  page,
  lab,
}) => {
  await lab.open('dialog');
  await page.getByRole('button', { name: 'Trip notes' }).click();
  const dialog = page.getByRole('dialog', { name: 'Trip notes' });
  await dialog.getByRole('button', { name: /City/ }).first().click();
  await expect(page.getByRole('listbox')).toBeVisible();
  await dialog.getByRole('heading', { name: 'Trip notes' }).click();
  await expect(page.getByRole('listbox')).toHaveCount(0);
  await dialog.getByRole('button', { name: 'More' }).click();
  await expect(page.getByRole('dialog', { name: 'More' })).toBeVisible();
  // The press also does what it is on: the field takes focus and keeps it.
  await dialog.getByRole('textbox', { name: 'Name' }).click();
  await expect(page.getByRole('dialog', { name: 'More' })).toHaveCount(0);
  await expect(dialog.getByRole('textbox', { name: 'Name' })).toBeFocused();
  await page.keyboard.type('Ana');
  await expect(dialog.getByRole('textbox', { name: 'Name' })).toHaveValue('Ana');
});

test('UIC-DIALOG-4.4 composes a title, description and close button', async ({ page, lab }) => {
  await lab.open('dialog');
  const trigger = page.getByRole('button', { name: 'View delivery details' });
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: 'Delivery details' });
  await expect(dialog).toHaveAccessibleDescription('The parcel ships on Tuesday.');
  await dialog.getByRole('button', { name: 'Done' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

test('UIC-DIALOG-8.3 places sheets against each viewport edge and restores focus', async ({
  page,
  lab,
}) => {
  await lab.open('dialog');
  const edges = [
    ['end', 'right'],
    ['start', 'left'],
    ['top', 'top'],
    ['bottom', 'bottom'],
  ] as const;
  for (const [name, side] of edges) {
    const trigger = page.getByRole('button', { name: `Open ${name} sheet` });
    await trigger.click();
    const overlay = page.locator(`.ui-dialog[data-side="${side}"]`);
    const panel = overlay.locator('.ui-dialog__panel');
    await expect(panel.getByRole('dialog', { name: 'Order summary' })).toBeVisible();
    const bounds = await panel.boundingBox();
    const viewport = page.viewportSize();
    if (!bounds || !viewport) throw new Error('Sheet dimensions unavailable');
    if (side === 'right') expect(bounds.x + bounds.width).toBe(viewport.width);
    if (side === 'left') expect(bounds.x).toBe(0);
    if (side === 'top') expect(bounds.y).toBe(0);
    if (side === 'bottom') expect(bounds.y + bounds.height).toBe(viewport.height);
    await page.keyboard.press('Escape');
    await expect(overlay).toHaveCount(0);
    await expect(trigger).toBeFocused();
  }
});

test('UIC-DIALOG-21.1 keeps an alert open on an outside press', async ({ page, lab }) => {
  await lab.open('dialog');
  const trigger = page.getByRole('button', { name: 'Review interrupted delivery' });
  await trigger.click();
  const dialog = page.getByRole('alertdialog', { name: 'Delivery interrupted' });
  await expect(dialog).toHaveAccessibleDescription('A new address is required.');
  await page.mouse.click(4, 4);
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Return to address' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

test('UIC-DIALOG-6.4 saves with plain Enter in a one-line field, after the number is taken', async ({
  page,
  lab,
}) => {
  await lab.open('dialog', { section: 'Submit on Enter' });
  const output = page.locator('[data-lab-output="submit-on-enter"]');
  await page.getByRole('button', { name: 'Rename the file' }).click();
  const dialog = page.getByRole('dialog', { name: 'Rename the file' });
  const notes = dialog.getByRole('textbox', { name: 'Notes' });
  await notes.fill('first');
  await notes.press('Enter');
  await expect(dialog).toBeVisible();
  const copies = dialog.getByRole('textbox', { name: 'Copies' });
  await copies.fill('5');
  await copies.press('Enter');
  await expect(dialog).toHaveCount(0);
  await expect(output).toHaveText('Saved: 5 copies');
});

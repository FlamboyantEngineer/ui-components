import type { Locator } from '@playwright/test';
import { expect, labTest } from './fixtures.js';

const test = labTest('inline-text-field');

const color = (field: Locator) => field.evaluate((node) => getComputedStyle(node).color);

test.describe('Inline Text Field lab', () => {
  test('UIC-INLINE-TEXT-FIELD-1.1 shows each state without taking focus', async ({ page }) => {
    const empty = page.getByRole('textbox', { name: 'Caption empty editable' });
    await expect(empty).toHaveAttribute('placeholder', 'Add a caption');
    await expect(empty).not.toBeFocused();
    await expect(page.getByRole('textbox', { name: 'Caption filled read only' })).toHaveAttribute(
      'readonly',
      '',
    );
  });

  test('UIC-LABS-3.8 keeps the focus edge of a hovered field', async ({ page }) => {
    const field = page.getByRole('textbox', { name: 'Caption empty editable' });
    const readEdge = () => field.evaluate((node) => getComputedStyle(node).borderTopColor);
    await field.focus();
    const focused = await readEdge();
    await field.hover();
    expect(await readEdge()).toBe(focused);
  });

  test('UIC-INLINE-TEXT-FIELD-1.6 mutes a disabled caption and shows no frame under the pointer', async ({
    page,
  }) => {
    const disabled = page.getByRole('textbox', { name: 'Caption filled disabled' });
    const editable = page.getByRole('textbox', { name: 'Caption filled editable' });
    expect(await color(disabled)).not.toBe(await color(editable));
    await disabled.hover();
    await expect(disabled).toHaveCSS('border-top-color', 'rgba(0, 0, 0, 0)');
    await expect(disabled).toHaveCSS('cursor', 'not-allowed');
  });

  test('UIC-INLINE-TEXT-FIELD-1.2 UIC-INLINE-TEXT-FIELD-1.3 UIC-INLINE-TEXT-FIELD-1.5 edits a caption inside an editable document', async ({
    page,
  }) => {
    const demo = page.locator('[data-lab-demo="document"]');
    const caption = demo.getByRole('textbox', { name: 'Caption' });
    await caption.click();
    await page.keyboard.press('ControlOrMeta+a');
    expect(
      await caption.evaluate((input: HTMLInputElement) => [
        input.selectionStart,
        input.selectionEnd,
      ]),
    ).toEqual([0, 17]);
    await page.keyboard.type('Ripe pears');
    await page.keyboard.press('Backspace');
    await page.keyboard.press('Enter');
    await expect(demo.locator('[data-lab-output="caption"]')).toHaveText('Committed: Ripe pear');
    await page.keyboard.type('s and plums');
    await page.keyboard.press('Escape');
    await expect(caption).toHaveValue('Ripe pear');
    await expect(demo.locator('[data-lab-output="host"]')).toHaveText('Document received: nothing');
    await page.keyboard.press('Tab');
    await expect(demo.locator('[data-lab-output="host"]')).toHaveText(
      'Document received: keydown Tab',
    );
  });

  test('UIC-INLINE-TEXT-FIELD-1.2 UIC-INLINE-TEXT-FIELD-1.3 commits once when the host takes focus back', async ({
    page,
  }) => {
    const demo = page.locator('[data-lab-demo="returning-focus"]');
    const caption = demo.getByRole('textbox', { name: 'Returning caption' });
    await caption.click();
    await page.keyboard.press('End');
    await page.keyboard.type('!');
    await page.keyboard.press('Enter');
    await expect(demo.getByRole('button', { name: 'Document' })).toBeFocused();
    await caption.click();
    await page.keyboard.type('?');
    await page.keyboard.press('Escape');
    await expect(demo.getByRole('button', { name: 'Document' })).toBeFocused();
    await expect(demo.locator('[data-lab-output="calls"]')).toHaveText(
      'Calls: commit A basket of pears!, cancel',
    );
  });
});

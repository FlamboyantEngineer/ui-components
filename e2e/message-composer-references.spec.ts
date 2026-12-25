import type { Page } from '@playwright/test';
import { expect, test } from './fixtures.js';
import { drag } from './rects.js';

const references = (page: Page) => page.locator('[data-lab-composer="references"]');
const chips = (page: Page) =>
  references(page).locator('.ui-message-composer__pill[data-kind="reference"]');

/** Inserts a sample record from the composer's "+" menu. */
async function insertReference(page: Page, label: string) {
  await references(page).getByRole('button', { name: 'Add and more' }).click();
  await page.getByRole('menuitem', { name: new RegExp(`Reference ${label}`) }).click();
  await expect(references(page).getByRole('textbox')).toBeFocused();
}

test.describe('Message Composer references', () => {
  test('UIC-MESSAGE-COMPOSER-4.9 UIC-MESSAGE-COMPOSER-5.3 draws, inserts and sends references with their ids', async ({
    page,
    lab,
  }) => {
    await lab.open('message-composer', { section: ['Record references', 'Selection and ranges'] });
    await expect(chips(page)).toHaveCount(2);
    await expect(chips(page).first().getByRole('link')).toHaveText('TRIP-4 Lisbon weekend');
    await expect(chips(page).first().getByRole('link')).toHaveAttribute('href', '#trip-4');
    await references(page).getByRole('textbox').press('End');
    await insertReference(page, 'NOTE-9');
    await expect(chips(page).last()).toHaveText('Missing item');
    await page.keyboard.press('Enter');
    const sent = page.locator('[data-lab-sent="1"]');
    await expect(sent.locator('.ui-chat-parts__token[data-kind="reference"]')).toHaveCount(3);
    await expect(sent.locator('[data-lab-tokens]')).toContainText(
      'reference 7c2e4f10-9b1a-4d3e-8f6a-2b5c1d0e9a47 14–20',
    );
    await expect(sent.locator('[data-lab-tokens]')).toContainText(
      'reference 0d41b7e2-6c5f-4e9a-a3b8-7f1d2c4e5a90',
    );
    await insertReference(page, 'TRIP-2');
    await page.keyboard.press('Enter');
    await expect(page.locator('[data-lab-sent="2"] [data-lab-tokens]')).toHaveText(
      '(reference 55b0e9c1-3a7d-4f2b-9e6c-8d4a1b7f3c25 0–6)',
    );
    await lab.expectAccessible('[data-lab-section="Record references"]');
  });

  test('UIC-MESSAGE-COMPOSER-4.9 UIC-MESSAGE-COMPOSER-4.3 removes a reference with its button or Backspace and undoes it', async ({
    page,
    lab,
  }) => {
    await lab.open('message-composer', { section: 'Record references' });
    const box = references(page).getByRole('textbox');
    await references(page).getByRole('button', { name: 'Remove TRIP-4' }).click();
    await expect(chips(page)).toHaveCount(1);
    await expect(box).toBeFocused();
    await page.keyboard.press('Control+z');
    await expect(chips(page)).toHaveCount(2);
    await box.press('End');
    for (const _ of ' first') await page.keyboard.press('Backspace');
    await page.keyboard.press('Backspace');
    await expect(chips(page)).toHaveCount(1);
    await expect(references(page).getByRole('status')).toHaveText('NOTE-12 removed');
  });

  test('UIC-MESSAGE-COMPOSER-4.9 UIC-MESSAGE-COMPOSER-3.6 keeps references through a refused send, a remount and a reload', async ({
    page,
    lab,
  }) => {
    await lab.open('message-composer', { section: 'Record references' });
    const box = references(page).getByRole('textbox');
    await box.press('End');
    await insertReference(page, 'NOTE-9');
    await page.getByText('Reject sends', { exact: true }).click();
    await box.press('Enter');
    await expect(page.getByText('Error: The host refused the message.')).toBeVisible();
    await expect(chips(page)).toHaveCount(3);
    await page.getByRole('button', { name: 'Remount the composer' }).click();
    await expect(chips(page)).toHaveCount(3);
    await page.reload();
    await expect(chips(page)).toHaveCount(3);
    await expect(chips(page).last()).toHaveText('Missing item');
  });

  test('UIC-MESSAGE-COMPOSER-4.9 copies a reference as its label', async ({
    page,
    lab,
    context,
  }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await lab.open('message-composer', { section: 'Record references' });
    await references(page)
      .getByRole('textbox')
      .click({ position: { x: 4, y: 4 } });
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.press('ControlOrMeta+c');
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      'Please review TRIP-4 and NOTE-12 first',
    );
  });
});

test.describe('Message Composer reference icon links', () => {
  test('UIC-MESSAGE-COMPOSER-10.3 opens a record in each editor from its icon links, with or without a label link', async ({
    page,
    lab,
  }) => {
    await lab.open('message-composer', { section: 'Reference icon links' });
    const demo = page.locator('[data-lab-demo="reference-links"]');
    const both = demo.locator('.ui-message-reference').first();
    await expect(both.getByRole('link')).toHaveCount(3);
    await expect(both.getByRole('link').first()).toHaveText('SKETCH-3 Garden layout');
    const diagram = both.getByRole('link', { name: 'Open in diagram editor' });
    await expect(diagram).toHaveAttribute('href', '#sketch-3/diagram');
    await diagram.hover();
    await expect(page.getByRole('tooltip')).toHaveText('Open in diagram editor');
    const iconsOnly = demo.locator('.ui-message-reference').nth(1);
    await expect(iconsOnly.getByRole('link')).toHaveCount(2);
    await expect(iconsOnly.getByText('PLAN-7 Day plan')).toBeVisible();
    await iconsOnly.getByRole('link', { name: 'Open in text editor' }).click();
    await expect(page).toHaveURL(/#plan-7\/text$/);
    const chat = demo.locator('.ui-chat-parts__token[data-kind="reference"]');
    await expect(chat.getByRole('link')).toHaveCount(2);
    await lab.expectAccessible('[data-lab-section="Reference icon links"]');
  });
});

test.describe('Message Composer references in running text', () => {
  test('UIC-MESSAGE-COMPOSER-10.4 UIC-MESSAGE-COMPOSER-10.5 keeps the line height of text with references, boxed or inline', async ({
    page,
    lab,
  }) => {
    await lab.open('message-composer', {
      section: ['References in running text', 'References as links'],
    });
    const demo = page.locator('[data-lab-demo="reference-flow"]');
    const paragraphs = demo.locator('p');
    await expect(paragraphs).toHaveCount(5);
    await expect(demo.getByRole('link', { name: 'Open in image view' })).toHaveCount(12);
    await expect(demo.locator('.ui-message-reference[data-variant="inline"]')).toHaveCount(8);
    for (const paragraph of await paragraphs.all()) {
      const { height, line } = await paragraph.evaluate((element) => ({
        height: element.getBoundingClientRect().height,
        line: Number.parseFloat(getComputedStyle(element).lineHeight),
      }));
      const lines = Math.round(height / line);
      expect(lines).toBeGreaterThan(2);
      expect(Math.abs(height - lines * line)).toBeLessThan(1);
    }
    await lab.expectAccessible('[data-lab-section="References in running text"]');
  });

  test('UIC-MESSAGE-COMPOSER-10.6 opens a reference links menu from its button and as its context menu', async ({
    page,
    lab,
  }) => {
    await lab.open('message-composer', { section: 'References in running text' });
    const demo = page.locator('[data-lab-demo="reference-flow"]');
    await demo.getByRole('button', { name: 'View in…' }).first().click();
    const menu = page.getByRole('menu', { name: 'View in…' });
    await expect(menu.getByRole('menuitem')).toHaveText([
      'Open in diagram editor',
      'Open in text editor',
      'Open in image view',
    ]);
    await menu.getByRole('menuitem', { name: 'Open in text editor' }).click();
    await expect(page).toHaveURL(/#SKETCH-3\/text$/);
    await demo.getByText('PLAN-7').nth(2).click({ button: 'right' });
    await expect(page.getByRole('menu', { name: 'Open in…' }).getByRole('menuitem')).toHaveCount(3);
  });
});

const linkDemo = (page: Page) => page.locator('[data-lab-demo="reference-link-text"]');
const paragraph = (page: Page) => linkDemo(page).locator('p[data-lab-paragraph]');

test.describe('Message Composer link references', () => {
  test('UIC-MESSAGE-COMPOSER-10.7 draws references as wrapping link text on the line height', async ({
    page,
    lab,
  }) => {
    await lab.open('message-composer', { section: 'References as links' });
    const links = paragraph(page).getByRole('link');
    await expect(links).toHaveText([
      'SKETCH-3 Garden layout for the north bed and the path beside it',
      'PLAN-7 Day plan',
      'NOTE-12 Packing list for the long weekend away',
      'TRIP-4 Lisbon weekend',
    ]);
    await expect(
      linkDemo(page).locator('.ui-message-reference svg, .ui-message-reference button'),
    ).toHaveCount(0);
    const wrapped = await links.first().evaluate((element) => element.getClientRects().length);
    expect(wrapped).toBeGreaterThan(1);
    const { height, line, box } = await paragraph(page).evaluate((element) => ({
      height: element.getBoundingClientRect().height,
      line: Number.parseFloat(getComputedStyle(element).lineHeight),
      box: getComputedStyle(element.querySelector('.ui-message-reference') ?? element).display,
    }));
    expect(box).toBe('inline');
    const lines = Math.round(height / line);
    expect(Math.abs(height - lines * line)).toBeLessThan(1);
    await expect(
      linkDemo(page).getByRole('link', { name: 'PLAN-7 Day plan', exact: true }),
    ).toHaveCount(3);
    await lab.expectAccessible('[data-lab-section="References as links"]');
  });

  test('UIC-MESSAGE-COMPOSER-10.7 opens the links menu on a click, a right-click and Enter', async ({
    page,
    lab,
  }) => {
    await lab.open('message-composer', { section: 'References as links' });
    const link = paragraph(page).getByRole('link', { name: /^NOTE-12/ });
    const menu = page.getByRole('menu', { name: 'Open in…' });
    await link.click();
    await expect(menu.getByRole('menuitem')).toHaveText([
      'Open in diagram editor',
      'Open in text editor',
      'Open in image view',
    ]);
    await page.keyboard.press('Escape');
    await expect(menu).toHaveCount(0);
    await link.click({ button: 'right' });
    await expect(menu.getByRole('menuitem')).toHaveCount(3);
    await page.keyboard.press('Escape');
    await link.focus();
    await page.keyboard.press('Enter');
    await expect(menu.getByRole('menuitem').first()).toBeFocused();
    await menu.getByRole('menuitem', { name: 'Open in text editor' }).click();
    await expect(page).toHaveURL(/#NOTE-12\/text$/);
  });

  test('UIC-MESSAGE-COMPOSER-10.7 selects a link reference by dragging across it without opening its menu', async ({
    page,
    lab,
  }) => {
    await lab.open('message-composer', { section: 'References as links' });
    const menu = page.getByRole('menu', { name: 'Open in…' });
    const trip = paragraph(page).getByRole('link', { name: /^TRIP-4/ });
    await trip.scrollIntoViewIfNeeded();
    // The widest of the link's line boxes: one at a line's end can be a sliver.
    const row = await trip.evaluate((element) => {
      const widest = [...element.getClientRects()].toSorted((a, b) => b.width - a.width)[0];
      return widest ? { x: widest.x, y: widest.y + widest.height / 2, width: widest.width } : null;
    });
    if (!row || row.width < 24)
      throw new Error(`TRIP-4 has no line box to drag across: ${JSON.stringify(row)}`);
    await expect
      .poll(() =>
        trip.evaluate(
          (element, point) => element.contains(document.elementFromPoint(point.x, point.y)),
          { x: row.x + 4, y: row.y },
        ),
      )
      .toBe(true);
    await drag(page, { x: row.x + 4, y: row.y }, { x: row.x + row.width - 4, y: row.y }, 5);
    const selected = await page.evaluate(() => {
      const selection = document.getSelection();
      return {
        text: selection?.toString() ?? '',
        ranges: selection?.rangeCount ?? 0,
        anchor: selection?.anchorNode?.textContent?.slice(0, 40) ?? null,
        focused: document.activeElement?.textContent?.slice(0, 40) ?? null,
      };
    });
    expect(selected.text, JSON.stringify({ row, ...selected })).toMatch(/\S{3}/);
    await expect(menu).toHaveCount(0);
  });

  test('UIC-MESSAGE-COMPOSER-10.7 copies a paragraph with link references as its words', async ({
    page,
    lab,
    context,
  }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await lab.open('message-composer', { section: 'References as links' });
    await paragraph(page).evaluate((element) => {
      const range = document.createRange();
      range.selectNodeContents(element);
      document.getSelection()?.removeAllRanges();
      document.getSelection()?.addRange(range);
    });
    await page.keyboard.press('ControlOrMeta+c');
    expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(
      /^Compare SKETCH-3 Garden layout .* with PLAN-7 Day plan and NOTE-12 .* TRIP-4 Lisbon weekend so everyone sees the same version tomorrow\.$/s,
    );
  });
});

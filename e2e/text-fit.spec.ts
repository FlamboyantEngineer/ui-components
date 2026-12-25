// Text that does not fit where it was drawn: long addresses, and a larger font size in the browser.

import { expect, test } from './fixtures.js';

const address =
  'https://files.example.com/reports/2026/november/quarterly-summary-final-version-2-approved-by-everyone.pdf';

const texts = [
  ['toast', '.ui-toast'],
  ['banner', '.ui-banner'],
  ['empty-state', '.ui-empty-state'],
  ['card', '.ui-card'],
  ['text-field', '.ui-field__description'],
  ['text-field', '.ui-field__message:not(:empty)'],
] as const;

for (const [name, selector] of texts) {
  test(`UIC-LABS-3.14 breaks a long address inside ${selector}`, async ({ page, lab }) => {
    await lab.open(name);
    if (name === 'toast')
      await page.getByRole('button', { name: 'Every tone, description' }).click();
    const box = page.locator(`#lab-root ${selector}`).first();
    await expect(box).toBeVisible();
    // How far each text of the box runs past it, with the address in its place.
    const overflow = await box.evaluate((element, text) => {
      if (element instanceof HTMLElement) element.style.maxWidth = '320px';
      const range = document.createRange();
      const past: number[] = [];
      const nodes = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
      for (let node = nodes.nextNode(); node; node = nodes.nextNode()) {
        const before = node.textContent ?? '';
        if (before.trim().length < 4 || node.parentElement?.closest('button, a, svg')) continue;
        node.textContent = text;
        range.selectNodeContents(node);
        const end = element.getBoundingClientRect().right;
        past.push(Math.round(range.getBoundingClientRect().right - end));
        node.textContent = before;
      }
      return past;
    }, address);
    expect(overflow.length).toBeGreaterThan(0);
    expect(Math.max(...overflow)).toBeLessThanOrEqual(0);
  });
}

const labels = [
  ['text-field', '.ui-field__label'],
  ['checkbox', '.ui-checkbox__label'],
  ['switch', '.ui-switch__label'],
  ['choice-group', '.ui-choice__label'],
  ['steps', '.ui-steps__description'],
  ['transfer-list', '.ui-transfer-list__title'],
] as const;

for (const [name, selector] of labels) {
  test(`UIC-LABS-3.14 breaks a long word inside ${selector}`, async ({ page, lab }) => {
    await lab.open(name);
    const label = page.locator(`#lab-root ${selector}`).first();
    await expect(label).toBeVisible();
    const past = await label.evaluate((element) => {
      element.textContent = 'Geschwindigkeitsbegrenzungsschilderverordnungstext';
      const holder = element.parentElement;
      if (holder) holder.style.width = '140px';
      const range = document.createRange();
      range.selectNodeContents(element);
      return range.getBoundingClientRect().right - (holder?.getBoundingClientRect().right ?? 0);
    });
    expect(past).toBeLessThanOrEqual(1);
  });
}

const lines = [
  ['calendar-view', '.ui-calendar-view__event'],
  ['timeline', '.ui-timeline__scale-row'],
  ['timeline', '.ui-timeline__item[data-kind="bar"]'],
  ['merge-view', '.ui-merge-view__line'],
  ['text-diff', '.ui-text-diff__line'],
  ['code-editor', '.ui-code-editor__line'],
  ['calendar-view', '.ui-calendar-view__gutter .ui-calendar-view__timed'],
  ['multi-date-field', '.ui-date-time-field__calendar-cell'],
  ['avatar', '.ui-avatar:not([data-size="fill"])'],
  ['avatar-group', '.ui-avatar-group__overflow'],
  ['tag-group', '.ui-tag-group__tag'],
  ['select-field', '.ui-select-field__chip'],
  ['select-field', '.ui-field-previous-value__value'],
] as const;

for (const [name, selector] of lines) {
  test(`UIC-LABS-3.14 grows ${selector} with the browser's font size`, async ({ page, lab }) => {
    await lab.open(name);
    const line = page.locator(`#lab-root ${selector}`).first();
    await expect(line).toBeAttached();
    const height = () => line.evaluate((element) => element.getBoundingClientRect().height);
    const before = await height();
    await page.addStyleTag({ content: 'html { font-size: 32px !important; }' });
    await expect.poll(height).toBeGreaterThan(before * 1.8);
  });
}

test('UIC-LABS-3.14 fits days, initials and tags at twice the font size', async ({ page, lab }) => {
  for (const [name, selector] of [
    ['multi-date-field', '.ui-date-time-field__calendar-cell'],
    ['avatar', '.ui-avatar[data-size="md"] .ui-avatar__initials'],
    ['tag-group', '.ui-tag-group__tag:not(:has(.ui-avatar))'],
  ] as const) {
    await lab.open(name);
    await page.addStyleTag({ content: 'html { font-size: 32px !important; }' });
    // How far the text of each box runs past it, across or down.
    const past = await page.locator(`#lab-root ${selector}`).evaluateAll((elements) =>
      elements.map((element) => {
        const range = document.createRange();
        range.selectNodeContents(element);
        const text = range.getBoundingClientRect();
        const box = element.getBoundingClientRect();
        return Math.round(Math.max(text.right - box.right, text.height - box.height));
      }),
    );
    expect(past.length).toBeGreaterThan(0);
    expect(Math.max(...past)).toBeLessThanOrEqual(0);
  }
});

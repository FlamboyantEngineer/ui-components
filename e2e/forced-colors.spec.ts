import { expect, test } from './fixtures.js';

/**
 * The colors a reader can tell a state by, of an element and its parts, each once. A fill is laid
 * over the page first: the system keeps a color's transparency, and white on white tells nothing.
 */
function readPaint(root: Element): string {
  const context = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('This browser draws no canvas');
  const canvas = getComputedStyle(document.body).backgroundColor;
  const paint = (color: string) => {
    for (const fill of [canvas, color]) {
      context.fillStyle = fill;
      context.fillRect(0, 0, 1, 1);
    }
    return context.getImageData(0, 0, 1, 1).data.join(' ');
  };
  const colors = [root, ...root.querySelectorAll('*')].flatMap((element) => {
    const style = getComputedStyle(element);
    const outline =
      style.outlineStyle === 'none' ? '' : `${style.outlineStyle} ${style.outlineColor}`;
    return [
      `fill ${paint(style.backgroundColor)}`,
      `text ${style.color}`,
      `frame ${style.borderTopColor} ${outline}`,
    ];
  });
  return [...new Set(colors)].sort().join();
}

const chosen: ReadonlyArray<readonly [lab: string, chosen: string, other: string]> = [
  ['switch', '.ui-switch[data-selected]', '.ui-switch:not([data-selected])'],
  [
    'segmented-choice',
    '.ui-segmented-choice__segment[data-selected]',
    '.ui-segmented-choice__segment:not([data-selected])',
  ],
  ['button', '.ui-button[aria-pressed="true"]', '.ui-button[aria-pressed="false"]'],
  [
    'annotation-layer',
    '.ui-comment-thread[data-selected]',
    '.ui-comment-thread:not([data-selected])',
  ],
  ['breadcrumb', '.ui-breadcrumb__link[data-current]', '.ui-breadcrumb__link:not([data-current])'],
  [
    'diagram-canvas',
    '.ui-diagram-canvas__node[data-selected]',
    '.ui-diagram-canvas__node:not([data-selected])',
  ],
  ['tag-group', '.ui-tag-group__tag[data-selected]', '.ui-tag-group__tag:not([data-selected])'],
  ['timeline', '.ui-timeline__item[data-selected]', '.ui-timeline__item:not([data-selected])'],
  ['tree', '.ui-tree__item[data-selected]', '.ui-tree__item:not([data-selected], [data-current])'],
  ['tree', '.ui-tree__item[data-current]', '.ui-tree__item:not([data-selected], [data-current])'],
  ['table', '.ui-table__row[data-selected]', '.ui-table__row:not([data-selected])'],
  ['list-row', '.ui-list-row[data-current]', '.ui-list-row:not([data-current])'],
  [
    'chat-list',
    '.ui-chat-list__conversation[data-selected]',
    '.ui-chat-list__conversation:not([data-selected])',
  ],
  [
    'search-pane',
    '.ui-search-pane__result[data-selected]',
    '.ui-search-pane__result:not([data-selected])',
  ],
];

for (const stylesheet of ['reference', 'shadcn'] as const) {
  for (const [name, selected, other] of chosen) {
    test(`UIC-LABS-3.10 ${name} tells ${selected} apart in forced colors (${stylesheet})`, async ({
      page,
      lab,
    }) => {
      await page.emulateMedia({ forcedColors: 'active' });
      await lab.open(name, { stylesheet });
      const marked = page.locator(`#lab-root ${selected}`).first();
      await expect(marked).toBeVisible();
      const plain = page.locator(`#lab-root ${other}`).first();
      const [paint, plainPaint] = [
        await marked.evaluate(readPaint),
        await plain.evaluate(readPaint),
      ];
      expect(paint).not.toBe(plainPaint);
    });
  }
}

test('UIC-LABS-3.10 the calendar marks the chosen day in forced colors', async ({ page, lab }) => {
  await page.emulateMedia({ forcedColors: 'active' });
  await lab.open('date-time-field');
  const demo = page.locator('[data-lab-demo="host-open-date"]');
  await demo.getByRole('button', { name: 'Open the date field', exact: true }).click();
  const day = page.getByRole('dialog').getByRole('gridcell', { selected: true });
  await expect(day).toBeVisible();
  const canvas = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const cell = day.locator('.ui-date-time-field__calendar-cell');
  await expect(cell).not.toHaveCSS('background-color', canvas);
});

const drawn: ReadonlyArray<readonly [lab: string, part: string]> = [
  ['progress-bar', '.ui-progress-bar__fill'],
  ['progress-bar', '.ui-meter__fill'],
  ['segmented-bar', '.ui-segmented-bar__segment'],
  ['segmented-bar', '.ui-segmented-bar__swatch'],
  ['number-field', '.ui-number-field__fill'],
  ['switch', '.ui-switch__thumb'],
  ['separator', '.ui-separator'],
  ['steps', '.ui-steps__connector'],
];

for (const [name, part] of drawn) {
  test(`UIC-LABS-3.10 ${name} draws ${part} in forced colors`, async ({ page, lab }) => {
    await page.emulateMedia({ forcedColors: 'active' });
    await lab.open(name);
    const canvas = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    const mark = page.locator(`#lab-root div${part}, #lab-root span${part}`).first();
    await expect(mark).toBeAttached();
    await expect(mark).not.toHaveCSS('background-color', canvas);
    await expect(mark).not.toHaveCSS('background-color', /rgba\(.*, 0\)/);
  });
}

for (const [name, track] of [
  ['progress-bar', '.ui-progress-bar__track'],
  ['progress-bar', '.ui-meter__track'],
  ['number-field', '.ui-number-field__track'],
] as const) {
  test(`UIC-LABS-3.10 ${name} outlines ${track} in forced colors`, async ({ page, lab }) => {
    await page.emulateMedia({ forcedColors: 'active' });
    await lab.open(name);
    const edge = page.locator(`#lab-root div${track}`).first();
    await expect(edge).toHaveCSS('outline-style', 'solid');
  });
}

test('UIC-LABS-3.10 tells a focused row from a chosen one in forced colors', async ({
  page,
  lab,
}) => {
  await page.emulateMedia({ forcedColors: 'active' });
  await lab.open('tree');
  const rows = page.locator('#lab-root .ui-tree[data-selected-mark="tint"] .ui-tree__item');
  const chosen = rows.and(page.locator('[data-selected]')).first();
  await expect(chosen).toHaveCSS('outline-style', 'solid');
  await page.keyboard.press('Tab');
  await chosen.focus();
  await expect(chosen).toHaveCSS('outline-style', 'double');
});

test('UIC-LABS-3.10 marks inserted words and annotated text by a line in forced colors', async ({
  page,
  lab,
}) => {
  await page.emulateMedia({ forcedColors: 'active' });
  await lab.open('text-diff');
  await expect(page.locator('.ui-inline-text-diff__added').first()).toHaveCSS(
    'text-decoration-line',
    'underline',
  );
  await lab.open('annotation-layer');
  const mark = page.locator('.ui-annotation-layer__mark').first();
  await expect(mark).toHaveCSS('background-color', /, 0\)$/);
  await expect(mark).toHaveCSS('border-bottom-style', 'solid');
});

test('UIC-LABS-3.10 draws no transparent border in forced colors', async ({ page, lab }) => {
  await page.emulateMedia({ forcedColors: 'active' });
  await lab.open('tree');
  const caret = page.locator(
    '#lab-root .ui-tree[data-current-mark="caret"] .ui-tree__item:not([data-current]) .ui-tree__state-mark',
  );
  const edge = await caret
    .first()
    .evaluate((mark) => getComputedStyle(mark, '::before').borderInlineStartColor);
  expect(edge).toBe('rgba(0, 0, 0, 0)');
  await lab.open('board');
  const card = page.locator('#lab-root .ui-board__card').first();
  await card.scrollIntoViewIfNeeded();
  const canvas = await card.evaluate((node) => {
    const probe = document.createElement('i');
    probe.style.color = 'Canvas';
    node.append(probe);
    const { color } = getComputedStyle(probe);
    probe.remove();
    return color;
  });
  await expect(card).toHaveCSS('border-bottom-color', canvas);
});

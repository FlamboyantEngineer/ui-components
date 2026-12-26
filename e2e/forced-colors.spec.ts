import { expect, test } from './fixtures.js';
import { boxOf } from './rects.js';

/**
 * The colors a reader can tell a state by, of an element and its parts, each once: an extra part
 * that paints the page's own color tells nothing.
 */
function readPaint(root: Element): string {
  const canvas = getComputedStyle(document.body).backgroundColor;
  const colors = [root, ...root.querySelectorAll('*')].flatMap((element) => {
    const style = getComputedStyle(element);
    const background = style.backgroundColor.endsWith(', 0)') ? canvas : style.backgroundColor;
    return [
      `fill ${background}`,
      `text ${style.color}`,
      `frame ${style.borderTopColor} ${style.outlineStyle} ${style.outlineColor}`,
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
  ['carousel', '.ui-carousel__dot[data-current]', '.ui-carousel__dot:not([data-current])'],
  [
    'color-swatch',
    '.ui-color-swatch-picker__item[data-selected]',
    '.ui-color-swatch-picker__item:not([data-selected])',
  ],
  [
    'state-machine-view',
    '[data-presentation="sequence"] .ui-state-machine-view__state[data-current]',
    '[data-presentation="sequence"] .ui-state-machine-view__state:not([data-current], [data-selected])',
  ],
  [
    'state-machine-view',
    '[data-presentation="sequence"] .ui-state-machine-view__state[data-selected]:not([data-current])',
    '[data-presentation="sequence"] .ui-state-machine-view__state:not([data-current], [data-selected])',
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

/** The contrast ratio of an element's text on its own fill, laid over the page's canvas. */
function readContrast(element: Element): number {
  const context = document.createElement('canvas').getContext('2d');
  if (!context) throw new Error('No canvas to blend the colors on');
  const blend = (...layers: string[]) => {
    for (const layer of layers) {
      context.fillStyle = layer;
      context.fillRect(0, 0, 1, 1);
    }
    const [red = 0, green = 0, blue = 0] = context.getImageData(0, 0, 1, 1).data;
    const linear = [red, green, blue].map((value) => {
      const share = value / 255;
      return share <= 0.04 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * (linear[0] ?? 0) + 0.7152 * (linear[1] ?? 0) + 0.0722 * (linear[2] ?? 0);
  };
  const canvas = getComputedStyle(document.body).backgroundColor;
  const { backgroundColor, color } = getComputedStyle(element);
  const fill = blend(canvas, backgroundColor);
  const text = blend(canvas, backgroundColor, color);
  return (Math.max(fill, text) + 0.05) / (Math.min(fill, text) + 0.05);
}

/** The chosen things that take the system selection fill, whose text must read on it. */
const filled: ReadonlyArray<readonly [lab: string, chosen: string]> = [
  ['navigation-rail', '.ui-navigation-rail__link[data-current]'],
  ['navigation-menu', '.ui-navigation-menu__link[data-current]'],
  ['segmented-choice', '.ui-segmented-choice__segment[data-selected]'],
  ['button', '.ui-button[data-selected]'],
  ['tag-group', '.ui-tag-group__tag[data-selected]'],
  ['timeline', '.ui-timeline__item[data-selected]'],
  ['pagination', '.ui-pagination__page[data-current]'],
];

for (const stylesheet of ['reference', 'shadcn'] as const) {
  for (const [name, selected] of filled) {
    test(`UIC-LABS-3.10 ${name} writes a chosen element in readable text in forced colors (${stylesheet})`, async ({
      page,
      lab,
    }) => {
      await page.emulateMedia({ forcedColors: 'active' });
      await lab.open(name, { stylesheet });
      const marked = page.locator(`#lab-root ${selected}`).first();
      await expect(marked).toBeAttached();
      await expect(async () => {
        expect(await marked.evaluate(readContrast)).toBeGreaterThanOrEqual(4.5);
      }).toPass();
    });
  }
}

test('UIC-LABS-3.10 the calendar marks the chosen day in forced colors', async ({ page, lab }) => {
  await page.emulateMedia({ forcedColors: 'active' });
  await lab.open('date-time-field', { section: 'Open state' });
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

test('UIC-LABS-3.10 number-field draws the marks of its slider in forced colors', async ({
  page,
  lab,
}) => {
  await page.emulateMedia({ forcedColors: 'active' });
  await lab.open('number-field');
  const mark = page.locator('#lab-root .ui-number-field__mark').first();
  const [color, canvas] = await mark.evaluate((node) => [
    getComputedStyle(node, '::before').backgroundColor,
    getComputedStyle(document.body).backgroundColor,
  ]);
  expect(color).not.toBe(canvas);
  expect(color).not.toBe('rgba(0, 0, 0, 0)');
});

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

const loadingSection = 'Overlays over content that loads';
const panels: ReadonlyArray<
  readonly [panel: string, lab: string, opener: RegExp, section: string | undefined]
> = [
  ['.ui-dialog__panel', 'portal', /^Loading dialog$/, loadingSection],
  ['.ui-menu-popover', 'portal', /^Loading menu$/, loadingSection],
  ['.ui-select-field__popover', 'portal', /Loading town/, loadingSection],
  ['.ui-popover', 'popover', /./, undefined],
];

for (const [panel, name, opener, section] of panels) {
  test(`UIC-LABS-3.10 shadcn/ui edges ${panel} in forced colors and under more contrast`, async ({
    page,
    lab,
  }) => {
    await lab.open(name, { stylesheet: 'shadcn', section });
    await page.locator('#lab-root').getByRole('button', { name: opener }).first().click();
    const surface = page.locator(panel).first();
    await expect(surface).toBeVisible();
    const usual = await surface.evaluate((element) => getComputedStyle(element).boxShadow);
    await page.emulateMedia({ contrast: 'more' });
    await expect(surface).not.toHaveCSS('box-shadow', usual);
    await page.emulateMedia({ contrast: null, forcedColors: 'active' });
    await expect(surface).toHaveCSS('border-top-style', 'solid');
    await expect(surface).toHaveCSS('border-top-width', '1px');
  });
}

for (const stylesheet of ['reference', 'shadcn'] as const) {
  test(`UIC-LABS-3.10 a tooltip has an edge and no arrow in forced colors (${stylesheet})`, async ({
    page,
    lab,
  }) => {
    await page.emulateMedia({ forcedColors: 'active' });
    await lab.open('tooltip', { stylesheet });
    await page.keyboard.press('Tab');
    await page.locator('#lab-root').getByRole('button').first().focus();
    const tooltip = page.getByRole('tooltip', { name: 'Save changes' });
    await expect(tooltip).toHaveCSS('border-top-style', 'solid');
    await expect(tooltip.locator('.ui-tooltip__arrow')).toBeHidden();
  });
}

test('UIC-LABS-3.10 grid-size-picker draws the size being picked in forced colors', async ({
  page,
  lab,
}) => {
  await page.emulateMedia({ forcedColors: 'active' });
  await lab.open('grid-size-picker');
  const cells = page.locator('#lab-root .ui-grid-size-picker__cell');
  await cells.nth(1).hover();
  const inRange = page.locator('#lab-root .ui-grid-size-picker__cell[data-in-range]').first();
  await expect(inRange).toBeVisible();
  const outside = page.locator('#lab-root .ui-grid-size-picker__cell:not([data-in-range])').first();
  expect(await inRange.evaluate(readPaint)).not.toBe(await outside.evaluate(readPaint));
});

test('UIC-LABS-3.10 zoom-control draws its slider track in forced colors', async ({
  page,
  lab,
}) => {
  await page.emulateMedia({ forcedColors: 'active' });
  await lab.open('zoom-control');
  const slider = page.locator('#lab-root .ui-zoom-control__slider').first();
  await slider.scrollIntoViewIfNeeded();
  const { x, y, width, height } = await boxOf(slider);
  // A strip beside the thumb, across the track and above it: the pictures are equal without one.
  const strip = { x: x + width - 12, width: 8, height: 6 };
  const track = await page.screenshot({ clip: { ...strip, y: y + height / 2 - 3 } });
  const above = await page.screenshot({ clip: { ...strip, y: y + 1 } });
  expect(track.equals(above)).toBe(false);
});

test('UIC-LABS-3.10 UIC-BADGE-1.2 a bare badge draws no frame in forced colors', async ({
  page,
  lab,
}) => {
  await page.emulateMedia({ forcedColors: 'active' });
  await lab.open('badge');
  await expect(page.locator('#lab-root .ui-badge[data-bare]').first()).toHaveCSS(
    'border-top-width',
    '0px',
  );
});

test('UIC-LABS-3.10 state-machine-view keeps the boxes of a sequence apart in forced colors', async ({
  page,
  lab,
}) => {
  await page.emulateMedia({ forcedColors: 'active' });
  await lab.open('state-machine-view');
  const states = page
    .locator('#lab-root [data-presentation="sequence"]')
    .first()
    .locator('.ui-state-machine-view__state');
  await expect(states.first()).toHaveCSS('border-top-width', '1px');
  const first = await boxOf(states.nth(0));
  const second = await boxOf(states.nth(1));
  expect(first.x + first.width).toBeLessThanOrEqual(second.x + 1);
});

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

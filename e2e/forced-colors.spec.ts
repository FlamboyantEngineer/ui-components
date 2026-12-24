import { readdirSync } from 'node:fs';
import { expect, test } from './fixtures.js';

const labNames = readdirSync('labs')
  .filter((file) => file.endsWith('.html') && file !== 'index.html')
  .map((file) => file.slice(0, -'.html'.length))
  .sort();

/** Tab stops kept per lab: enough to reach the first controls of every matrix. */
const tabStops = 12;

/**
 * The focused element, unless it is outside the lab content or shows no visible outline on itself
 * or on an element between it and its nearest hook element.
 */
async function focusWithoutOutline(): Promise<string | null> {
  // Focus-visible state arrives with the next render.
  await new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(resolve));
  });
  const host = document.activeElement;
  if (!host || !document.querySelector('#lab-root')?.contains(host)) return null;
  // Focus inside a shadow root or a same-origin frame shows its ring there.
  const innerFocus = (element: Element) =>
    element instanceof HTMLIFrameElement
      ? element.contentDocument?.activeElement
      : element.shadowRoot?.activeElement;
  let focused = host;
  for (let inner = innerFocus(host); inner; inner = innerFocus(inner)) focused = inner;
  for (let element: Element | null = focused; element; element = element.parentElement) {
    const style = getComputedStyle(element);
    if (style.outlineStyle !== 'none' && Number.parseFloat(style.outlineWidth) > 0) return null;
    if (/(?:^|\s)ui-/.test(element.className)) break;
  }
  return `${focused.tagName.toLowerCase()}.${focused.className}`;
}

for (const name of labNames) {
  test(`UIC-LABS-3.10 ${name} keeps a visible focus ring in forced colors`, async ({
    page,
    lab,
  }) => {
    await page.emulateMedia({ forcedColors: 'active' });
    await lab.open(name);
    await page.locator('#lab-root').evaluate((root) => {
      root.tabIndex = -1;
      root.focus();
    });
    for (let stop = 0; stop < tabStops; stop += 1) {
      await page.keyboard.press('Tab');
      // A ring can arrive after focus: a frame learns of focus inside it from a message its
      // document posts, so each stop waits for its ring rather than reading it once.
      await expect
        .poll(() => page.evaluate(focusWithoutOutline), { message: `tab stop ${stop + 1}` })
        .toBeNull();
    }
  });
}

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
];

for (const stylesheet of ['reference', 'shadcn'] as const) {
  for (const [name, selected, other] of chosen) {
    test(`UIC-LABS-3.10 ${name} tells a selected element apart in forced colors (${stylesheet})`, async ({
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

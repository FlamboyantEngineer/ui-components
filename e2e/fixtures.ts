import AxeBuilder from '@axe-core/playwright';
import { expect, type Locator, type Page, test as base } from '@playwright/test';
import {
  acceptedEverywhere,
  acceptedIncomplete,
  ungatedIncompleteRules,
} from './axe-incomplete.js';

export interface OpenLabOptions {
  /** `none`, `reference` (default), `shadcn` or a stylesheet URL. */
  stylesheet?: string;
  theme?: string;
  themeAttribute?: string;
  /** Draws only the lab sections with these titles, so a test of one section skips the others. */
  section?: string | readonly string[];
  /** Milliseconds the chat labs' fake agent waits between the chunks of a reply. */
  pause?: number;
}

export interface LabFixture {
  /** Opens `labs/<name>.html` with the given stylesheet and waits until it has rendered and its stylesheet and fonts have loaded. */
  open(name: string, options?: OpenLabOptions): Promise<void>;
  /** Runs axe on the lab content and fails on any violation or unaccepted incomplete result. */
  expectAccessible(selector?: string): Promise<void>;
  /** Page and console errors collected so far; the fixture fails the test if any remain. */
  errors: string[];
}

type AxeResults = Awaited<ReturnType<AxeBuilder['analyze']>>;

/**
 * The violations without `scrollable-region-focusable` on a scrolling block inside a chat message.
 * The transcript is one Tab stop, so it takes every control inside a message out of the tab order
 * (`tabindex="-1"`) until the reader enters the message with Enter, and a scrolling code block or
 * table is reached there; a test of each such block checks that path.
 */
async function withoutRovingScrollers(
  page: Page,
  violations: AxeResults['violations'],
): Promise<AxeResults['violations']> {
  const kept = [];
  for (const violation of violations) {
    if (violation.id !== 'scrollable-region-focusable') {
      kept.push(violation);
      continue;
    }
    const targets = violation.nodes.map((node) => String(node.target[0]));
    const isRoving = await page.evaluate(
      (selectors) =>
        selectors.every((selector) => {
          const element = document.querySelector(selector);
          return (
            element?.getAttribute('tabindex') === '-1' &&
            element.closest('.ui-chat-transcript__feed article') !== null
          );
        }),
      targets,
    );
    if (!isRoving) kept.push(violation);
  }
  return kept;
}

/** The space the section outline takes beside a lab's content (`labs/src/chrome/page-style.ts`). */
const outlineColumn =
  '@media (min-width: 960px) { #lab-outline + #lab-root { padding-inline-start: 272px; } }';

/** The lab a page shows, from its file name. */
function labName(page: Page): string {
  return new URL(page.url()).pathname.replace(/^.*\//, '').replace(/\.html$/, '');
}

export const test = base.extend<{ lab: LabFixture }>({
  lab: async ({ page }, use) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await use({
      errors,
      async open(name, options) {
        await page.goto(formatLabUrl(name, options));
        // One section alone draws no outline; its column stays free, so the content keeps its width.
        if (sectionTitles(options).length === 1) await page.addStyleTag({ content: outlineColumn });
        await waitForLab(page);
        for (const title of sectionTitles(options)) {
          await expect(page.locator(`[data-lab-section="${title}"]`)).toBeAttached();
        }
      },
      async expectAccessible(selector = '#lab-root') {
        // Entrance fades temporarily lower contrast; inspect the settled drawing without waiting
        // for perpetual spinners or other infinite animations. A browser does not advance an
        // animation in content it skips drawing (a closed `hidden="until-found"` panel, a spinner
        // scrolled out of view), so one that starts there, as a color does after a theme change,
        // never ends and is not waited for either.
        await page.evaluate(async () => {
          const animations = document
            .getAnimations()
            .filter(
              ({ playState, effect }) =>
                playState === 'running' &&
                Number.isFinite(effect?.getComputedTiming().endTime) &&
                (!(effect instanceof KeyframeEffect) ||
                  effect.target?.checkVisibility({ contentVisibilityAuto: true }) === true),
            );
          await Promise.allSettled(animations.map((animation) => animation.finished));
        });
        // Keep every violation and incomplete result; trim the node details of passes. A page
        // without embedded frames runs axe in place, several times faster than the default, which
        // finishes each run in a second page; a page with frames keeps the default, which also
        // scans frames that cannot run scripts. Incomplete results fail unless e2e/axe-incomplete.ts
        // accepts their rule for the lab.
        // An iframe whose frame is not attached or loaded yet would pick the in-place run and be
        // left untested; wait until every iframe has its loaded frame.
        const iframes = await page.locator('iframe').count();
        await expect.poll(() => page.frames().length).toBe(iframes + 1);
        await Promise.all(page.frames().map((frame) => frame.waitForLoadState('load')));
        const results = await new AxeBuilder({ page })
          .include(selector)
          .options({ resultTypes: ['violations', 'incomplete'] })
          .setLegacyMode(page.frames().length === 1)
          .analyze();
        const violations = await withoutRovingScrollers(page, results.violations);
        expect(violations.map((violation) => `${violation.id}: ${violation.help}`)).toEqual([]);
        const accepted = acceptedIncomplete.get(labName(page)) ?? {};
        const undecided = results.incomplete
          .filter((result) => !ungatedIncompleteRules.has(result.id) && !(result.id in accepted))
          .flatMap((result) =>
            result.nodes.flatMap((node) => {
              const message = [...node.any, ...node.all, ...node.none]
                .map((check) => check.message)
                .join(' ');
              const isAccepted = acceptedEverywhere.some(
                (pattern) =>
                  pattern.rule === result.id &&
                  pattern.message.test(message) &&
                  (pattern.html?.test(node.html) ?? true),
              );
              return isAccepted ? [] : [`${result.id}: ${message} (${node.target.join(' ')})`];
            }),
          );
        expect(undecided, 'incomplete axe results not accepted in e2e/axe-incomplete.ts').toEqual(
          [],
        );
      },
    });
    expect(errors, 'page and console errors').toEqual([]);
  },
});

/**
 * A `test` whose every test starts on the open lab `name`, or on the named sections of it. A test
 * that prepares the page before it loads (a clock, a viewport) takes `test` and opens its own lab.
 */
export function labTest(name: string, options?: Pick<OpenLabOptions, 'section'>) {
  return test.extend<{ openedLab: undefined }>({
    openedLab: [
      async ({ lab }, use) => {
        await lab.open(name, options);
        await use(undefined);
      },
      { auto: true },
    ],
  });
}

function sectionTitles({ section = [] }: OpenLabOptions = {}): readonly string[] {
  return typeof section === 'string' ? [section] : section;
}

export function formatLabUrl(name: string, options: OpenLabOptions = {}): string {
  const query = new URLSearchParams();
  query.set('stylesheet', options.stylesheet ?? 'reference');
  if (options.theme) query.set('theme', options.theme);
  if (options.themeAttribute) query.set('themeAttribute', options.themeAttribute);
  if (options.pause !== undefined) query.set('pause', String(options.pause));
  for (const title of sectionTitles(options)) query.append('section', title);
  return `${name}.html?${query.toString()}`;
}

const themeNames = { system: 'System', light: 'Light', dark: 'Dark', custom: 'Custom' } as const;

/** A theme the lab chrome's switch offers. */
export type LabTheme = keyof typeof themeNames;

/** The lab chrome's theme switch segment for `theme`, to press or to check. */
export function themeSegment(page: Page, theme: LabTheme): Locator {
  return page
    .locator('#lab-chrome')
    .getByRole('radiogroup', { name: 'Theme', exact: true })
    .getByRole('radio', { name: themeNames[theme], exact: true });
}

export async function waitForLab(page: Page): Promise<void> {
  const root = page.locator('html');
  await expect(root).toHaveAttribute('data-lab-ready', 'true');
  await expect(root).toHaveAttribute('data-lab-stylesheet-state', /^(none|loaded)$/);
  await page.waitForFunction(() => {
    const fonts = document.getElementById('ui-lab-fonts');
    return fonts instanceof HTMLLinkElement && fonts.sheet !== null;
  });
  // The lab fonts load once a layout uses them and then move text; settle them before measuring.
  await page.evaluate(async () => {
    void document.body.offsetHeight;
    await document.fonts.ready;
  });
}

/** Waits two animation frames, for work the page does in the frame after a scroll or a layout. */
export async function twoFrames(page: Page): Promise<void> {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      }),
  );
}

/** Where a lab locator searches: the whole page or a part of it. */
export type LabScope = Page | Locator;

/** The lab's printed value marked `data-lab-output="<name>"`. */
export function labOutput(scope: LabScope, name: string): Locator {
  return scope.locator(`[data-lab-output="${name}"]`);
}

/** The lab's field marked `data-lab-field="<name>"`. */
export function labField(scope: LabScope, name: string): Locator {
  return scope.locator(`[data-lab-field="${name}"]`);
}

/** The lab's demo marked `data-lab-demo="<name>"`. */
export function labDemo(scope: LabScope, name: string): Locator {
  return scope.locator(`[data-lab-demo="${name}"]`);
}

/** The lab section titled `title`. */
export function labSection(scope: LabScope, title: string): Locator {
  return scope.locator(`[data-lab-section="${title}"]`);
}

/** A `StateMatrix` cell's address: its `axis=value` pairs in axis order, as text or as an object. */
export type CellAddress = string | Readonly<Record<string, string>>;

/** The selector of the lab section wrapped in `data-lab-family="<family>"`, for a string selector. */
export function familySelector(family: string): string {
  return `[data-lab-family="${family}"]`;
}

/** The selector of the `StateMatrix` cell at `address`, for a string selector. */
export function cellSelector(address: CellAddress): string {
  const text =
    typeof address === 'string'
      ? address
      : Object.entries(address)
          .map(([axis, value]) => `${axis}=${value}`)
          .join(' ');
  return `[data-lab-cell="${text}"]`;
}

/** The lab section wrapped in `data-lab-family="<family>"`, which holds one or more matrices. */
export function matrix(scope: LabScope, family: string): Locator {
  return scope.locator(familySelector(family));
}

/**
 * The `StateMatrix` cell at `address` (`variant=primary size=md`, or `{ variant: 'primary', size:
 * 'md' }`), within the `family` section when given.
 */
export function matrixCell(
  scope: LabScope,
  address: CellAddress,
  { family }: { family?: string } = {},
): Locator {
  const within = family === undefined ? scope : matrix(scope, family);
  return within.locator(cellSelector(address));
}

/**
 * The reference theme's control height for `size` in CSS pixels, read from
 * `--ref-control-height-<size>` (in rem) so a change to the scale fails only the scale's tests.
 */
export async function controlHeight(page: Page, size: 'xs' | 'sm' | 'md' | 'lg'): Promise<number> {
  return page.evaluate((name) => {
    const style = getComputedStyle(document.documentElement);
    return (
      Number.parseFloat(style.getPropertyValue(`--ref-control-height-${name}`)) *
      Number.parseFloat(style.fontSize)
    );
  }, size);
}

export { expect };

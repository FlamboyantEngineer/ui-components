import { readdirSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { expect, type LabFixture, test, themeSegment, waitForLab } from './fixtures.js';

const labNames = readdirSync('labs')
  .filter((file) => file.endsWith('.html') && file !== 'index.html')
  .map((file) => file.slice(0, -'.html'.length))
  .sort();

/** Hook elements (and their pseudo-elements) that would still animate or transition over time. */
function movingHooks(): string[] {
  // oxlint-disable-next-line unicorn/consistent-function-scoping -- Playwright serializes this callback into the page, so its helpers live inside it
  const moving = (durations: string) => durations.split(',').some((part) => part.trim() !== '0s');
  return [...document.body.querySelectorAll('[class^="ui-"], [class*=" ui-"]')].flatMap((element) =>
    [null, '::before', '::after'].flatMap((pseudo) => {
      const style = getComputedStyle(element, pseudo);
      const animates = style.animationName !== 'none' && moving(style.animationDuration);
      return animates || moving(style.transitionDuration)
        ? [`${element.className}${pseudo ?? ''}`]
        : [];
    }),
  );
}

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
  let focused = host;
  for (let inner: Element | null | undefined = host; inner;) {
    focused = inner;
    inner = (inner instanceof HTMLIFrameElement ? inner.contentDocument : inner.shadowRoot)
      ?.activeElement;
  }
  for (let element: Element | null = focused; element; element = element.parentElement) {
    const style = getComputedStyle(element);
    if (style.outlineStyle !== 'none' && Number.parseFloat(style.outlineWidth) > 0) return null;
    if (/(?:^|\s)ui-/.test(element.className)) break;
  }
  return `${focused.tagName.toLowerCase()}.${focused.className}`;
}

/** Chooses a stylesheet in the lab chrome and waits until it applies. */
async function chooseStylesheet(page: Page, stylesheet: 'reference' | 'shadcn') {
  await page
    .locator('#lab-chrome')
    .getByLabel('Stylesheet', { exact: true })
    .selectOption(stylesheet);
  await expect(page.locator('html')).toHaveAttribute('data-lab-stylesheet', stylesheet);
  await waitForLab(page);
  // Between the two stylesheets a table that loads more as it scrolls can show its end and ask for
  // its next rows, which the frame after the layout does; that load finishes before the lab counts
  // as settled.
  await page.evaluate(
    () =>
      new Promise((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(resolve));
      }),
  );
  await expect(page.locator('.ui-table__loader')).toHaveCount(0);
}

async function expectCompleteMatrices(page: Page) {
  const problems = await page.locator('table[data-lab-matrix]').evaluateAll((tables) =>
    tables.flatMap((table) => {
      const columns = table.querySelectorAll(':scope > thead > tr > th').length - 1;
      const rows = [...table.querySelectorAll(':scope > tbody > tr')];
      const cells = rows.flatMap((row) => [...row.querySelectorAll(':scope > td[data-lab-cell]')]);
      const ids = cells.map((cell) => cell.getAttribute('data-lab-cell'));
      return columns > 0 &&
        rows.length > 0 &&
        rows.every((row) => row.querySelectorAll(':scope > td').length === columns) &&
        cells.length === rows.length * columns &&
        new Set(ids).size === cells.length
        ? []
        : [table.getAttribute('data-lab-matrix')];
    }),
  );
  expect.soft(problems, 'complete matrices with unique cell addresses').toEqual([]);
}

/** Scans the lab under the chosen stylesheet; the chrome's theme picker flips the theme in place. */
async function expectAccessibleThemes(page: Page, lab: LabFixture) {
  for (const theme of ['light', 'dark'] as const) {
    await test.step(`axe, ${theme} theme`, async () => {
      await themeSegment(page, theme).click();
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      await lab.expectAccessible();
    });
  }
}

/** Tabs through the lab's first controls, each of which must show an outline in forced colors. */
async function expectFocusOutlines(page: Page) {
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
}

test('UIC-LABS-3.9 the reference stylesheet animates without the preference', async ({
  page,
  lab,
}) => {
  await lab.open('button');
  expect(await page.evaluate(movingHooks)).not.toEqual([]);
});

test.describe('every lab', () => {
  // Four axe scans of a whole large lab are slow on a loaded machine.
  test.describe.configure({ timeout: 180_000 });
  for (const name of labNames) {
    // The lab loads once unstyled and once under the reference stylesheet, since a component may
    // measure itself only as it mounts; the other parts switch the open page over. The styled lab
    // mounts under reduced motion, so a component that reads the preference only then is swept too,
    // and the walk through its controls comes last, since focus changes what the lab shows.
    test(`UIC-HOOKS-3.1 UIC-LABS-1.1 UIC-LABS-3.2 UIC-LABS-3.4 UIC-LABS-3.9 UIC-LABS-3.10 UIC-LABS-3.11 ${name} passes in every stylesheet, theme and preference`, async ({
      page,
      lab,
    }) => {
      await test.step('renders its matrices without a stylesheet', async () => {
        await lab.open(name, { stylesheet: 'none' });
        await expect(page.locator('#lab-root > h1')).toBeVisible();
        await expect(page.locator('#ui-lab-stylesheet')).toHaveCount(0);
        await expect(page.locator('link[rel="icon"]')).toHaveAttribute(
          'href',
          /^data:image\/svg\+xml,/,
        );
        await expectCompleteMatrices(page);
      });
      await test.step('settles at once under reduced motion', async () => {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await lab.open(name, { theme: 'light' });
        expect.soft(await page.evaluate(movingHooks)).toEqual([]);
        await page.emulateMedia({ reducedMotion: null });
      });
      await test.step('reference stylesheet', () => expectAccessibleThemes(page, lab));
      await test.step('shadcn/ui stylesheet', async () => {
        await chooseStylesheet(page, 'shadcn');
        await expectAccessibleThemes(page, lab);
      });
      await test.step('keeps a visible focus ring in forced colors', async () => {
        await chooseStylesheet(page, 'reference');
        await themeSegment(page, 'light').click();
        await page.emulateMedia({ forcedColors: 'active' });
        await expectFocusOutlines(page);
      });
    });
  }
});

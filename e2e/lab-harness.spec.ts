import type { Page } from '@playwright/test';
import { expect, formatLabUrl, matrixCell, test, themeSegment, waitForLab } from './fixtures.js';

const customSheet = 'data:text/css,html%7Bbackground-color%3Argb(1%2C%202%2C%203)%7D';

/** A small lab of one section, for what the lab page itself does whatever it shows. */
const plainLab = 'marker';

async function background(page: Page) {
  return page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
}

test.describe('lab harness', () => {
  test('UIC-LABS-2.1 UIC-LABS-3.1 renders a lab unstyled, with the reference sheet and with a custom URL', async ({
    page,
    lab,
  }) => {
    await lab.open('provider', { section: 'Glyphs', stylesheet: 'none' });
    await expect(page.locator('#ui-lab-stylesheet')).toHaveCount(0);
    await expect(matrixCell(page, 'glyph=close source=default').locator('svg')).toBeVisible();
    const unstyled = await background(page);

    await lab.open('provider', { section: 'Glyphs', stylesheet: 'reference' });
    await expect(page.locator('#ui-lab-stylesheet')).toHaveAttribute('href', 'build/reference.css');
    expect(await background(page)).toBe('rgb(255, 255, 255)');
    const glyph = matrixCell(page, 'glyph=close source=default').locator('.ui-glyph');
    expect((await glyph.boundingBox())?.width).toBeLessThan(40);

    await lab.open('provider', { section: 'Glyphs', stylesheet: customSheet });
    expect(await background(page)).toBe('rgb(1, 2, 3)');
    expect(unstyled).not.toBe('rgb(1, 2, 3)');
  });

  test('UIC-LABS-2.2 UIC-LABS-2.3 preselects the stylesheet and theme from the query string', async ({
    page,
    lab,
  }) => {
    await lab.open(plainLab, { stylesheet: 'reference', theme: 'dark' });
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    expect(await background(page)).toBe('rgb(13, 17, 23)');
    const chrome = page.locator('#lab-chrome');
    await expect(chrome.getByLabel('Stylesheet', { exact: true })).toHaveValue('reference');
    await expect(themeSegment(page, 'dark')).toBeChecked();

    await lab.open(plainLab, { stylesheet: 'none', theme: 'night', themeAttribute: 'data-mode' });
    await expect(page.locator('html')).toHaveAttribute('data-mode', 'night');
    await expect(page.locator('html')).not.toHaveAttribute('data-theme', /.*/);
    await expect(chrome.getByLabel('Stylesheet', { exact: true })).toHaveValue('none');
    await expect(themeSegment(page, 'custom')).toBeChecked();
    await expect(chrome.getByLabel('Theme value')).toHaveValue('night');
  });

  test('UIC-LABS-2.2 keeps query theme text out of event-handler attributes', async ({
    page,
    lab,
  }) => {
    const theme = 'document.documentElement.dataset.executed="yes"';
    await lab.open(plainLab, { stylesheet: 'none', theme, themeAttribute: 'onpointerover' });
    await expect(page.locator('html')).not.toHaveAttribute('onpointerover');
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    await page.locator('html').dispatchEvent('pointerover');
    await expect(page.locator('html')).not.toHaveAttribute('data-executed');
    await expect(
      page.locator('#lab-chrome').getByRole('textbox', { name: 'on', exact: true }),
    ).toHaveValue('data-theme');
  });

  test("UIC-LABS-2.2 follows the reader's color scheme until a light or dark theme is chosen", async ({
    page,
    lab,
  }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await lab.open(plainLab);
    const chrome = page.locator('#lab-chrome');
    await expect(themeSegment(page, 'system')).toBeChecked();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    expect(await background(page)).toBe('rgb(13, 17, 23)');
    await page.emulateMedia({ colorScheme: 'light' });
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    expect(await background(page)).toBe('rgb(255, 255, 255)');

    await themeSegment(page, 'dark').click();
    await page.emulateMedia({ colorScheme: 'light' });
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page).toHaveURL((url) => url.searchParams.get('theme') === 'dark');
    await expect(chrome).toHaveCSS('color-scheme', 'dark');
  });

  test('UIC-LABS-2.2 gives the page the theme color scheme over one an embedding page wrote', async ({
    page,
    lab,
  }) => {
    await lab.open(plainLab, { theme: 'light' });
    await page.evaluate(() => {
      document.documentElement.style.colorScheme = 'dark';
    });
    await expect(page.locator('html')).toHaveCSS('color-scheme', 'light');
    await themeSegment(page, 'dark').click();
    await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark');
  });

  test('UIC-LABS-2.5 applies the stylesheet and theme from the head, before the lab script runs', async ({
    page,
  }) => {
    // Without the lab's own script, only the head can have applied the settings.
    await page.route(`**/build/${plainLab}.js`, (route) => route.abort());
    await page.goto(formatLabUrl(plainLab, { stylesheet: 'reference', theme: 'dark' }));
    const link = page.locator('head > link#ui-lab-stylesheet');
    await expect(link).toHaveAttribute('href', 'build/reference.css');
    await expect(link).toHaveAttribute('blocking', 'render');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.locator('html')).toHaveAttribute('data-lab-stylesheet-state', 'loaded');
    expect(await background(page)).toBe('rgb(13, 17, 23)');
  });

  test('UIC-LABS-2.1 UIC-LABS-3.11 draws the shadcn/ui sheet on its own tokens, a host theme and .dark', async ({
    page,
    lab,
  }) => {
    await lab.open('button', { stylesheet: 'reference', theme: 'light' });
    const chrome = page.locator('#lab-chrome');
    await chrome.getByLabel('Stylesheet', { exact: true }).selectOption('shadcn');
    await expect(page.locator('#ui-lab-stylesheet')).toHaveAttribute('href', 'build/shadcn.css');
    await expect(page.locator('html')).toHaveAttribute('data-lab-stylesheet-state', 'loaded');
    await expect(page).toHaveURL((url) => url.searchParams.get('stylesheet') === 'shadcn');
    const token = (selector: string, name: string) =>
      page
        .locator(selector)
        .evaluate(
          (element, property) => getComputedStyle(element).getPropertyValue(property),
          name,
        );
    // Its own neutral theme, light, then dark under shadcn/ui's class as under the theme attribute.
    const light = await token('html', '--background');
    expect(await token('html', '--ref-accent')).toBe(await token('html', '--primary'));
    expect(await token('html', '--ref-canvas')).toBe(light);
    await page.locator('#lab-root').evaluate((root) => root.classList.add('dark'));
    const dark = await token('#lab-root', '--background');
    expect(dark).not.toBe(light);
    expect(await token('#lab-root', '--ref-canvas')).toBe(dark);
    await themeSegment(page, 'dark').click();
    expect(await token('html', '--ref-canvas')).toBe(dark);
    // A host's own unlayered token block wins over the defaults, whatever its specificity.
    await page.addStyleTag({ content: ':root { --primary: rgb(1, 2, 3); }' });
    expect(await token('html', '--ref-accent')).toBe('rgb(1, 2, 3)');
  });

  test('UIC-LABS-2.3 UIC-LABS-2.4 remembers a choice made in the chrome and writes it to the query string', async ({
    page,
    lab,
  }) => {
    await lab.open(plainLab, { stylesheet: 'reference' });
    const chrome = page.locator('#lab-chrome');
    await chrome.getByLabel('Stylesheet', { exact: true }).selectOption('custom');
    await chrome.getByLabel('Stylesheet URL').fill(customSheet);
    await chrome.getByRole('button', { name: 'Apply' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-lab-stylesheet-state', 'loaded');
    expect(await background(page)).toBe('rgb(1, 2, 3)');
    await expect(page).toHaveURL((url) => url.searchParams.get('stylesheet') === customSheet);

    await themeSegment(page, 'dark').click();
    await expect(page).toHaveURL((url) => url.searchParams.get('theme') === 'dark');

    await page.goto(`${plainLab}.html`);
    await waitForLab(page);
    expect(await background(page)).toBe('rgb(1, 2, 3)');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  });

  test('UIC-LABS-4.1 shows the label of the chosen theme in forced colors', async ({
    page,
    lab,
  }) => {
    await page.emulateMedia({ forcedColors: 'active' });
    await lab.open(plainLab, { stylesheet: 'reference', theme: 'light' });
    const label = themeSegment(page, 'light').getByText('Light', { exact: true });
    // Chromium paints a plate of the page's color behind forced text, which no computed style tells.
    const png = (await label.screenshot()).toString('base64');
    const colors = await page.evaluate(async (data) => {
      const image = new Image();
      image.src = `data:image/png;base64,${data}`;
      await image.decode();
      const context = new OffscreenCanvas(image.width, image.height).getContext('2d');
      if (!context) throw new Error('No canvas to read the picture with');
      context.drawImage(image, 0, 0);
      const { data: pixels } = context.getImageData(0, 0, image.width, image.height);
      return new Set(new Uint32Array(pixels.buffer)).size;
    }, png);
    // Text the color of what is behind it leaves the picture in one color.
    expect(colors).toBeGreaterThan(1);
  });

  test('UIC-LABS-2.3 leaves a setting at its default out of the query string', async ({ page }) => {
    await page.goto(formatLabUrl('index', { stylesheet: 'reference', theme: 'dark' }));
    await waitForLab(page);
    await expect(page.getByRole('link', { name: 'Provider' })).toHaveAttribute(
      'href',
      'provider.html?theme=dark',
    );
  });

  test('UIC-LABS-1.1 the index lists every lab and carries the settings into it', async ({
    page,
  }) => {
    await page.goto(formatLabUrl('index', { stylesheet: 'none', theme: 'dark' }));
    await waitForLab(page);
    await expect(page.getByRole('heading', { level: 2 })).toHaveText([
      'Foundations',
      'Primitives',
      'Fields',
      'Assemblies',
      'Widgets',
    ]);
    const primitives = page.locator('#lab-index > section').filter({
      has: page.getByRole('heading', { level: 2, name: 'Primitives' }),
    });
    await expect(primitives.getByRole('heading', { level: 3 }).first()).toHaveText('Display');
    const link = page.getByRole('link', { name: 'Marker', exact: true });
    await expect(link).toHaveAttribute('href', 'marker.html?stylesheet=none&theme=dark');
    await link.click();
    await waitForLab(page);
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(
      page.locator('#lab-chrome').getByRole('link', { name: 'All labs' }),
    ).toHaveAttribute('href', 'index.html?stylesheet=none&theme=dark');
  });

  test('UIC-LABS-3.1 UIC-LABS-1.9 loads the reference theme and optional font stylesheet separately', async ({
    page,
    lab,
  }) => {
    const stylesheets: string[] = [];
    page.on('request', (request) => {
      if (request.resourceType() === 'stylesheet')
        stylesheets.push(new URL(request.url()).pathname);
    });
    await lab.open(plainLab);
    expect(stylesheets.sort()).toEqual(['/build/fonts.css', '/build/reference.css']);
  });

  test('UIC-LABS-3.1 keeps the lab page layout out of the reference sheet, and its document base opt-in', async ({
    page,
    lab,
  }) => {
    const rootStyle = () =>
      page.evaluate(() => {
        const style = getComputedStyle(document.documentElement);
        const root = document.getElementById('lab-root') ?? document.body;
        const padding = getComputedStyle(root).paddingTop;
        return { background: style.backgroundColor, scheme: style.colorScheme, padding };
      });
    await lab.open(plainLab, { stylesheet: 'none' });
    expect(await rootStyle()).toMatchObject({ background: 'rgba(0, 0, 0, 0)', padding: '16px' });
    await lab.open(plainLab);
    expect(await rootStyle()).toEqual({
      background: 'rgb(255, 255, 255)',
      scheme: 'light',
      padding: '16px',
    });
    // The lab's own scheme rule follows data-lab-scheme (UIC-LABS-2.2); clear it to see the sheet's.
    await page.evaluate(() => {
      document.documentElement.removeAttribute('data-lab-scheme');
      document.documentElement.removeAttribute('data-reference-document');
    });
    expect(await rootStyle()).toEqual({
      background: 'rgba(0, 0, 0, 0)',
      scheme: 'normal',
      padding: '16px',
    });
    // The dark theme's color scheme belongs to the document base too: a host's dark page keeps its own.
    await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
    expect(await rootStyle()).toEqual({
      background: 'rgba(0, 0, 0, 0)',
      scheme: 'normal',
      padding: '16px',
    });
    await page.evaluate(() =>
      document.documentElement.toggleAttribute('data-reference-document', true),
    );
    expect(await rootStyle()).toEqual({
      background: 'rgb(13, 17, 23)',
      scheme: 'dark',
      padding: '16px',
    });
  });

  test('UIC-LABS-2.1 recovers from an invalid stylesheet URL', async ({ page, lab }) => {
    await page.goto(formatLabUrl(plainLab, { stylesheet: 'http://[' }));
    await expect(page.locator('html')).toHaveAttribute('data-lab-ready', 'true');
    await expect(page.locator('html')).toHaveAttribute('data-lab-stylesheet-state', 'error');
    await page
      .locator('#lab-chrome')
      .getByLabel('Stylesheet', { exact: true })
      .selectOption('reference');
    await waitForLab(page);
    expect(lab.errors).toEqual([]);
  });

  test('UIC-LABS-2.3 keeps every index link current after repeated toolbar changes', async ({
    page,
  }) => {
    await page.goto(formatLabUrl('index'));
    await waitForLab(page);
    const chrome = page.locator('#lab-chrome');
    await chrome.getByLabel('Stylesheet', { exact: true }).selectOption('none');
    await themeSegment(page, 'dark').click();
    const links = page.locator('#lab-index a');
    const hrefs = await links.evaluateAll((elements) =>
      elements.map((element) => element.getAttribute('href')),
    );
    expect(hrefs.length).toBeGreaterThan(0);
    for (const href of hrefs) {
      const query = new URL(href ?? '', page.url()).searchParams;
      expect(query.get('stylesheet')).toBe('none');
      expect(query.get('theme')).toBe('dark');
    }
    await page.getByRole('link', { name: 'Marker', exact: true }).click();
    await waitForLab(page);
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.locator('html')).toHaveAttribute('data-lab-stylesheet-state', 'none');
  });

  test('UIC-LABS-2.6 outlines the sections beside the content and jumps to the one followed', async ({
    page,
    lab,
  }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await lab.open('button', { stylesheet: 'reference' });
    const outline = page.getByRole('navigation', { name: 'Lab sections' });
    const titles = await page.locator('[data-lab-section] > h2').allTextContents();
    expect(titles.length).toBeGreaterThan(2);
    await expect(outline.getByRole('link')).toHaveText(titles);
    await expect(outline.getByRole('link', { name: titles[0], exact: true })).toHaveAttribute(
      'aria-current',
      'location',
    );
    const content = page.locator('#lab-root > h1');
    const outlineBox = await outline.boundingBox();
    const contentBox = await content.boundingBox();
    expect(outlineBox && contentBox && outlineBox.x + outlineBox.width).toBeLessThanOrEqual(
      contentBox?.x ?? 0,
    );

    const target = titles[2] ?? '';
    await outline.getByRole('link', { name: target, exact: true }).click();
    const title = page.getByRole('heading', { level: 2, name: target, exact: true });
    const barBottom = async () =>
      (await page.locator('#lab-chrome').boundingBox())?.height ?? Number.NaN;
    await expect
      .poll(async () => (await title.boundingBox())?.y ?? Number.NaN)
      .toBeCloseTo((await barBottom()) + 8, 0);
    await expect(outline.getByRole('link', { name: target, exact: true })).toHaveAttribute(
      'aria-current',
      'location',
    );
    await expect(outline).toBeInViewport();

    await page.mouse.move(contentBox?.x ?? 0, 400);
    await page.mouse.wheel(0, -100_000);
    await expect(outline.getByRole('link', { name: titles[0], exact: true })).toHaveAttribute(
      'aria-current',
      'location',
    );

    await page.setViewportSize({ width: 800, height: 720 });
    await expect(outline).toBeHidden();
  });

  test('UIC-LABS-2.6 shows no outline for a lab with one section', async ({ page, lab }) => {
    await lab.open(plainLab, { stylesheet: 'reference' });
    await expect(page.locator('[data-lab-section]')).toHaveCount(1);
    await expect(page.getByRole('navigation', { name: 'Lab sections' })).toHaveCount(0);
  });

  test('UIC-LABS-3.2 the state matrix addresses every cell', async ({ page, lab }) => {
    await lab.open('provider', { section: 'Glyphs' });
    const cells = page.locator('table[data-lab-matrix="glyph source"] td[data-lab-cell]');
    const rows = await page.locator('table[data-lab-matrix="glyph source"] tbody tr').count();
    expect(rows).toBeGreaterThanOrEqual(26);
    expect(await cells.count()).toBe(rows * 2);
    await expect(
      matrixCell(page, 'glyph=check source=replaced').locator('svg[data-glyph="check"] rect'),
    ).toHaveCount(1);
  });

  test('UIC-LABS-3.3 the provider lab is accessible', async ({ lab }) => {
    await lab.open('provider');
    await lab.expectAccessible();
  });

  test('UIC-LABS-3.3 reports a deliberate accessibility violation', async ({ page, lab }) => {
    await lab.open(plainLab);
    await page.locator('#lab-root').evaluate((root) => {
      const image = document.createElement('img');
      image.width = 24;
      image.height = 24;
      image.src =
        'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%2224%22 height=%2224%22%3E%3Crect width=%2224%22 height=%2224%22 fill=%22red%22/%3E%3C/svg%3E';
      root.append(image);
    });
    await expect(lab.expectAccessible()).rejects.toThrow('image-alt');
  });

  test('UIC-LABS-3.3 reports an incomplete result no entry accepts', async ({ page, lab }) => {
    await lab.open(plainLab);
    await page.locator('#lab-root').evaluate((root) => {
      const span = document.createElement('span');
      span.setAttribute('aria-label', 'Unexplained');
      span.textContent = 'Text';
      root.append(span);
    });
    await expect(lab.expectAccessible()).rejects.toThrow('aria-prohibited-attr');
  });
});

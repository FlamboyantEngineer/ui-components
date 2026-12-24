import { expect, test } from './fixtures.js';

test.use({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] } });

for (const stylesheet of ['reference', 'shadcn']) {
  test(`UIC-CHAT-1.10 fits the chat to the docked pane in ${stylesheet}`, async ({
    browserName,
    page,
    lab,
  }) => {
    await lab.open('chat', { stylesheet, section: 'Surfaces' });
    const pane = page
      .getByRole('region', { name: 'Trip tools' })
      .getByRole('tabpanel', { name: 'Trip planner' });
    const viewport = pane.locator('.ui-chat-transcript__log > .ui-scroll-region__viewport');
    const composer = pane.locator('.ui-chat__composer');
    await expect(viewport).toHaveCSS('padding-left', '10px');
    await expect(viewport).toHaveCSS('padding-right', '10px');
    await expect(viewport).toHaveCSS('padding-top', '0px');
    await expect
      .poll(() => viewport.evaluate((node) => node.scrollHeight - node.clientHeight))
      .toBeGreaterThan(0);
    const paneRect = await pane.boundingBox();
    const viewportRect = await viewport.boundingBox();
    const composerRect = await composer.boundingBox();
    if (!paneRect || !viewportRect || !composerRect) throw new Error('The docked chat is hidden');
    expect(paneRect.x + paneRect.width - viewportRect.x - viewportRect.width).toBeCloseTo(2);
    expect(viewportRect.y).toBeCloseTo(paneRect.y);
    expect(composerRect.x - paneRect.x).toBeCloseTo(5);
    expect(paneRect.x + paneRect.width - composerRect.x - composerRect.width).toBeCloseTo(5);
    expect(paneRect.y + paneRect.height - composerRect.y - composerRect.height).toBeCloseTo(10);

    if (browserName === 'firefox') {
      // Headless Firefox can suppress all native scrollbars regardless of the authored width.
      const rootWidth = await page
        .locator('html')
        .evaluate((node) => getComputedStyle(node).scrollbarWidth);
      await expect(viewport).toHaveCSS('scrollbar-width', rootWidth === 'none' ? 'none' : 'thin');
      await expect(viewport).toHaveCSS('scrollbar-color', /rgba\(0, 0, 0, 0\)$/);
    } else {
      const scrollbar = await viewport.evaluate((node) => {
        const style = getComputedStyle(node, '::-webkit-scrollbar');
        return {
          width: style.width,
          gutter: Math.round(node.getBoundingClientRect().width) - node.clientWidth,
          background: style.backgroundColor,
        };
      });
      expect(scrollbar).toEqual({ width: '5px', gutter: 5, background: 'rgba(0, 0, 0, 0)' });
    }
  });

  test(`UIC-CHAT-1.10 draws the thin scrollbar on an undocked chat and its code blocks in ${stylesheet}`, async ({
    page,
    lab,
    browserName,
  }) => {
    test.skip(browserName === 'firefox', 'Headless Firefox can suppress all native scrollbars.');
    await lab.open('chat', { stylesheet, section: 'Presets' });
    const viewport = page
      .locator('[data-lab-demo="preset-standard"]')
      .locator('.ui-chat-transcript__log > .ui-scroll-region__viewport');
    await expect
      .poll(() => viewport.evaluate((node) => node.scrollHeight - node.clientHeight))
      .toBeGreaterThan(0);
    const scrollbar = await viewport.evaluate((node) => {
      const style = getComputedStyle(node, '::-webkit-scrollbar');
      return { width: style.width, background: style.backgroundColor };
    });
    expect(scrollbar).toEqual({ width: '5px', background: 'rgba(0, 0, 0, 0)' });
    const log = page.locator('[data-lab-demo="preset-standard"] .ui-chat-transcript__log');
    const [logBox, viewportBox, border] = await Promise.all([
      log.boundingBox(),
      viewport.boundingBox(),
      log.evaluate((node) => Number.parseFloat(getComputedStyle(node).borderInlineEndWidth)),
    ]);
    if (!logBox || !viewportBox) throw new Error('The chat is hidden');
    expect(logBox.x + logBox.width - border - viewportBox.x - viewportBox.width).toBeCloseTo(2);
    // A code block that scrolls inside the chat draws the same thin scrollbar.
    const code = page
      .locator('[data-lab-demo="preset-assistant-docked"] .ui-code-block__code')
      .first();
    await expect
      .poll(() => code.evaluate((node) => node.scrollWidth - node.clientWidth))
      .toBeGreaterThan(0);
    const codeScrollbar = await code.evaluate((node) => {
      const style = getComputedStyle(node, '::-webkit-scrollbar');
      return {
        height: style.height,
        gutter: Math.round(node.getBoundingClientRect().height) - node.clientHeight,
      };
    });
    expect(codeScrollbar.height).toBe('5px');
    expect(codeScrollbar.gutter).toBeLessThanOrEqual(7);
  });

  test(`UIC-CHAT-TRANSCRIPT-1.3 keeps Jump to latest opaque over the docked messages in ${stylesheet}`, async ({
    page,
    lab,
  }) => {
    await lab.open('chat', { stylesheet, section: 'Surfaces' });
    const panel = page.getByRole('region', { name: 'Trip tools' });
    const viewport = panel.locator('.ui-chat-transcript__log > .ui-scroll-region__viewport');
    await viewport.evaluate((node) => node.scrollTo({ top: node.scrollHeight }));
    await expect
      .poll(() =>
        viewport.evaluate((node) => node.scrollHeight - node.clientHeight - node.scrollTop),
      )
      .toBeLessThanOrEqual(1);
    await viewport.evaluate((node) => node.scrollTo({ top: 0 }));
    const jump = panel.getByRole('button', { name: 'Jump to latest' });
    await expect(jump).toBeVisible();
    await expect(jump).toHaveCSS('z-index', '1');
    await expect(jump).toHaveCSS('opacity', '1');

    const fillAlpha = () =>
      jump.evaluate((node) => {
        const context = new OffscreenCanvas(1, 1).getContext('2d');
        if (!context) throw new Error('Cannot sample the button fill');
        context.fillStyle = getComputedStyle(node).backgroundColor;
        context.fillRect(0, 0, 1, 1);
        return context.getImageData(0, 0, 1, 1).data[3];
      });
    await expect.poll(fillAlpha).toBe(255);
    await jump.hover();
    await expect(jump).toHaveAttribute('data-hovered', 'true');
    await expect.poll(fillAlpha).toBe(255);
  });
}

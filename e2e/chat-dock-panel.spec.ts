import { expect, test } from './fixtures.js';

for (const stylesheet of ['reference', 'shadcn']) {
  test(`UIC-CHAT-1.10 fits the chat to the docked pane in ${stylesheet}`, async ({
    browserName,
    page,
    lab,
  }) => {
    await lab.open('chat', { stylesheet });
    const pane = page
      .getByRole('region', { name: 'Trip tools' })
      .getByRole('tabpanel', { name: 'Trip planner' });
    const viewport = pane.locator('.ui-chat-transcript__log > .ui-scroll-region__viewport');
    const composer = pane.locator('.ui-chat__composer');
    await expect(viewport).toHaveCSS('padding-left', '10px');
    await expect(viewport).toHaveCSS('padding-right', '0px');
    await expect(viewport).toHaveCSS('padding-top', '0px');
    await expect
      .poll(() => viewport.evaluate((node) => node.scrollHeight - node.clientHeight))
      .toBeGreaterThan(0);
    const paneRect = await pane.boundingBox();
    const viewportRect = await viewport.boundingBox();
    const composerRect = await composer.boundingBox();
    if (!paneRect || !viewportRect || !composerRect) throw new Error('The docked chat is hidden');
    expect(viewportRect.x + viewportRect.width).toBeCloseTo(paneRect.x + paneRect.width);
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
        return { width: style.width, background: style.backgroundColor };
      });
      expect(scrollbar).toEqual({
        width: stylesheet === 'reference' ? '8px' : '5px',
        background: 'rgba(0, 0, 0, 0)',
      });
    }
  });
}

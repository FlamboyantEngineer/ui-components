import type { Locator } from '@playwright/test';

interface AxName {
  name?: { value?: unknown } | undefined;
}

/**
 * The name Chromium's own accessibility tree gives the element, which assistive technology reads.
 * Playwright's role queries compute names themselves and, unlike Chromium, follow
 * `aria-labelledby` into an `inert` part of the page, so they cannot show a name Chromium drops.
 */
export async function chromiumName(locator: Locator): Promise<string> {
  const page = locator.page();
  const probe = `ax-probe-${Date.now()}`;
  await locator.evaluate((element, value) => element.setAttribute('data-ax-probe', value), probe);
  const cdp = await page.context().newCDPSession(page);
  try {
    const { root } = await cdp.send('DOM.getDocument', { depth: 0 });
    const { nodeId } = await cdp.send('DOM.querySelector', {
      nodeId: root.nodeId,
      selector: `[data-ax-probe="${probe}"]`,
    });
    const { nodes } = await cdp.send('Accessibility.getPartialAXTree', {
      nodeId,
      fetchRelatives: false,
    });
    const [node]: AxName[] = nodes;
    const value = node?.name?.value;
    return typeof value === 'string' ? value : '';
  } finally {
    await cdp.detach();
    await locator.evaluate((element) => element.removeAttribute('data-ax-probe'));
  }
}

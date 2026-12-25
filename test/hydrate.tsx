// Hydration as a page does it: server HTML in the document first, then React takes it over.

import { act, render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { expect, vi } from 'vitest';

interface HydrateOptions {
  /** What the browser renders, when it differs from what the server rendered. */
  client?: ReactNode;
  /** Runs with the server HTML in the document, before React hydrates it. */
  onServer?: (host: HTMLElement) => void;
}

/**
 * Renders `element` to HTML, puts it in the document and hydrates it there. `serverHtml` is that
 * HTML as the browser parsed it. A hydration mismatch, which React recovers from and reports, fails
 * the test. The host element is removed after the test, or by `unmount` and `host.remove()`.
 */
export async function hydrateServerHtml(
  element: ReactNode,
  { client = element, onServer }: HydrateOptions = {},
) {
  const host = document.createElement('div');
  host.innerHTML = renderToString(element);
  document.body.append(host);
  const serverHtml = host.innerHTML;
  onServer?.(host);
  const onRecoverableError = vi.fn();
  const view = render(client, { container: host, hydrate: true, onRecoverableError });
  // What the first effects started settles too.
  await act(async () => {
    await Promise.resolve();
  });
  expect(onRecoverableError).not.toHaveBeenCalled();
  return { ...view, host, serverHtml };
}

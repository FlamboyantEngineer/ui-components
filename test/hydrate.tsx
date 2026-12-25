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
 * Records what React logs about hydration until `end` returns it: a different attribute is only
 * logged, never recovered from.
 */
function watchHydrationLog() {
  const { error } = console;
  const logged: string[] = [];
  // oxlint-disable-next-line eslint/no-console -- reads what React logs, the only sign of such a mismatch, and passes it on
  console.error = (...values: unknown[]) => {
    const text = values.map(String).join(' ');
    if (/hydrat/i.test(text)) logged.push(text);
    error(...values);
  };
  return () => {
    // oxlint-disable-next-line eslint/no-console -- puts the page's own back
    console.error = error;
    return logged;
  };
}

/**
 * Renders `element` to HTML, puts it in the document and hydrates it there. `serverHtml` is that
 * HTML as the browser parsed it. A hydration mismatch fails the test, whether React recovers from it
 * and reports it or only logs it, in an attribute. The host element is removed after the test, or by
 * `unmount` and `host.remove()`.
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
  const endHydrationLog = watchHydrationLog();
  const view = render(client, { container: host, hydrate: true, onRecoverableError });
  // What the first effects started settles too.
  await act(async () => {
    await Promise.resolve();
  });
  expect(endHydrationLog()).toEqual([]);
  expect(onRecoverableError).not.toHaveBeenCalled();
  return { ...view, host, serverHtml };
}

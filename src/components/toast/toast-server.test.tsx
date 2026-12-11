// @vitest-environment node
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PortalContainerProvider, PortalHost } from '../portal/portal.js';
import { createToastQueue, ToastRegion } from './toast.js';

// In place, only the announcer's two empty live regions: the toasts portal in once hydrated.
function expectAnnouncerOnly(html: string) {
  expect(html).toContain('class="ui-visually-hidden ui-announcer"');
  expect(html).not.toContain('ui-toast');
  expect(html).not.toMatch(/Saved|Synced/);
}

describe('ToastRegion on the server', () => {
  it.each([
    { name: 'an empty queue', titles: [] },
    { name: 'a populated queue', titles: ['Saved', 'Synced'] },
  ])('UIC-TOAST-2.4 renders $name under a portal host or a pending container', ({ titles }) => {
    expect(typeof globalThis.HTMLElement).toBe('undefined');
    const queue = createToastQueue({ defaultTimeout: 0 });
    for (const title of titles) queue.add({ title });
    const view = renderToString(
      <PortalHost>
        <ToastRegion queue={queue} />
      </PortalHost>,
    );
    expectAnnouncerOnly(view);
    expect(view).toContain('<div class="ui-portal-host"></div>');
    expectAnnouncerOnly(
      renderToString(
        <PortalContainerProvider container={null}>
          <ToastRegion queue={queue} />
        </PortalContainerProvider>,
      ),
    );
    expectAnnouncerOnly(renderToString(<ToastRegion queue={queue} />));
  });
});

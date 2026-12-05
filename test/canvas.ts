import { vi } from 'vitest';

/**
 * Replaces `OffscreenCanvas` with a canvas whose 2D context is `context`, so a test decides what
 * text measures. Returns the stub, whose calls record each canvas made.
 */
export function stubOffscreenCanvas(context: object) {
  const made = vi.fn(
    class {
      getContext = () => context;
    },
  );
  vi.stubGlobal('OffscreenCanvas', made);
  return made;
}

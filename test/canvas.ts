import { vi } from 'vitest';

/** The part of a 2D context that text measuring reads. */
export interface MeasuringContext {
  font: string;
  measureText(text: string): { width: number };
}

/**
 * Replaces `OffscreenCanvas` with a canvas whose 2D context is `context`, so a test decides what
 * text measures. Returns the stub, whose calls record each canvas made.
 */
export function stubOffscreenCanvas(context: MeasuringContext) {
  const made = vi.fn(
    class {
      getContext = () => context;
    },
  );
  vi.stubGlobal('OffscreenCanvas', made);
  return made;
}

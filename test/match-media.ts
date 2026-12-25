import { vi } from 'vitest';

/** Answers media queries: `matching` matches, every other query does not, and none ever changes. */
export function stubMedia(matching?: string) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query === matching,
    addEventListener() {},
    removeEventListener() {},
  }));
}

/** Says the reader asks for reduced motion. */
export const stubReducedMotion = () => stubMedia('(prefers-reduced-motion: reduce)');

/** Makes the primary pointer coarse, as on a touch screen. */
export const stubCoarsePointer = () => stubMedia('(pointer: coarse)');

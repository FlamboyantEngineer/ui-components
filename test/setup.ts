import '@testing-library/jest-dom/vitest';
// Before React loads, so the render counter sees every commit.
import './render-counts.js';
// eslint-disable-next-line testing-library/no-manual-cleanup -- Vitest runs without globals
import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

/** What jsdom lacks: Web Animations, which React Aria's selection indicators read, and scrolling. */
const missingElementMethods = {
  getAnimations: () => [],
  scrollIntoView: () => {},
  scrollTo(this: Element, x?: ScrollToOptions | number, y?: number) {
    const { left, top } = typeof x === 'object' ? x : { left: x, top: y };
    if (left !== undefined) this.scrollLeft = left;
    if (top !== undefined) this.scrollTop = top;
  },
};
// Test files that run in Node have no `Element` at all.
if (typeof Element !== 'undefined') {
  for (const [name, value] of Object.entries(missingElementMethods)) {
    if (name in Element.prototype) continue;
    Object.defineProperty(Element.prototype, name, { configurable: true, writable: true, value });
  }
}

// Vitest runs without globals, so Testing Library cannot register its own cleanup. Real timers come
// back first, so nothing unmounts on a frozen clock. vitest.config.ts restores mocks and stubs, but
// only before the next test of a file: the environment, which every file of a worker shares, comes
// back here, or the last test's stub would reach the files after it.
afterEach(() => {
  vi.useRealTimers();
  cleanup();
  vi.unstubAllEnvs();
});

// Testing Library settles each call on a zero timeout and, when it finds fake timers, advances that
// timeout through a global `jest`. Vitest's clock stands in for it so user-event runs on a fake
// clock (docs/TESTING-GUIDELINES.md). With real timers Testing Library never calls it.
Object.defineProperty(globalThis, 'jest', {
  configurable: true,
  value: { advanceTimersByTime: (ms: number) => vi.advanceTimersByTime(ms) },
});

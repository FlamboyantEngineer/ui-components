// Browser parts jsdom lacks, given to one test and taken away when it ends.
import { act } from '@testing-library/react';
import { onTestFinished } from 'vitest';

/** Gives `target` a property it does not own until the test ends; also works in a `beforeEach`. */
export function provide<T>(target: Document | typeof URL, name: string, value: T) {
  Object.defineProperty(target, name, { configurable: true, writable: true, value });
  onTestFinished(() => {
    Reflect.deleteProperty(target, name);
  });
}

/** Gives the document a font set, ready once `ready` settles; returns what reports a loaded font. */
export function provideFonts(ready?: Promise<void>) {
  const fonts = Object.assign(new EventTarget(), ready && { ready });
  provide(document, 'fonts', fonts);
  return () =>
    act(() => {
      fonts.dispatchEvent(new Event('loadingdone'));
    });
}

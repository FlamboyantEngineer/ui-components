/**
 * Gives `element` the pointer capture jsdom lacks. Returns the ids of the pointers it holds, which
 * the page adds and releases as in a browser.
 */
export function capturePointer(element: Element): ReadonlySet<number> {
  const held = new Set<number>();
  Object.assign(element, {
    setPointerCapture: (id: number) => {
      held.add(id);
    },
    hasPointerCapture: (id: number) => held.has(id),
    releasePointerCapture: (id: number) => {
      held.delete(id);
    },
  });
  return held;
}

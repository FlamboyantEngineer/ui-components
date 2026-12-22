// Placing an overlay React Aria positions where CSS `zoom` applies, such as a zoomed page root.

/** What React Aria writes on an overlay or its arrow in viewport pixels. */
const placedProperties = ['left', 'top', 'right', 'bottom', 'max-height', '--trigger-width'];

const layoutSizes = ['offsetWidth', 'offsetHeight'] as const;

/** Rewrites each length React Aria wrote as the zoomed length that covers it on screen. */
function divideByZoom(element: HTMLElement) {
  for (const name of placedProperties) {
    const value = element.style.getPropertyValue(name);
    // React Aria writes plain pixels, so a `calc()` is a length already rewritten here.
    if (!value.endsWith('px')) continue;
    element.style.setProperty(name, `calc(${value} / ${element.currentCSSZoom})`);
  }
}

/** Reports the element's layout size in viewport pixels, as the anchor and window are measured. */
function measureOnScreen(element: HTMLElement) {
  for (const name of layoutSizes) {
    Object.defineProperty(element, name, {
      configurable: true,
      get: () =>
        // oxlint-disable-next-line quality/no-reflect-get -- the browser's own getter, which this property shadows on the element, can be read no other way
        Number(Reflect.get(Object.getPrototypeOf(element), name, element)) * element.currentCSSZoom,
    });
  }
}

/**
 * A callback ref that keeps an overlay React Aria positions, or its arrow, in place under CSS
 * `zoom`. React Aria 3.53 places by viewport pixels, except for the overlay's own size, and writes
 * the result as CSS pixels, which `zoom` multiplies again. Each write is corrected before the
 * browser paints it. Without zoom, or in a browser that does not report it, nothing is watched.
 */
export function keepZoomedPlacement(element: HTMLElement | null): (() => void) | undefined {
  if (!element || (element.currentCSSZoom ?? 1) === 1) return undefined;
  measureOnScreen(element);
  const observer = new MutationObserver(() => divideByZoom(element));
  observer.observe(element, { attributeFilter: ['style'] });
  divideByZoom(element);
  return () => {
    observer.disconnect();
    for (const name of layoutSizes) Reflect.deleteProperty(element, name);
  };
}

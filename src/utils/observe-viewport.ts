import { isElement } from './is-element.js';
import { listenFontsLoaded } from './listen-fonts-loaded.js';

// Layout observation shared by a region's overlay scrollbars, edges and overview: one measurement
// per animation frame whenever the viewport, its children or other watched elements resize, or its
// content changes.

/**
 * The content changes that can change the scrollable extent without resizing the viewport or its
 * children: nodes, text and attributes (such as a class or style) anywhere inside it.
 */
const contentChanges: MutationObserverInit = {
  childList: true,
  subtree: true,
  attributes: true,
  characterData: true,
};

/** Whether a batch of mutations added or removed nodes, so the watched children may differ. */
function hasNodeChanges(records: readonly MutationRecord[]): boolean {
  return records.some((record) => record.type === 'childList');
}

interface ViewportObserverOptions {
  /** Reads the layout; called at most once per animation frame. */
  measure: () => void;
  /** Elements watched besides the viewport and its children, read again on every content change. */
  getExtraTargets?: (() => Iterable<Element | null>) | undefined;
  /**
   * Watch content changes anywhere inside the viewport (`contentChanges`) and images loading in it,
   * not only its children.
   */
  subtree?: boolean | undefined;
  /**
   * Measure at once, without waiting for a frame, when a watched element resizes or a child of the
   * viewport comes or goes; deeper content changes still wait for a frame.
   */
  immediate?: boolean | undefined;
  /** Also measure when the document's fonts finish loading, which re-wraps text in place. */
  fonts?: boolean | undefined;
  /**
   * With `subtree`, whether attribute changes inside count as content changes. Defaults to true;
   * false for a measurement that follows only nodes and text, so focus and selection attributes
   * moving between rows measure nothing.
   */
  attributes?: boolean | undefined;
  /**
   * Told of every change before the measurement it leads to: the nodes that changed (with `subtree`,
   * anywhere inside; an image that loaded too), or null where a resize or a font may change it all.
   */
  onChange?: ((changed: readonly Node[] | null) => void) | undefined;
}

export interface ViewportObserver {
  /** Schedules a measurement for the next animation frame. */
  schedule: () => void;
  /** Watches the current set of elements again and schedules a measurement. */
  observe: () => void;
  disconnect: () => void;
}

/** Keeps a resize observer on the elements `getTargets` returns now; without one, watches none. */
function watchSizes(
  resize: ResizeObserver | null,
  getTargets: () => Iterable<Element | null>,
): () => void {
  const observed = new Set<Element>();
  return () => {
    if (!resize) return;
    const wanted = new Set(getTargets());
    for (const target of observed) {
      if (wanted.has(target)) continue;
      resize.unobserve(target);
      observed.delete(target);
    }
    for (const target of wanted) {
      if (!target || observed.has(target)) continue;
      resize.observe(target);
      observed.add(target);
    }
  };
}

/**
 * Observes `element` with the observers of its window `view`. Without `ResizeObserver`, content
 * changes and explicit `schedule` calls still remeasure.
 */
export function observeViewport(
  element: HTMLElement,
  view: Window & typeof globalThis,
  {
    measure,
    getExtraTargets,
    subtree = false,
    immediate = false,
    fonts,
    attributes = true,
    onChange,
  }: ViewportObserverOptions,
): ViewportObserver {
  let active = true;
  let frame: number | null = null;
  const schedule = () => {
    if (!active || frame !== null) return;
    frame = view.requestAnimationFrame(() => {
      frame = null;
      if (active) measure();
    });
  };
  const measureNow = () => {
    if (!active) return;
    if (frame !== null) view.cancelAnimationFrame(frame);
    frame = null;
    measure();
  };
  const remeasure = () => {
    onChange?.(null);
    if (immediate) measureNow();
    else schedule();
  };
  const resize =
    typeof view.ResizeObserver === 'function' ? new view.ResizeObserver(remeasure) : null;
  const watch = watchSizes(resize, () => [
    element,
    ...element.children,
    ...(getExtraTargets?.() ?? []),
  ]);
  const observe = () => {
    if (active) watch();
    schedule();
  };
  // Only added or removed nodes can change the watched children; other changes just remeasure.
  const mutations = new view.MutationObserver((records) => {
    onChange?.(records.map((record) => record.target));
    if (!hasNodeChanges(records)) return schedule();
    watch();
    const isChildChange = records.some(
      (record) => record.type === 'childList' && record.target === element,
    );
    return immediate && isChildChange ? measureNow() : schedule();
  });
  mutations.observe(element, subtree ? { ...contentChanges, attributes } : { childList: true });
  const onLoad = (event: Event) => {
    if (isElement(event.target)) onChange?.([event.target]);
    schedule();
  };
  if (subtree) element.addEventListener('load', onLoad, true);
  const onFonts = () => {
    onChange?.(null);
    schedule();
  };
  const stopFonts = fonts ? listenFontsLoaded(element, onFonts) : null;
  // An immediate observer's owner measures as it starts, so only a deferred one schedules here.
  if (immediate) watch();
  else observe();
  return {
    schedule,
    observe,
    disconnect() {
      active = false;
      resize?.disconnect();
      mutations.disconnect();
      element.removeEventListener('load', onLoad, true);
      stopFonts?.();
      if (frame !== null) view.cancelAnimationFrame(frame);
      frame = null;
    },
  };
}

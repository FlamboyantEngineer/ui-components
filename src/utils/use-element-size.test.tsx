import { act, createElement, type ReactElement, useRef, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { appendElement, htmlElement } from '../../test/elements.js';
import { resizeEntry } from '../../test/observers.js';
import { requireDefined } from './require-defined.js';
import { type ElementSize, type ElementSizeOptions, useElementSize } from './use-element-size.js';

interface Size {
  width: number;
  height: number;
}

class FakeObserver implements ResizeObserver {
  static instances: FakeObserver[] = [];
  readonly targets: Array<{ element: Element; options: ResizeObserverOptions | undefined }> = [];
  disconnected = false;
  constructor(readonly callback: ResizeObserverCallback) {
    FakeObserver.instances.push(this);
  }
  observe(element: Element, options?: ResizeObserverOptions): void {
    this.targets.push({ element, options });
  }
  unobserve(element: Element): void {
    const index = this.targets.findIndex((target) => target.element === element);
    if (index !== -1) this.targets.splice(index, 1);
  }
  disconnect(): void {
    this.disconnected = true;
  }
  /** Reports a content box, with a border box 4px wider and taller unless `border` says otherwise. */
  report(
    content: Size,
    element = requireDefined(this.targets[0]).element,
    border: Size = { width: content.width + 4, height: content.height + 4 },
  ): void {
    this.callback([resizeEntry(element, content, border)], this);
  }
}

interface Frames {
  run(): void;
  pending(): number;
  cancelled: number[];
}

function installFrames(view: Window): Frames {
  let next = 1;
  const queue = new Map<number, FrameRequestCallback>();
  const cancelled: number[] = [];
  Object.assign(view, {
    requestAnimationFrame: (callback: FrameRequestCallback) => {
      queue.set(next, callback);
      return next++;
    },
    cancelAnimationFrame: (id: number) => {
      cancelled.push(id);
      queue.delete(id);
    },
  });
  return {
    run() {
      const callbacks = [...queue.values()];
      queue.clear();
      for (const callback of callbacks) callback(0);
    },
    pending: () => queue.size,
    cancelled,
  };
}

// Saved as values and written back: the fakes are written through the window's own setters, which
// a restored property descriptor would not undo for the files that run after this one.
const saved = new Map<string, object | undefined>([
  ['ResizeObserver', window.ResizeObserver],
  ['requestAnimationFrame', window.requestAnimationFrame],
  ['cancelAnimationFrame', window.cancelAnimationFrame],
]);
const roots: Root[] = [];
const sizes: Array<ElementSize | null> = [];
let frames: Frames;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  FakeObserver.instances = [];
  sizes.length = 0;
  window.ResizeObserver = FakeObserver;
  frames = installFrames(window);
});

afterEach(async () => {
  await act(async () => {
    for (const root of roots.splice(0)) root.unmount();
  });
  for (const [key, value] of saved) {
    if (value === undefined) Reflect.deleteProperty(window, key);
    else Object.assign(window, { [key]: value });
  }
  document.body.replaceChildren();
});

/** Renders into a root the test owns; `root.render` is React DOM's own API, so it needs `act`. */
function commit(root: Root, element: ReactElement): Promise<void> {
  // eslint-disable-next-line testing-library/no-unnecessary-act -- root.render is React DOM's root API, not Testing Library's render
  return act(async () => root.render(element));
}

function Measured({ options }: { options?: ElementSizeOptions | undefined }): ReactElement {
  const ref = useRef<HTMLDivElement | null>(null);
  sizes.push(useElementSize(ref, options));
  return (
    <section data-row="true">
      <div ref={ref} />
    </section>
  );
}

async function render(root: Root, options?: ElementSizeOptions): Promise<void> {
  await commit(root, createElement(Measured, { options }));
}

async function mount(
  options?: ElementSizeOptions,
  container: HTMLElement = appendElement(document.body, 'div'),
): Promise<Root> {
  const root = createRoot(container);
  roots.push(root);
  await render(root, options);
  return root;
}

const latest = () => sizes.at(-1) ?? null;

test('UIC-MEASUREMENT-2.1 is null until measured, applies the first report at once and coalesces later ones per frame', async () => {
  await mount();
  expect(latest()).toBeNull();
  const observer = requireDefined(FakeObserver.instances[0]);
  expect(observer.targets[0]?.options).toEqual({ box: 'content-box' });

  await act(async () => observer.report({ width: 300, height: 40 }));
  expect(latest()).toEqual({ width: 300, height: 40 });
  expect(frames.pending()).toBe(0);

  const renders = sizes.length;
  await act(async () => {
    observer.report({ width: 280, height: 40 });
    observer.report({ width: 260, height: 40 });
  });
  expect(sizes.length).toBe(renders);
  expect(frames.pending()).toBe(1);
  await act(async () => frames.run());
  expect(latest()).toEqual({ width: 260, height: 40 });
  expect(sizes.length).toBe(renders + 1);

  const settled = latest();
  await act(async () => {
    observer.report({ width: 260, height: 40 });
    frames.run();
  });
  expect(latest()).toBe(settled);
});

test('UIC-MEASUREMENT-2.2 measures the border box, the client box or the parent', async () => {
  await mount({ box: 'border-box' });
  const border = requireDefined(FakeObserver.instances[0]);
  expect(border.targets[0]?.options).toEqual({ box: 'border-box' });
  await act(async () => border.report({ width: 100, height: 20 }));
  expect(latest()).toEqual({ width: 104, height: 24 });

  const container = document.createElement('div');
  document.body.append(container);
  await mount({ box: 'client', parent: true }, container);
  const client = requireDefined(FakeObserver.instances[1]);
  const row = requireDefined(container.querySelector<HTMLElement>('[data-row="true"]'));
  expect(client.targets[0]?.element).toBe(row);
  expect(client.targets[0]?.options).toEqual({ box: 'border-box' });
  const scrollbar = requireDefined(FakeObserver.instances[2]);
  expect(scrollbar.targets).toEqual([{ element: row, options: { box: 'content-box' } }]);

  Object.defineProperties(row, {
    clientWidth: { configurable: true, value: 1000 },
    clientHeight: { configurable: true, value: 600 },
  });
  await act(async () => client.report({ width: 990, height: 590 }));
  expect(latest()).toEqual({ width: 1000, height: 600 });
  Object.defineProperty(row, 'clientWidth', { configurable: true, value: 980 });
  await act(async () => {
    scrollbar.report({ width: 970, height: 590 });
    frames.run();
  });
  expect(latest()).toEqual({ width: 980, height: 600 });
  await act(async () => requireDefined(roots.pop()).unmount());
  expect(client.disconnected && scrollbar.disconnected).toBe(true);
});

test('UIC-MEASUREMENT-2.2 measures the scrollbar-free box, which a scrollbar leaves unchanged', async () => {
  await mount({ box: 'scrollbar-free' });
  const border = requireDefined(FakeObserver.instances[0]);
  const content = requireDefined(FakeObserver.instances[1]);
  const element = htmlElement(requireDefined(border.targets[0]).element);
  expect(border.targets[0]?.options).toEqual({ box: 'border-box' });
  expect(content.targets).toEqual([{ element, options: { box: 'content-box' } }]);
  Object.assign(element.style, {
    borderLeftWidth: '1px',
    borderRightWidth: '1px',
    borderTopWidth: '2px',
    borderBottomWidth: '2px',
    borderStyle: 'solid',
    paddingLeft: '3px',
    paddingRight: '3px',
    paddingTop: '4px',
    paddingBottom: '4px',
  });
  const outer = { width: 1000, height: 600 };
  await act(async () => border.report({ width: 992, height: 588 }, element, outer));
  expect(latest()).toEqual({ width: 992, height: 588 });

  // A scrollbar takes 15px of the content box but none of the border box.
  const settled = latest();
  await act(async () => {
    content.report({ width: 977, height: 573 }, element, outer);
    frames.run();
  });
  expect(latest()).toBe(settled);
});

test('UIC-MEASUREMENT-2.3 is null while disabled or unsupported, and stopping cancels the pending frame', async () => {
  const root = await mount({ enabled: false });
  expect(FakeObserver.instances).toHaveLength(0);
  expect(latest()).toBeNull();

  await render(root, { enabled: true });
  const observer = requireDefined(FakeObserver.instances[0]);
  await act(async () => {
    observer.report({ width: 50, height: 10 });
    observer.report({ width: 60, height: 10 });
  });
  expect(frames.pending()).toBe(1);
  await render(root, { enabled: false });
  expect(observer.disconnected).toBe(true);
  expect(frames.cancelled).toHaveLength(1);
  expect(latest()).toBeNull();

  await render(root, { enabled: true });
  expect(latest()).toBeNull();

  Reflect.deleteProperty(window, 'ResizeObserver');
  await mount();
  expect(latest()).toBeNull();
});

test('UIC-MEASUREMENT-2.4 measures iframe content with the iframe window observer and frames', async () => {
  const iframe = document.createElement('iframe');
  document.body.append(iframe);
  const frameWindow = requireDefined(iframe.contentWindow);
  const frameDocument = requireDefined(iframe.contentDocument);
  class FrameObserver extends FakeObserver {}
  Object.assign(frameWindow, { ResizeObserver: FrameObserver });
  const innerFrames = installFrames(frameWindow);
  Reflect.deleteProperty(window, 'ResizeObserver');

  await mount(undefined, appendElement(frameDocument.body, 'div'));
  const observer = requireDefined(FakeObserver.instances[0]);
  expect(observer).toBeInstanceOf(FrameObserver);
  await act(async () => {
    observer.report({ width: 10, height: 10 });
    observer.report({ width: 20, height: 10 });
  });
  expect(innerFrames.pending()).toBe(1);
  expect(frames.pending()).toBe(0);
  await act(async () => innerFrames.run());
  expect(latest()).toEqual({ width: 20, height: 10 });
});

test('UIC-MEASUREMENT-2.2 switching from the client to the border box rereads the last report', async () => {
  const root = await mount({ box: 'client' });
  const observer = requireDefined(FakeObserver.instances[0]);
  const element = requireDefined(observer.targets[0]).element;
  Object.defineProperties(element, { clientWidth: { value: 110 }, clientHeight: { value: 30 } });
  await act(async () => observer.report({ width: 100, height: 20 }));
  expect(latest()).toEqual({ width: 110, height: 30 });
  await render(root, { box: 'border-box' });
  expect(FakeObserver.instances).toHaveLength(2);
  expect(observer.disconnected).toBe(false);
  expect(requireDefined(FakeObserver.instances[1]).disconnected).toBe(true);
  expect(latest()).toEqual({ width: 104, height: 24 });
});

function Panel({ elementKey }: { elementKey: string | null }): ReactElement | null {
  const [element, setElement] = useState<HTMLDivElement | null>(null);
  sizes.push(useElementSize(element));
  return elementKey === null ? null : createElement('div', { ref: setElement, key: elementKey });
}
test('UIC-MEASUREMENT-2.5 an element held in state is measured when it mounts and reset when replaced', async () => {
  const root = createRoot(appendElement(document.body, 'div'));
  roots.push(root);
  const renderPanel = (elementKey: string | null) =>
    commit(root, createElement(Panel, { elementKey }));

  await renderPanel(null);
  expect(FakeObserver.instances).toHaveLength(0);
  await renderPanel('first');
  const observer = requireDefined(FakeObserver.instances[0]);
  const first = requireDefined(observer.targets[0]).element;
  await act(async () => observer.report({ width: 100, height: 20 }));
  expect(latest()).toEqual({ width: 100, height: 20 });
  await act(async () => observer.report({ width: 200, height: 20 }));
  expect(frames.pending()).toBe(1);

  await renderPanel('second');
  expect(requireDefined(observer.targets[0]).element).not.toBe(first);
  expect(latest()).toBeNull();
  expect(frames.pending()).toBe(0);
  await act(async () => observer.report({ width: 900, height: 900 }, first));
  expect(latest()).toBeNull();
  await act(async () => observer.report({ width: 300, height: 40 }));
  expect(latest()).toEqual({ width: 300, height: 40 });

  await renderPanel(null);
  expect(latest()).toBeNull();
  expect(observer.disconnected).toBe(true);
});

function LateRefPanel({ elementKey }: { elementKey: string | null }): ReactElement | null {
  const ref = useRef<HTMLDivElement>(null);
  sizes.push(useElementSize(ref));
  return elementKey === null ? null : <div ref={ref} key={elementKey} />;
}

test('UIC-MEASUREMENT-2.5 follows a stable ref to an element that mounts late or replaces the last', async () => {
  const root = createRoot(appendElement(document.body, 'div'));
  roots.push(root);
  const renderPanel = (elementKey: string | null) =>
    commit(root, createElement(LateRefPanel, { elementKey }));

  await renderPanel(null);
  expect(FakeObserver.instances).toHaveLength(0);
  await renderPanel('first');
  const observer = requireDefined(FakeObserver.instances[0]);
  const first = requireDefined(observer.targets[0]).element;
  await act(async () => observer.report({ width: 100, height: 20 }));
  expect(latest()).toEqual({ width: 100, height: 20 });

  await renderPanel('second');
  expect(requireDefined(observer.targets[0]).element).not.toBe(first);
  expect(latest()).toBeNull();
  await act(async () => observer.report({ width: 900, height: 900 }, first));
  expect(latest()).toBeNull();
  await act(async () => observer.report({ width: 300, height: 40 }));
  expect(latest()).toEqual({ width: 300, height: 40 });

  await renderPanel(null);
  expect(latest()).toBeNull();
  expect(observer.disconnected).toBe(true);
});

function StatePanel({
  visible,
  rowKey,
}: {
  visible: boolean;
  rowKey: string;
}): ReactElement | null {
  const [element, setElement] = useState<HTMLDivElement | null>(null);
  sizes.push(useElementSize(element, { parent: true, box: 'border-box' }));
  return visible
    ? createElement(
        'section',
        { key: rowKey, 'data-row': rowKey },
        createElement('div', { ref: setElement }),
      )
    : null;
}

test('UIC-MEASUREMENT-2.5 follows the parent of an element held in state and keeps the object across commits', async () => {
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  roots.push(root);
  const renderPanel = (visible: boolean, rowKey = 'first') =>
    commit(root, createElement(StatePanel, { visible, rowKey }));

  await renderPanel(true);
  const observer = requireDefined(FakeObserver.instances[0]);
  expect(requireDefined(observer.targets[0]).element).toBe(
    host.querySelector('[data-row="first"]'),
  );
  await act(async () => observer.report({ width: 100, height: 20 }));
  expect(latest()).toEqual({ width: 104, height: 24 });
  const settled = latest();
  await renderPanel(true);
  expect(FakeObserver.instances).toHaveLength(1);
  expect(latest()).toBe(settled);

  await renderPanel(true, 'second');
  expect(latest()).toBeNull();
  expect(requireDefined(observer.targets[0]).element).toBe(
    host.querySelector('[data-row="second"]'),
  );
  await renderPanel(false);
  expect(latest()).toBeNull();
  expect(observer.disconnected).toBe(true);
});

test('UIC-MEASUREMENT-2.1 keeps the last size when the element leaves the document', async () => {
  await mount();
  const observer = requireDefined(FakeObserver.instances[0]);
  await act(async () => observer.report({ width: 300, height: 40 }));
  const element = requireDefined(observer.targets[0]).element;
  // A windowed list removes a row the hook still holds; the observer reports it as 0 by 0.
  element.remove();
  await act(async () => {
    observer.report({ width: 0, height: 0 }, element);
    frames.run();
  });
  expect(latest()).toEqual({ width: 300, height: 40 });
});

test('UIC-MEASUREMENT-2.1 keeps the last size while the element is hidden, not one laid out at no size', async () => {
  await mount();
  const observer = requireDefined(FakeObserver.instances[0]);
  const { element } = requireDefined(observer.targets[0]);
  const reportNothing = () =>
    act(async () => {
      observer.report({ width: 0, height: 0 }, element);
      frames.run();
    });
  // Mounted hidden: a hidden element draws no box, as jsdom says of every element.
  await reportNothing();
  expect(latest()).toBeNull();
  await act(async () => observer.report({ width: 300, height: 40 }));
  await reportNothing();
  expect(latest()).toEqual({ width: 300, height: 40 });
  const box = new DOMRect(0, 0, 0, 0);
  const rects = Object.assign([box], { item: () => box });
  vi.spyOn(element, 'getClientRects').mockReturnValue(rects);
  await reportNothing();
  expect(latest()).toEqual({ width: 0, height: 0 });
});

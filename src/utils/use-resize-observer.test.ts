import { act, createElement, createRef, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { appendElement } from '../../test/elements.js';
import { recordResizes, resizeEntry } from '../../test/observers.js';
import { useResizeObserver as entryUseResizeObserver } from './index.js';
import { requireDefined } from './require-defined.js';
import { type ResizeObserverTargets, useResizeObserver } from './use-resize-observer.js';

let resizes: ReturnType<typeof recordResizes>;

const roots: Root[] = [];

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  resizes = recordResizes();
});

afterEach(async () => {
  await act(async () => {
    for (const root of roots.splice(0)) root.unmount();
  });
  document.body.replaceChildren();
});

/** Renders into a root the test owns; `root.render` is React DOM's own API, so it needs `act`. */
function commit(root: Root, element: ReactElement): Promise<void> {
  // eslint-disable-next-line testing-library/no-unnecessary-act -- root.render is React DOM's root API, not Testing Library's render
  return act(async () => root.render(element));
}

function newRoot(): Root {
  const root = createRoot(appendElement(document.body, 'div'));
  roots.push(root);
  return root;
}

function Watch({
  targets,
  onResize,
}: {
  targets: ResizeObserverTargets;
  onResize: ResizeObserverCallback;
}): null {
  useResizeObserver(targets, onResize);
  return null;
}

test('UIC-MEASUREMENT-1.1 shares one observer across refs, keeps it for fresh arrays and calls the latest callback', async () => {
  const root = newRoot();
  const callbacks = [vi.fn(), vi.fn()] as const;
  const refs = [createRef<HTMLDivElement>(), createRef<HTMLDivElement>()] as const;
  function Panel({ version, second = true }: { version: 0 | 1; second?: boolean }): ReactElement {
    useResizeObserver([refs[0], refs[1], refs[0]], callbacks[version]);
    return createElement(
      'section',
      null,
      createElement('div', { ref: refs[0] }),
      second ? createElement('div', { ref: refs[1] }) : null,
    );
  }
  await commit(root, createElement(Panel, { version: 0 }));
  expect(resizes.observers).toHaveLength(1);
  const observer = requireDefined(resizes.observers[0]);
  expect([...observer.targets]).toEqual([refs[0].current, refs[1].current]);
  expect(observer.options).toEqual([{ box: 'content-box' }, { box: 'content-box' }]);

  const entries = [resizeEntry(requireDefined(refs[0].current))];
  observer.callback(entries, observer);
  expect(callbacks[0]).toHaveBeenCalledWith(entries, observer);

  await commit(root, createElement(Panel, { version: 1, second: false }));
  expect(resizes.observers).toHaveLength(1);
  expect([...observer.targets]).toEqual([refs[0].current]);
  observer.callback(entries, observer);
  expect(callbacks[0]).toHaveBeenCalledTimes(1);
  expect(callbacks[1]).toHaveBeenCalledWith(entries, observer);

  await commit(root, createElement(Panel, { version: 1 }));
  expect(observer.targets.has(requireDefined(refs[1].current))).toBe(true);
});

test('UIC-MEASUREMENT-1.2 target functions swap elements, and no targets disconnects and silences late reports', async () => {
  const root = newRoot();
  const callback = vi.fn();
  const first = document.createElement('div');
  const second = document.createElement('div');
  let target: Element | null = null;
  const targets = () => [target];
  const render = () => commit(root, createElement(Watch, { targets, onResize: callback }));

  await render();
  expect(resizes.observers).toHaveLength(0);
  target = first;
  await render();
  const observer = requireDefined(resizes.observers[0]);
  target = second;
  await render();
  expect(resizes.observers).toHaveLength(1);
  expect([...observer.targets]).toEqual([second]);

  target = null;
  await render();
  expect(observer.disconnects).toBeGreaterThan(0);
  observer.callback([], observer);
  expect(callback).not.toHaveBeenCalled();

  target = first;
  await render();
  const next = requireDefined(resizes.observers[1]);
  await act(async () => requireDefined(roots.pop()).unmount());
  expect(next.disconnects).toBeGreaterThan(0);
  next.callback([], next);
  expect(callback).not.toHaveBeenCalled();
});

test('UIC-MEASUREMENT-1.3 observes iframe content with the iframe window and skips windows without an observer', async () => {
  const root = newRoot();
  const iframe = document.createElement('iframe');
  document.body.append(iframe);
  const inner = requireDefined(iframe.contentDocument).body;
  class FrameObserver extends resizes.Observer {}
  Object.defineProperty(requireDefined(iframe.contentWindow), 'ResizeObserver', {
    configurable: true,
    value: FrameObserver,
  });
  const callback = vi.fn();
  const targets = [document.body, inner];
  await commit(root, createElement(Watch, { targets, onResize: callback }));
  expect(resizes.observers).toHaveLength(2);
  const outer = requireDefined(resizes.observers[0]);
  const framed = requireDefined(resizes.observers[1]);
  expect(framed).toBeInstanceOf(FrameObserver);
  expect([...framed.targets]).toEqual([inner]);
  expect([...outer.targets]).toEqual([document.body]);
  framed.callback([], framed);
  expect(callback).toHaveBeenCalledTimes(1);

  Reflect.deleteProperty(requireDefined(iframe.contentWindow), 'ResizeObserver');
  await commit(root, createElement(Watch, { targets, onResize: callback }));
  expect(framed.disconnects).toBeGreaterThan(0);
  expect(resizes.observers).toHaveLength(2);
  await act(async () => requireDefined(roots.pop()).unmount());
  expect(outer.disconnects).toBeGreaterThan(0);
});

test('UIC-MEASUREMENT-1.3 watches one element in two boxes with one observer per box', async () => {
  const root = newRoot();
  const element = document.createElement('div');
  const targets = [
    { element, box: 'border-box' as const },
    { element, box: 'content-box' as const },
  ];
  await commit(root, createElement(Watch, { targets, onResize() {} }));
  expect(resizes.observers.map((observer) => observer.options)).toEqual([
    [{ box: 'border-box' }],
    [{ box: 'content-box' }],
  ]);
});

test('UIC-MEASUREMENT-1.4 is exported from the utils entry', () => {
  expect(entryUseResizeObserver).toBe(useResizeObserver);
});

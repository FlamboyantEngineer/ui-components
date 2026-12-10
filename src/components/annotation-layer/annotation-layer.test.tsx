import { act, render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { createRef, Profiler, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { htmlElement } from '../../../test/elements.js';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { boxRect, rectList } from '../../../test/rects.js';
import type { Key } from '../../core/props.js';
import { UiProvider } from '../../core/provider.js';
import { requireDefined } from '../../utils/require-defined.js';
import {
  type Annotation,
  AnnotationLayer,
  type AnnotationLayerHandle,
  type AnnotationLayerProps,
  AnnotationMargin,
} from './annotation-layer.js';

/** Viewport boxes by element id, and card heights by card text. */
let boxes: Map<string, { top: number; left: number; width?: number; height?: number }>;
let targetRects: Map<string, Array<{ top: number; left: number; width: number; height: number }>>;
let cardHeight: number;

class FakeResizeObserver {
  static observers: FakeResizeObserver[] = [];
  readonly elements = new Set<Element>();
  constructor(readonly callback: ResizeObserverCallback) {
    FakeResizeObserver.observers.push(this);
  }
  observe(element: Element) {
    this.elements.add(element);
  }
  unobserve(element: Element) {
    this.elements.delete(element);
  }
  disconnect() {
    this.elements.clear();
  }
}

function resize(target?: Element) {
  act(() => {
    for (const observer of FakeResizeObserver.observers) {
      if (target && !observer.elements.has(target)) continue;
      observer.callback([], observer);
    }
  });
}

beforeEach(() => {
  boxes = new Map([
    ['layer', { top: 100, left: 50 }],
    ['margin', { top: 100, left: 450 }],
  ]);
  targetRects = new Map([
    [
      'phrase',
      [
        { top: 140, left: 90, width: 200, height: 20 },
        { top: 160, left: 50, width: 80, height: 20 },
      ],
    ],
  ]);
  cardHeight = 40;
  vi.stubGlobal('ResizeObserver', FakeResizeObserver);
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const box = boxes.get(this.getAttribute('data-box') ?? '') ?? { top: 0, left: 0 };
    return boxRect({ ...box, width: box.width ?? 0, height: box.height ?? 0 });
  });
  vi.spyOn(Element.prototype, 'getClientRects').mockImplementation(function (this: Element) {
    return rectList((targetRects.get(this.id) ?? []).map(boxRect));
  });
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (
    this: HTMLElement,
  ) {
    return this.classList.contains('ui-annotation-layer__card') ? cardHeight : 0;
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  FakeResizeObserver.observers = [];
});

const annotations: Annotation[] = [
  { id: 'figure', rects: [{ top: 10, left: 20, width: 100, height: 60 }] },
  { id: 'phrase', targetId: 'phrase' },
  { id: 'missing', targetId: 'nowhere' },
];

function Notes(props: Partial<AnnotationLayerProps> & { withMargin?: boolean }) {
  const { withMargin = true, ...rest } = props;
  return (
    <AnnotationLayer annotations={annotations} data-box="layer" {...rest}>
      <p>
        Peel the apples, then <span id="phrase">slice them thin and toss them in lemon</span>.
      </p>
      {withMargin ? (
        <AnnotationMargin
          data-box="margin"
          renderCard={(annotation, { isCurrent, isOrphaned }) => (
            <button type="button">
              Note {annotation.id}
              {isCurrent ? ' (current)' : ''}
              {isOrphaned ? ' (orphaned)' : ''}
            </button>
          )}
        />
      ) : null}
    </AnnotationLayer>
  );
}

/** Lets the scheduled measurement of the next animation frame run. */
async function nextFrame() {
  await act(
    () =>
      new Promise((resolve) => {
        requestAnimationFrame(() => resolve(undefined));
      }),
  );
}

const marks = (container: HTMLElement) => [
  ...container.querySelectorAll<HTMLElement>('.ui-annotation-layer__mark'),
];
const cards = (container: HTMLElement) => [
  ...container.querySelectorAll<HTMLElement>('.ui-annotation-layer__card'),
];

function Article() {
  const [isLong, setLong] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setLong(true)}>
        Add a paragraph
      </button>
      <section aria-label="Article" style={{ overflow: 'auto' }}>
        {isLong ? <p>Wash the apples first.</p> : null}
        <span id="phrase">slice them thin</span>
      </section>
    </>
  );
}

function Controlled() {
  const [current, setCurrent] = useState<Key | null>('figure');
  return (
    <>
      <Notes currentKey={current} onCurrentKeyChange={setCurrent} />
      <button type="button" onClick={() => setCurrent(null)}>
        Clear
      </button>
    </>
  );
}

describe('AnnotationLayer', () => {
  it('UIC-ANNOTATION-LAYER-1.1 draws a hidden mark per anchor rectangle over the content', () => {
    const { container } = render(<Notes withMargin={false} defaultCurrentKey="phrase" />);
    const root = htmlElement(container.firstElementChild);
    expect(root).toHaveClass('ui-annotation-layer');
    expect(root).toHaveStyle({ position: 'relative' });
    const layer = container.querySelector('.ui-annotation-layer__marks');
    expect(layer).toHaveAttribute('aria-hidden', 'true');
    expect(layer).toHaveStyle({ position: 'absolute', pointerEvents: 'none' });
    expect(marks(container)).toHaveLength(3);
    expect(marks(container)[0]).toHaveStyle({
      position: 'absolute',
      top: '10px',
      left: '20px',
      width: '100px',
      height: '60px',
    });
    expect(marks(container).map((mark) => mark.hasAttribute('data-current'))).toEqual([
      false,
      true,
      true,
    ]);
    expectHooksMatchSpec(container, 'ANNOTATION-LAYER', {
      slots: ['marks', 'mark'],
      callerAttributes: ['data-box'],
    });
  });

  it('UIC-ANNOTATION-LAYER-1.2 measures target elements in the content coordinates, again on resize', () => {
    const { container } = render(<Notes withMargin={false} />);
    expect(marks(container)[1]).toHaveStyle({ top: '40px', left: '40px', width: '200px' });
    expect(marks(container)[2]).toHaveStyle({ top: '60px', left: '0px', width: '80px' });
    targetRects.set('phrase', [{ top: 200, left: 60, width: 120, height: 20 }]);
    resize();
    expect(marks(container)).toHaveLength(2);
    expect(marks(container)[1]).toHaveStyle({ top: '100px', left: '10px', width: '120px' });
  });

  it('UIC-ANNOTATION-LAYER-1.4 follows a target moved by a child render and by a nested scroll', async () => {
    const user = userEvent.setup();
    const onCurrentKeyChange = vi.fn();
    const { container } = render(
      <AnnotationLayer
        annotations={[{ id: 'phrase', targetId: 'phrase' }]}
        onCurrentKeyChange={onCurrentKeyChange}
        data-box="layer"
      >
        <Article />
      </AnnotationLayer>,
    );
    expect(marks(container)[0]).toHaveStyle({ top: '40px' });
    targetRects.set('phrase', [{ top: 180, left: 90, width: 200, height: 20 }]);
    await user.click(screen.getByRole('button', { name: 'Add a paragraph' }));
    await nextFrame();
    expect(marks(container)[0]).toHaveStyle({ top: '80px' });
    targetRects.set('phrase', [{ top: 120, left: 90, width: 200, height: 20 }]);
    act(() => {
      screen.getByRole('region', { name: 'Article' }).dispatchEvent(new Event('scroll'));
    });
    expect(marks(container)[0]).toHaveStyle({ top: '80px' });
    await nextFrame();
    expect(marks(container)[0]).toHaveStyle({ top: '20px' });
    await user.pointer({
      keys: '[MouseLeft]',
      target: screen.getByText('slice them thin'),
      coords: { clientX: 100, clientY: 125 },
    });
    expect(onCurrentKeyChange).toHaveBeenCalledWith('phrase');
  });

  it('UIC-ANNOTATION-LAYER-1.4 follows resizes after an annotation points to another target', () => {
    const content = (
      <p>
        <span id="phrase">First target</span> <span id="second">Second target</span>
      </p>
    );
    targetRects.set('second', [{ top: 200, left: 50, width: 20, height: 20 }]);
    const layer = (targetId: string) => (
      <AnnotationLayer annotations={[{ id: 'step', targetId }]} data-box="layer">
        {content}
      </AnnotationLayer>
    );
    const { container, rerender } = render(layer('phrase'));
    rerender(layer('second'));
    expect(marks(container)[0]).toHaveStyle({ top: '100px', width: '20px' });
    targetRects.set('second', [{ top: 220, left: 50, width: 50, height: 20 }]);
    resize(screen.getByText('Second target'));
    expect(marks(container)[0]).toHaveStyle({ top: '120px', width: '50px' });
  });

  it('UIC-ANNOTATION-LAYER-1.4 measures once a frame, ignores its own scroll and output, and stops on unmount', async () => {
    const getClientRects = vi.mocked(Element.prototype.getClientRects);
    const { container, unmount } = render(<Notes withMargin={false} />);
    const layer = requireDefined(container.querySelector<HTMLElement>('.ui-annotation-layer'));
    const article = requireDefined(container.querySelector('p'));
    getClientRects.mockClear();
    act(() => {
      for (let index = 0; index < 5; index += 1) article.dispatchEvent(new Event('scroll'));
      layer.dispatchEvent(new Event('scroll'));
      article.append(' More.');
    });
    await nextFrame();
    expect(getClientRects).toHaveBeenCalledOnce();
    getClientRects.mockClear();
    act(() => {
      layer.dispatchEvent(new Event('scroll'));
    });
    await nextFrame();
    expect(getClientRects).not.toHaveBeenCalled();
    unmount();
    article.dispatchEvent(new Event('scroll'));
    await nextFrame();
    expect(getClientRects).not.toHaveBeenCalled();
  });

  it('UIC-ANNOTATION-LAYER-1.4 follows a target moved by a font that finishes loading', async () => {
    const fonts = new EventTarget();
    Object.defineProperty(document, 'fonts', { value: fonts, configurable: true });
    try {
      const { container, unmount } = render(<Notes withMargin={false} />);
      targetRects.set('phrase', [{ top: 300, left: 50, width: 10, height: 20 }]);
      act(() => {
        fonts.dispatchEvent(new Event('loadingdone'));
      });
      await nextFrame();
      expect(marks(container)[1]).toHaveStyle({ top: '200px', left: '0px', width: '10px' });
      const getClientRects = vi.mocked(Element.prototype.getClientRects);
      unmount();
      getClientRects.mockClear();
      fonts.dispatchEvent(new Event('loadingdone'));
      await nextFrame();
      expect(getClientRects).not.toHaveBeenCalled();
    } finally {
      Reflect.deleteProperty(document, 'fonts');
    }
  });

  it('UIC-ANNOTATION-LAYER-1.4 measures again on demand through its handle', () => {
    const handle = createRef<AnnotationLayerHandle>();
    const { container } = render(<Notes withMargin={false} handleRef={handle} />);
    targetRects.set('phrase', [{ top: 300, left: 50, width: 10, height: 20 }]);
    act(() => requireDefined(handle.current).remeasure());
    expect(marks(container)[1]).toHaveStyle({ top: '200px', left: '0px', width: '10px' });
  });

  it('UIC-ANNOTATION-LAYER-1.3 activates the annotation under a press, the last listed on top', async () => {
    const user = userEvent.setup();
    const onCurrentKeyChange = vi.fn();
    const { container } = render(
      <Notes
        annotations={[
          ...annotations,
          { id: 'corner', rects: [{ top: 50, left: 100, width: 40, height: 40 }] },
        ]}
        onCurrentKeyChange={onCurrentKeyChange}
      />,
    );
    const root = htmlElement(container.firstElementChild);
    await user.pointer({
      keys: '[MouseLeft]',
      target: root,
      coords: { clientX: 80, clientY: 120 },
    });
    expect(onCurrentKeyChange).toHaveBeenLastCalledWith('figure');
    await user.pointer({
      keys: '[MouseLeft]',
      target: root,
      coords: { clientX: 160, clientY: 160 },
    });
    expect(onCurrentKeyChange).toHaveBeenLastCalledWith('corner');
    await user.pointer({
      keys: '[MouseLeft]',
      target: root,
      coords: { clientX: 400, clientY: 400 },
    });
    expect(onCurrentKeyChange).toHaveBeenCalledTimes(2);
    onCurrentKeyChange.mockClear();
    // A card activates its own annotation, so press one whose annotation is not under the point.
    await user.pointer({
      keys: '[MouseLeft]',
      target: requireDefined(cards(container)[1]),
      coords: { clientX: 80, clientY: 120 },
    });
    expect(onCurrentKeyChange).not.toHaveBeenCalledWith('figure');
  });

  it('UIC-ANNOTATION-LAYER-1.3 follows a controlled current annotation', async () => {
    const user = userEvent.setup();
    const { container } = render(<Controlled />);
    expect(marks(container)[0]).toHaveAttribute('data-current', 'true');
    await user.click(screen.getByRole('button', { name: 'Clear' }));
    expect(container.querySelector('[data-current]')).toBeNull();
  });
});

const at = (top: number) => [{ top, left: 20, width: 10, height: 10 }];

const renderCard = (annotation: Annotation) => `${typeof annotation.id} card`;

describe('AnnotationMargin', () => {
  it('UIC-ANNOTATION-LAYER-2.1 keeps numeric and text IDs distinct when a card is removed', () => {
    const entries: Annotation[] = [
      { id: 1, rects: [{ top: 10, left: 20, width: 10, height: 10 }] },
      { id: '1', rects: [{ top: 30, left: 20, width: 10, height: 10 }] },
    ];
    const { rerender } = render(
      <AnnotationLayer annotations={entries}>
        <AnnotationMargin renderCard={renderCard} />
      </AnnotationLayer>,
    );
    const textCard = screen.getByText('string card');
    rerender(
      <AnnotationLayer annotations={entries.slice(1)}>
        <AnnotationMargin renderCard={renderCard} />
      </AnnotationLayer>,
    );
    expect(screen.getByText('string card')).toBe(textCard);
    expect(screen.queryByText('number card')).not.toBeInTheDocument();
  });

  it('UIC-ANNOTATION-LAYER-2.1 draws again only the cards whose annotation, state or place changed', () => {
    const entries: Annotation[] = Array.from({ length: 50 }, (_, index) => ({
      id: index,
      rects: at(index * 100),
    }));
    const renderCard = vi.fn((annotation: Annotation) => `Card ${String(annotation.id)}`);
    let commits = 0;
    const draw = (annotations: readonly Annotation[], extra = 0) => (
      <Profiler id="layer" onRender={() => (commits += 1)}>
        <AnnotationLayer annotations={annotations} data-extra={extra}>
          <p>Content</p>
          <AnnotationMargin renderCard={renderCard} />
        </AnnotationLayer>
      </Profiler>
    );
    const { rerender } = render(draw(entries));
    expect(screen.getAllByRole('listitem')).toHaveLength(50);

    for (const extra of [1, 2, 3]) {
      renderCard.mockClear();
      commits = 0;
      rerender(draw(entries, extra));
      expect(renderCard).not.toHaveBeenCalled();
      expect(commits).toBe(1);
    }

    const moved = entries.map((entry) => (entry.id === 7 ? { id: 7, rects: at(750) } : entry));
    rerender(draw(moved, 4));
    expect(renderCard.mock.calls.map(([annotation]) => annotation.id)).toEqual([7]);
    expect(screen.getByText('Card 7').closest('[role="listitem"]')).toHaveStyle({ top: '750px' });
  });

  it('UIC-ANNOTATION-LAYER-2.1 keeps the marks of numeric and text IDs distinct', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const entries: Annotation[] = [
      { id: 1, rects: [{ top: 10, left: 20, width: 10, height: 10 }] },
      { id: '1', rects: [{ top: 30, left: 20, width: 10, height: 10 }] },
    ];
    const { container, rerender } = render(<AnnotationLayer annotations={entries} />);
    expect(marks(container)).toHaveLength(2);
    const textMark = marks(container)[1];
    rerender(<AnnotationLayer annotations={entries.slice(1)} />);
    expect(marks(container)).toEqual([textMark]);
    expect(textMark).toHaveStyle({ top: '30px' });
    expect(error).not.toHaveBeenCalled();
  });

  it('UIC-ANNOTATION-LAYER-2.1 lists a card per annotation in anchor order, orphans last', () => {
    const { container } = render(<Notes defaultCurrentKey="missing" />);
    const list = screen.getByRole('list', { name: 'Annotations' });
    expect(list).toHaveClass('ui-annotation-layer__margin');
    expect(screen.getAllByRole('listitem').map((card) => card.textContent)).toEqual([
      'Note figure',
      'Note phrase',
      'Note missing (current) (orphaned)',
    ]);
    expect(cards(container)[2]).toHaveAttribute('data-orphaned', 'true');
    expect(cards(container)[2]).toHaveAttribute('data-current', 'true');
    expectHooksMatchSpec(container, 'ANNOTATION-LAYER', {
      slots: ['margin', 'card'],
      callerAttributes: ['data-box'],
    });
  });

  it('UIC-ANNOTATION-LAYER-2.1 takes a caller name and refuses to render outside a layer', () => {
    render(
      <UiProvider messages={{ annotations: 'Notes' }}>
        <Notes />
      </UiProvider>,
    );
    expect(screen.getByRole('list', { name: 'Notes' })).toBeInTheDocument();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => render(<AnnotationMargin renderCard={() => null} />)).toThrow(
      'AnnotationMargin must be inside an AnnotationLayer.',
    );
  });

  it('UIC-ANNOTATION-LAYER-2.2 stacks the cards beside their anchors without overlap', () => {
    const { container } = render(<Notes />);
    expect(cards(container).map((card) => card.style.top)).toEqual(['10px', '58px', '106px']);
    expect(cards(container)[0]).toHaveStyle({ position: 'absolute' });
    const margin = container.querySelector('.ui-annotation-layer__margin');
    expect(margin).toHaveStyle({ position: 'relative', minHeight: '146px' });
  });

  it('UIC-ANNOTATION-LAYER-2.2 keeps the current card level with its anchor, with a gap', () => {
    cardHeight = 30;
    const { container } = render(
      <AnnotationLayer annotations={annotations} data-box="layer" defaultCurrentKey="phrase">
        <span id="phrase">slice</span>
        <AnnotationMargin data-box="margin" gap={4} renderCard={() => 'Note'} />
      </AnnotationLayer>,
    );
    expect(cards(container).map((card) => card.style.top)).toEqual(['6px', '40px', '74px']);
  });

  it('UIC-ANNOTATION-LAYER-2.3 lays out again when the margin moves or a card resizes', () => {
    const { container } = render(<Notes />);
    boxes.set('margin', { top: 80, left: 450 });
    cardHeight = 60;
    resize();
    expect(cards(container).map((card) => card.style.top)).toEqual(['30px', '98px', '166px']);
  });

  it('UIC-ANNOTATION-LAYER-2.4 moves between cards from one tab stop and activates the focused one', async () => {
    const user = userEvent.setup();
    const onCurrentKeyChange = vi.fn();
    const { container } = render(<Notes onCurrentKeyChange={onCurrentKeyChange} />);
    expect(cards(container).map((card) => card.tabIndex)).toEqual([0, -1, -1]);
    await user.tab();
    expect(cards(container)[0]).toHaveFocus();
    expect(onCurrentKeyChange).toHaveBeenLastCalledWith('figure');
    await user.keyboard('{ArrowDown}');
    expect(cards(container)[1]).toHaveFocus();
    expect(onCurrentKeyChange).toHaveBeenLastCalledWith('phrase');
    expect(cards(container).map((card) => card.tabIndex)).toEqual([-1, 0, -1]);
    await user.keyboard('{End}');
    expect(cards(container)[2]).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    expect(cards(container)[2]).toHaveFocus();
    await user.keyboard('{Home}');
    expect(cards(container)[0]).toHaveFocus();
    await user.keyboard('{ArrowUp}');
    expect(cards(container)[0]).toHaveFocus();
    await user.tab();
    expect(screen.getByRole('button', { name: 'Note figure (current)' })).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('button', { name: 'Note figure (current)' })).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Note missing (orphaned)' }));
    expect(onCurrentKeyChange).toHaveBeenLastCalledWith('missing');
  });

  it('UIC-ANNOTATION-LAYER-3.1 UIC-ANNOTATION-LAYER-3.2 keeps marks decorative and forwards caller attributes', () => {
    const { container } = render(
      <AnnotationLayer annotations={annotations} className="notes" id="notes" data-owner="layer">
        <span id="phrase">slice</span>
        <AnnotationMargin
          className="side"
          id="side"
          data-owner="margin"
          aria-label="Review notes"
          renderCard={() => 'Note'}
        />
      </AnnotationLayer>,
    );
    const root = container.firstElementChild;
    expect(root).toHaveClass('ui-annotation-layer', 'notes');
    expect(root).toHaveAttribute('id', 'notes');
    expect(root).toHaveAttribute('data-owner', 'layer');
    const margin = screen.getByRole('list', { name: 'Review notes' });
    expect(margin).toHaveClass('ui-annotation-layer__margin', 'side');
    expect(margin).toHaveAttribute('id', 'side');
    expect(margin).toHaveAttribute('data-owner', 'margin');
    expect(container.querySelector('.ui-annotation-layer__marks')).toHaveAttribute(
      'aria-hidden',
      'true',
    );
    expectHooksMatchSpec(container, 'ANNOTATION-LAYER', { callerAttributes: ['data-owner'] });
  });
});

const ownSize = (element: HTMLElement, layerSize: number, cardSize: number) => {
  if (element.getAttribute('data-box') === 'layer') return layerSize;
  return element.classList.contains('ui-annotation-layer__card') ? cardSize : 0;
};

describe('AnnotationLayer under a scale', () => {
  // The layer is 400 by 200 CSS pixels, drawn 1.5 times wider and twice taller.
  beforeEach(() => {
    boxes.set('layer', { top: 100, left: 50, width: 600, height: 400 });
    boxes.set('margin', { top: 120, left: 650 });
    targetRects.set('phrase', [{ top: 180, left: 95, width: 300, height: 40 }]);
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (
      this: HTMLElement,
    ) {
      return ownSize(this, 400, 0);
    });
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (
      this: HTMLElement,
    ) {
      return ownSize(this, 200, cardHeight);
    });
  });

  it('UIC-ANNOTATION-LAYER-1.2 measures, hits and lays out cards in the layer’s own pixels', async () => {
    const user = userEvent.setup();
    const onCurrentKeyChange = vi.fn();
    const { container } = render(
      <AnnotationLayer
        annotations={[{ id: 'phrase', targetId: 'phrase' }]}
        data-box="layer"
        onCurrentKeyChange={onCurrentKeyChange}
      >
        <span id="phrase">slice</span>
        <AnnotationMargin data-box="margin" renderCard={() => 'Note'} />
      </AnnotationLayer>,
    );
    expect(marks(container)[0]).toHaveStyle({
      top: '40px',
      left: '30px',
      width: '200px',
      height: '20px',
    });
    // The margin starts 10 of the layer's pixels down, so the card sits 30 pixels into it.
    expect(cards(container)[0]?.style.top).toBe('30px');

    // Presses in the layer's pixels: just past the mark's right and bottom edges, then just inside.
    const root = htmlElement(container.firstElementChild);
    const press = (x: number, y: number) =>
      user.pointer({
        keys: '[MouseLeft]',
        target: root,
        coords: { clientX: 50 + x * 1.5, clientY: 100 + y * 2 },
      });
    await press(231, 50);
    await press(100, 61);
    await press(29, 50);
    expect(onCurrentKeyChange).not.toHaveBeenCalled();
    await press(229, 59);
    expect(onCurrentKeyChange).toHaveBeenLastCalledWith('phrase');
  });
});

function Steps({ onCurrentKeyChange }: { onCurrentKeyChange?: (id: Key | null) => void }) {
  return (
    <AnnotationLayer
      annotations={[{ id: 'fold', targetId: 'fold' }]}
      data-box="layer"
      onCurrentKeyChange={onCurrentKeyChange}
    >
      <div data-box="scroller" style={{ overflowX: 'auto', overflowY: 'auto' }}>
        <span id="fold">Fold in the egg whites</span>
      </div>
      <AnnotationMargin
        data-box="margin"
        renderCard={(annotation, { isOrphaned }) => `Note${isOrphaned ? ' (orphaned)' : ''}`}
      />
    </AnnotationLayer>
  );
}

describe('AnnotationLayer inside clipping elements', () => {
  beforeEach(() => {
    boxes.set('scroller', { top: 120, left: 50, width: 200, height: 80 });
    const clientSize = (element: HTMLElement, axis: 'width' | 'height') =>
      boxes.get(element.getAttribute('data-box') ?? '')?.[axis] ?? 0;
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (
      this: HTMLElement,
    ) {
      return clientSize(this, 'width');
    });
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (
      this: HTMLElement,
    ) {
      return clientSize(this, 'height');
    });
  });

  it('UIC-ANNOTATION-LAYER-1.5 draws and hits only the part of an anchor its scroller shows', async () => {
    const user = userEvent.setup();
    const onCurrentKeyChange = vi.fn();
    targetRects.set('fold', [{ top: 180, left: 60, width: 260, height: 40 }]);
    const { container } = render(<Steps onCurrentKeyChange={onCurrentKeyChange} />);
    // Cut at the scroller's bottom (200) and right edge (250).
    expect(marks(container)).toHaveLength(1);
    expect(marks(container)[0]).toHaveStyle({
      top: '80px',
      left: '10px',
      width: '190px',
      height: '20px',
    });
    const root = htmlElement(container.firstElementChild);
    await user.pointer({
      keys: '[MouseLeft]',
      target: root,
      coords: { clientX: 100, clientY: 210 },
    });
    await user.pointer({
      keys: '[MouseLeft]',
      target: root,
      coords: { clientX: 270, clientY: 190 },
    });
    expect(onCurrentKeyChange).not.toHaveBeenCalled();
    await user.pointer({
      keys: '[MouseLeft]',
      target: root,
      coords: { clientX: 100, clientY: 195 },
    });
    expect(onCurrentKeyChange).toHaveBeenLastCalledWith('fold');
  });

  it('UIC-ANNOTATION-LAYER-1.5 hides a scrolled-out anchor, keeps its card, and shows it again', async () => {
    targetRects.set('fold', [{ top: 230, left: 60, width: 100, height: 20 }]);
    const { container } = render(<Steps />);
    expect(marks(container)).toHaveLength(0);
    const card = requireDefined(cards(container)[0]);
    expect(card).toHaveTextContent('Note');
    expect(card).not.toHaveAttribute('data-orphaned');
    // The card stays level with where the anchor is.
    expect(card.style.top).toBe('130px');

    targetRects.set('fold', [{ top: 150, left: 60, width: 100, height: 20 }]);
    act(() => {
      container.querySelector('[data-box="scroller"]')?.dispatchEvent(new Event('scroll'));
    });
    await nextFrame();
    expect(marks(container)).toHaveLength(1);
    expect(marks(container)[0]).toHaveStyle({ top: '50px', height: '20px' });
    expect(card.style.top).toBe('50px');
  });
});

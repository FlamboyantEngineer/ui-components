'use client';

import {
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { useControllableState } from '../../core/controllable-state.js';
import type { AriaLabellingProps } from '../../core/events.js';
import type { BaseProps, Key, RefProps } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings, diffStrings } from '../../core/strings/index.js';
import { requireDefined } from '../../utils/require-defined.js';
import { toKeyIdentity } from '../../utils/to-key-identity.js';
import { useLatest } from '../../utils/use-latest.js';
import { useMergedRefs } from '../../utils/use-merged-refs.js';
import { useResizeObserver } from '../../utils/use-resize-observer.js';
import { type Annotation, getLayerFrame } from './anchor-geometry.js';
import { AnnotationCardEntry } from './annotation-card-entry.js';
import { useAnnotationContext } from './annotation-context.js';
import { annotationLayerHooks as hooks } from './annotation-hooks.js';
import {
  AnnotationMarkerEntry,
  type AnnotationMarkerState,
  type EntryPlace,
} from './annotation-marker.js';
import { useLeaveFocus } from './margin-focus.js';
import { type CardCrowding, stackAnnotationCards } from './stack-cards.js';

/** What a card shows about its annotation. */
export interface AnnotationCardState {
  /** The annotation is the current one. */
  isCurrent: boolean;
  /** Its anchor is gone: it has no rectangles and no target element in the layer; a target scrolled or clipped out of view is not gone. */
  isOrphaned: boolean;
}

export interface AnnotationMarginProps
  extends RefProps<HTMLDivElement>, BaseProps, AriaLabellingProps {
  /**
   * Draws an annotation's card. A card draws again when this function changes identity, so keep it
   * stable (`useCallback`) for cards that draw only when their annotation or state changes.
   */
  renderCard: (annotation: Annotation, state: AnnotationCardState) => ReactNode;
  /** Space kept between stacked cards, in pixels. Defaults to 8. */
  gap?: number | undefined;
  /** Cards for every annotation, or a marker for each that opens its card. Defaults to `'cards'`. */
  presentation?: 'cards' | 'icons' | undefined;
  /** Draws a marker's content in the icons presentation, usually a glyph. Defaults to its number. */
  renderMarker?: ((annotation: Annotation, state: AnnotationMarkerState) => ReactNode) | undefined;
  /** The annotations whose cards are open in the icons presentation. Controlled. */
  openKeys?: Iterable<Key> | undefined;
  /** The annotations whose cards are open at first, uncontrolled. */
  defaultOpenKeys?: Iterable<Key> | undefined;
  /** Called with the open annotations after each change. */
  onOpenKeysChange?: ((keys: Set<Key>) => void) | undefined;
  /**
   * Where an annotation's card or entry starts, in pixels from the margin's inline-start edge, so
   * each can follow its own page's edge; `undefined` leaves it where the stylesheet puts it.
   */
  getInlineOffset?: ((annotation: Annotation) => number | undefined) | undefined;
  /**
   * What the cards before the current one do where they do not fit above it: push the current card
   * down (`push`, the default), start above the margin's top (`overflow`), or overlap one another,
   * each showing its first lines (`overlap`); with the last two the current card stays level with
   * its anchor.
   */
  crowding?: CardCrowding | undefined;
  /** Makes no annotation current once focus leaves the margin and its popups. Defaults to `false`. */
  clearsCurrentOnBlur?: boolean | undefined;
}

/** The margin's measurements: its top in the layer's content and each card's height. */
interface MarginGeometry {
  offset: number;
  heights: ReadonlyMap<Key, number>;
}

const steps = new Map<string, (index: number, last: number) => number>([
  ['ArrowDown', (index, last) => Math.min(last, index + 1)],
  ['ArrowUp', (index) => Math.max(0, index - 1)],
  ['Home', () => 0],
  ['End', (_, last) => last],
]);

function isSameGeometry(a: MarginGeometry, b: MarginGeometry): boolean {
  if (a.offset !== b.offset || a.heights.size !== b.heights.size) return false;
  for (const [id, height] of a.heights) if (b.heights.get(id) !== height) return false;
  return true;
}

/** Measures the margin's place in its layer and its cards' heights, again on every resize. */
function useMarginGeometry(margin: HTMLElement | null, layer: HTMLElement | null) {
  const cards = useRef(new Map<Key, HTMLElement>());
  const [geometry, setGeometry] = useState<MarginGeometry>({ offset: 0, heights: new Map() });
  // The last measure, compared here: an equal state set from the commit's own layout effect can
  // still render the margin and commit once more.
  const shown = useRef(geometry);
  const measure = () => {
    if (!margin || !layer) return;
    const heights = new Map<Key, number>();
    for (const [id, card] of cards.current) heights.set(id, card.offsetHeight);
    const box = margin.getBoundingClientRect();
    const offset = getLayerFrame(layer).toLocalPoint(box.left, box.top).y + margin.clientTop;
    const next = { offset, heights };
    if (isSameGeometry(shown.current, next)) return;
    shown.current = next;
    setGeometry(next);
  };
  // Card heights and the margin's offset exist only once the cards are committed.
  useLayoutEffect(measure);
  useResizeObserver(() => [margin, ...cards.current.values()], measure);
  const register = useRefsByKey(cards);
  return { geometry, cards, register };
}

/** The annotations whose cards are open, the caller's or the margin's own. */
function useOpenKeys(
  openKeys: Iterable<Key> | undefined,
  defaultOpenKeys: Iterable<Key> | undefined,
  onOpenKeysChange: ((keys: Set<Key>) => void) | undefined,
) {
  const [open, setOpen] = useControllableState(
    openKeys === undefined ? undefined : new Set(openKeys),
    new Set(defaultOpenKeys),
    onOpenKeysChange,
  );
  const toggle = (id: Key, isOpen: boolean) => {
    const next = new Set(open);
    if (isOpen) next.add(id);
    else next.delete(id);
    setOpen(next);
  };
  return { open, toggle };
}

/** The cards' places beside their anchors, the margin's tab stop and the height that holds them. */
function useMarginLayout(
  margin: HTMLElement | null,
  options: { gap: number; crowding: CardCrowding; clearsCurrentOnBlur: boolean },
) {
  const { gap, crowding } = options;
  const context = useAnnotationContext();
  const { anchors, currentKey } = context;
  const { geometry, cards, register } = useMarginGeometry(margin, context.layer);
  const placements = stackAnnotationCards(
    anchors.map(({ annotation, top }) => ({
      id: annotation.id,
      anchorTop: top === null ? null : top - geometry.offset,
      height: geometry.heights.get(annotation.id) ?? 0,
    })),
    { currentKey, gap, crowding },
  );
  const tabStop = placements.some((card) => card.id === currentKey)
    ? currentKey
    : placements[0]?.id;
  const height = placements.reduce(
    (end, card) => Math.max(end, card.top + (geometry.heights.get(card.id) ?? 0)),
    0,
  );
  const byId = new Map(anchors.map((anchor) => [anchor.annotation.id, anchor.annotation]));
  const activate = (id: Key) => {
    if (id !== currentKey) context.setCurrentKey(id);
  };
  const leave = useLeaveFocus(options.clearsCurrentOnBlur, () => context.setCurrentKey(null));
  return { ...context, placements, tabStop, height, byId, cards, register, activate, leave };
}

/**
 * A ref callback per key that files its element under that key in `elements`. The lookup and each
 * callback keep their identity, so an entry drawn with one need not render again.
 */
function useRefsByKey<T extends HTMLElement>(elements: RefObject<Map<Key, T>>) {
  const [refOf] = useState(() => {
    const callbacks = new Map<Key, (element: T | null) => void>();
    return (id: Key) => {
      let callback = callbacks.get(id);
      if (!callback) {
        callback = (element) => {
          if (element) elements.current.set(id, element);
          else elements.current.delete(id);
        };
        callbacks.set(id, callback);
      }
      return callback;
    };
  });
  return refOf;
}

/** Keeps each annotation's element by its id, for moving focus between them. */
function useElementMap<T extends HTMLElement>() {
  const elements = useRef(new Map<Key, T>());
  return { elements, register: useRefsByKey(elements) };
}

/** Arrow keys, Home and End on an entry focus another: its card, or in icons its marker. */
function moveFocusFrom(
  placements: readonly { id: Key }[],
  targets: RefObject<ReadonlyMap<Key, HTMLElement>>,
) {
  return (event: KeyboardEvent<HTMLElement>, index: number) => {
    const step = steps.get(event.key);
    if (event.target !== event.currentTarget || !step) return;
    event.preventDefault();
    const card = placements[step(index, placements.length - 1)];
    if (card) targets.current.get(card.id)?.focus();
  };
}

/** The cards' handlers, which keep their identity and call the latest render's, so a card need not render again. */
function useCardHandlers(
  activate: (id: Key) => void,
  onKeyDown: (event: KeyboardEvent<HTMLElement>, index: number) => void,
) {
  const latest = useLatest({ activate, onKeyDown });
  const [handlers] = useState(() => ({
    onActivate: (annotation: Annotation) => latest.current.activate(annotation.id),
    onKeyDown: (event: KeyboardEvent<HTMLElement>, index: number) =>
      latest.current.onKeyDown(event, index),
  }));
  return handlers;
}

/** An entry's place: its top inline, and its inline-start edge when the caller gives one. */
const toPlace = (top: number, inset: number | undefined): EntryPlace =>
  inset === undefined
    ? { position: 'absolute', top }
    : { position: 'absolute', top, insetInlineStart: inset };

/**
 * Lays out a card for each annotation of the layer around it, level with its anchor and stacked
 * without overlap, the current card kept level with its anchor. The cards are a list; arrow keys,
 * Home and End move between them, and focusing a card makes its annotation current. With
 * `presentation="icons"`, each annotation is a marker instead, which opens its card below it.
 */
export function AnnotationMargin({
  ref,
  renderCard,
  renderMarker,
  gap = 8,
  presentation = 'cards',
  openKeys,
  defaultOpenKeys,
  onOpenKeysChange,
  getInlineOffset,
  crowding = 'push',
  clearsCurrentOnBlur = false,
  className,
  ...rest
}: AnnotationMarginProps) {
  const strings = useText(commonStrings, diffStrings);
  const [margin, setMargin] = useState<HTMLDivElement | null>(null);
  const rootRefs = useMergedRefs(setMargin, ref);
  const layout = useMarginLayout(margin, { gap, crowding, clearsCurrentOnBlur });
  const { placements, currentKey, cards } = layout;
  const markers = useElementMap<HTMLButtonElement>();
  const { open, toggle } = useOpenKeys(openKeys, defaultOpenKeys, onOpenKeysChange);
  const isIcons = presentation === 'icons';
  const onKeyDown = moveFocusFrom(placements, isIcons ? markers.elements : cards);
  const cardHandlers = useCardHandlers(layout.activate, onKeyDown);
  const entry = (card: (typeof placements)[number], index: number) => {
    const annotation = requireDefined(layout.byId.get(card.id));
    const isCurrent = card.id === currentKey;
    if (!isIcons) {
      return (
        <AnnotationCardEntry
          key={toKeyIdentity(card.id)}
          {...cardHandlers}
          annotation={annotation}
          index={index}
          isCurrent={isCurrent}
          isOrphaned={card.isOrphaned}
          isTabStop={card.id === layout.tabStop}
          top={card.top}
          inset={getInlineOffset?.(annotation)}
          cardRef={layout.register(card.id)}
          renderCard={renderCard}
        />
      );
    }
    return (
      <AnnotationMarkerEntry
        key={toKeyIdentity(card.id)}
        onFocus={() => layout.activate(card.id)}
        style={toPlace(card.top, getInlineOffset?.(annotation))}
        annotation={annotation}
        state={{ isCurrent, isOrphaned: card.isOrphaned, isOpen: open.has(card.id) }}
        index={index}
        total={placements.length}
        isTabStop={card.id === layout.tabStop}
        entryRef={layout.register(card.id)}
        markerRef={markers.register(card.id)}
        renderMarker={renderMarker}
        renderCard={renderCard}
        onToggle={() => toggle(card.id, !open.has(card.id))}
        onClose={() => toggle(card.id, false)}
        onMarkerKeyDown={(event) => onKeyDown(event, index)}
      />
    );
  };

  return (
    <div
      aria-label={strings.annotations}
      {...rest}
      {...hooks.slot('margin', { presentation, empty: layout.anchors.length === 0 }, className)}
      ref={rootRefs}
      {...layout.leave}
      role="list"
      style={{ position: 'relative', minHeight: layout.height }}
    >
      {placements.map(entry)}
    </div>
  );
}

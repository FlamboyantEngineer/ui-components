'use client';

import {
  type CSSProperties,
  type ReactNode,
  type RefObject,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import type { BaseProps } from '../../core/props.js';
import { useOverlayPosition } from '../../primitives/index.js';
import { isElement } from '../../utils/is-element.js';
import { TOOLTIP_OFFSET } from '../../utils/overlay-defaults.js';
import { useEnterExit } from '../../utils/use-enter-exit.js';
import { useFollowAnchor } from '../../utils/use-follow-anchor.js';
import { useLatest } from '../../utils/use-latest.js';
import { useLayerZIndex, usePortalTarget } from '../portal/portal.js';
import type { TooltipPlacement, TooltipRelationship, TooltipVariant } from './tooltip.js';
import { tooltipHooks as hooks } from './tooltip-hooks.js';

/** A rectangle in viewport pixels, as `getBoundingClientRect` returns it. */
export interface TooltipRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

/**
 * A place with no element of its own, such as a text range or a region of a canvas: its rectangle
 * is read again at each opening, scroll and resize, so it may move.
 */
export interface TooltipVirtualAnchor {
  getBoundingClientRect(): TooltipRect;
}

/** What an anchored tooltip points at: an element the caller owns, a ref to one, or a rectangle. */
export type TooltipAnchor = Element | RefObject<Element | null> | TooltipVirtualAnchor;

/**
 * How the hint relates to an element anchor while open: `description` adds the panel to the
 * element's `aria-describedby`, `label` to its `aria-labelledby`, and `none` shows the hint only
 * visually, hidden from assistive technology, for a hint that repeats a name already there.
 */
export type AnchoredTooltipRelationship = TooltipRelationship | 'none';

export interface AnchoredTooltipProps extends BaseProps {
  /** Shows the hint. The caller owns the state: nothing in the tooltip opens or closes it. */
  isOpen: boolean;
  /** The element or rectangle the hint points at; with none, or a detached element, nothing shows. */
  anchor: TooltipAnchor | null | undefined;
  /** The hint. Plain text or inline content; never interactive. */
  content: ReactNode;
  /** `default` for a hint on a control, `info` for a softer explanatory note. Defaults to `default`. */
  variant?: TooltipVariant | undefined;
  /** Preferred side of the anchor. Defaults to `top`; the hint flips when it does not fit. */
  placement?: TooltipPlacement | undefined;
  /** Defaults to `description`. A rectangle anchor has no element to relate, so it takes none. */
  relationship?: AnchoredTooltipRelationship | undefined;
}

type RelatedAttribute = 'aria-describedby' | 'aria-labelledby';

function isVirtualAnchor(anchor: TooltipAnchor): anchor is TooltipVirtualAnchor {
  return !isElement(anchor) && !('current' in anchor);
}

/** The anchor's element, or `null` for a rectangle, a missing anchor or a detached element. */
function resolveElement(anchor: TooltipAnchor | null | undefined): Element | null {
  if (!anchor || isVirtualAnchor(anchor)) return null;
  const element = isElement(anchor) ? anchor : anchor.current;
  return element?.isConnected ? element : null;
}

/** Maintains `id` alongside the host's current tokens until the relationship is released. */
function maintainIdToken(element: Element, attribute: RelatedAttribute, id: string): () => void {
  const reconcile = () => {
    const tokens = (element.getAttribute(attribute) ?? '').split(/\s+/).filter(Boolean);
    if (!tokens.includes(id)) element.setAttribute(attribute, [...tokens, id].join(' '));
  };
  reconcile();
  const view = element.ownerDocument.defaultView;
  const observer = view ? new view.MutationObserver(reconcile) : null;
  observer?.observe(element, { attributes: true, attributeFilter: [attribute] });
  return () => {
    // Disconnect first so queued host updates cannot restore a released relationship.
    observer?.disconnect();
    const tokens = (element.getAttribute(attribute) ?? '').split(/\s+/).filter(Boolean);
    if (!tokens.includes(id)) return;
    const rest = tokens.filter((token) => token !== id);
    if (rest.length > 0) element.setAttribute(attribute, rest.join(' '));
    else element.removeAttribute(attribute);
  };
}

/**
 * The element the panel is positioned against, read once committed, since a ref is set during
 * the commit; `null` while closed, for a rectangle, and for an element that left the page. It is
 * read again after every commit, since a stable ref may point at a replacement, and, while open,
 * whenever nodes come or go in the anchor's document, so an anchor removed or put back outside this
 * component's renders hides or shows the hint.
 */
function useAnchorElement(anchor: TooltipAnchor | null | undefined, isOpen: boolean) {
  const [element, setElement] = useState<Element | null>(null);
  const read = useLatest(() => (isOpen ? resolveElement(anchor) : null));
  // A ref's element changes in commits that change no prop, so this reads after every commit; the
  // update stops there, since setting the same element renders nothing.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- runs after every commit on purpose
  useLayoutEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- A ref's element is known only once the commit has attached it.
    setElement(read.current());
  });
  const isElementAnchor =
    isOpen && anchor !== null && anchor !== undefined && !isVirtualAnchor(anchor);
  useLayoutEffect(() => {
    if (!isElementAnchor) return undefined;
    // Until the tooltip has an element, the script's document stands in.
    // eslint-disable-next-line no-restricted-properties -- no element to read a document from
    const document = read.current()?.ownerDocument ?? globalThis.document;
    const view = document.defaultView;
    if (!view) return undefined;
    const observer = new view.MutationObserver(() => setElement(read.current()));
    observer.observe(document, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [isElementAnchor, read]);
  return element;
}

/** While open, relates the anchor element to the panel by `id`, and undoes it on close or unmount. */
function useAnchorRelationship(
  element: Element | null,
  { id, relationship }: { id: string; relationship: AnchoredTooltipRelationship },
) {
  useLayoutEffect(() => {
    if (!element || relationship === 'none') return undefined;
    const attribute = relationship === 'label' ? 'aria-labelledby' : 'aria-describedby';
    return maintainIdToken(element, attribute, id);
  }, [element, id, relationship]);
}

/** The rectangle of a virtual anchor as the positioning reads it. */
function toDomRect(anchor: TooltipVirtualAnchor): DOMRect {
  const { left, top, width, height } = anchor.getBoundingClientRect();
  return new DOMRect(left, top, width, height);
}

/**
 * Where the panel goes: the anchor element or rectangle, whether the panel shows, its enter and
 * exit phase, and its position against the anchor, which follows scrolling and resizing.
 */
function useAnchoredPanel({
  anchor,
  isOpen,
  placement,
}: Required<Pick<AnchoredTooltipProps, 'anchor' | 'isOpen' | 'placement'>>) {
  const panelRef = useRef<HTMLDivElement>(null);
  const arrowRef = useRef<HTMLSpanElement>(null);
  const proxyRef = useRef<HTMLSpanElement>(null);
  const element = useAnchorElement(anchor, isOpen);
  const virtual = anchor && isVirtualAnchor(anchor) ? anchor : null;
  const isShown = isOpen && (element !== null || virtual !== null);
  const elementRef = useMemo(() => ({ current: element }), [element]);
  const phase = useEnterExit(panelRef, isShown);
  const targetRef = virtual ? proxyRef : elementRef;
  const shouldUpdatePosition = useFollowAnchor({ anchorRef: targetRef, isOpen: isShown });
  const position = useOverlayPosition({
    placement,
    targetRef,
    overlayRef: panelRef,
    arrowRef,
    offset: TOOLTIP_OFFSET,
    isOpen: isShown,
    getTargetRect: virtual ? () => toDomRect(virtual) : undefined,
    shouldUpdatePosition,
  });
  return {
    refs: { panel: panelRef, arrow: arrowRef, proxy: virtual ? proxyRef : null },
    element: isShown ? element : null,
    phase,
    position,
  };
}

/**
 * The arrow's place, as React Aria's `OverlayArrow` sets it: out of the panel's flow, on the side
 * facing the anchor, centred on the offset the positioning measures.
 */
function arrowStyle(
  placement: 'top' | 'bottom' | 'left' | 'right' | 'center' | undefined,
  measured: CSSProperties | undefined,
): CSSProperties {
  const isVertical = placement === 'top' || placement === 'bottom';
  const side = placement === 'center' ? undefined : placement;
  const style: CSSProperties = {
    position: 'absolute',
    transform: isVertical ? 'translateX(-50%)' : 'translateY(-50%)',
  };
  if (side) style[side] = '100%';
  return { ...style, ...measured };
}

/**
 * A tooltip the caller opens and closes, pointing at an element it already owns (an element or a
 * ref, an SVG element included) or at a rectangle, without a trigger of its own. It shares the
 * child-trigger `Tooltip`'s panel, hooks, placement and flipping, follows its anchor through
 * scrolling and resizing, and relates the panel to an element anchor while open.
 */
export function AnchoredTooltip({
  isOpen,
  anchor,
  content,
  variant = 'default',
  placement = 'top',
  relationship = 'description',
  className,
  id: callerId,
  ...rest
}: AnchoredTooltipProps) {
  const generatedId = useId();
  const id = callerId ?? generatedId;
  const { refs, element, phase, position } = useAnchoredPanel({ anchor, isOpen, placement });
  const { proxy: proxyRef, panel: panelRef, arrow: arrowRef } = refs;
  const zIndex = useLayerZIndex('tooltip');
  useAnchorRelationship(element, { id, relationship });
  const target = usePortalTarget();
  if (!phase.isMounted || !target) return null;
  const resolvedPlacement = position.placement ?? undefined;
  const data = { variant, placement: resolvedPlacement, layer: 'tooltip' };
  // Straight into the container, as React Aria's own tooltip: a `Portal` wrapper, which has no size,
  // would become the containing block the positioning measures against.
  return createPortal(
    <>
      {proxyRef ? <span ref={proxyRef} hidden /> : null}
      <div
        {...rest}
        {...hooks.root({
          className,
          props: rest,
          data: { ...data, entering: phase.isEntering, exiting: phase.isExiting },
        })}
        ref={panelRef}
        id={id}
        role="tooltip"
        data-react-aria-top-layer="true"
        aria-hidden={relationship === 'none' || undefined}
        style={{ ...position.overlayProps.style, zIndex }}
      >
        <span
          {...position.arrowProps}
          style={arrowStyle(resolvedPlacement, position.arrowProps.style)}
          {...hooks.slot('arrow', { placement: resolvedPlacement })}
          ref={arrowRef}
        />
        <span {...hooks.slot('content')}>{content}</span>
      </div>
    </>,
    target,
  );
}

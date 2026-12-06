'use client';

import {
  type FocusEventHandler,
  type KeyboardEvent,
  type ReactNode,
  type Ref,
  type RefObject,
  useState,
} from 'react';
import type { AriaLabellingProps } from '../../core/events.js';
import { createHooks, mergeClassNames } from '../../core/hooks.js';
import type { BaseProps, Placement, RefProps } from '../../core/props.js';
import { Popover } from '../../primitives/index.js';
import { isComposingKey } from '../../utils/is-composing-key.js';
import { isNode } from '../../utils/is-element.js';
import { DEFAULT_OVERLAY_GAP } from '../../utils/overlay-defaults.js';
import { useFollowAnchor } from '../../utils/use-follow-anchor.js';
import { useLayerZIndex } from '../portal/portal.js';
import { ToolbarRow } from '../toolbar-row/toolbar-row.js';
import { useTargetInView } from './use-target-in-view.js';

export interface FloatingToolbarProps extends RefProps<HTMLElement>, BaseProps, AriaLabellingProps {
  /** Shows the toolbar. */
  isOpen: boolean;
  /** The element the toolbar floats over, such as an editor's content. */
  triggerRef: RefObject<Element | null>;
  /**
   * The box the toolbar floats over, in the viewport, such as a selected text range; defaults to
   * the trigger's own box. Null keeps the toolbar where it is.
   */
  getTargetRect?: (() => DOMRect | null) | undefined;
  /**
   * Changes whenever the target box moves other than by a scroll, a window resize or a change of
   * the trigger's size (which the toolbar follows itself), such as after a layout or a zoom; a new
   * value places the toolbar again.
   */
  targetKey?: string | undefined;
  /** Where the toolbar goes against the target. Defaults to `top start`. */
  placement?: Placement | undefined;
  /** Called on an unhandled Escape inside the toolbar, for the caller to hide it and return focus. */
  onDismiss?: (() => void) | undefined;
  /** The toolbar row, the element its controls are in. */
  rowRef?: Ref<HTMLDivElement> | undefined;
  /** A class for the toolbar row, beside its own hook, for a component built on this one. */
  rowClassName?: string | undefined;
  /** Focus entering the toolbar's controls. */
  onFocus?: FocusEventHandler<HTMLDivElement> | undefined;
  /** Focus leaving one of the toolbar's controls, to another or elsewhere. */
  onBlur?: FocusEventHandler<HTMLDivElement> | undefined;
  /** The toolbar's controls. */
  children?: ReactNode;
}

const hooks = createHooks('floating-toolbar', ['row']);

/**
 * A toolbar floating over a box, such as selected text: a non-modal popover holding a toolbar row,
 * which never takes focus as it opens or moves, so typing and selecting carry on beneath it. It
 * follows the box as the page scrolls or resizes and hides while the box is scrolled out of view,
 * unless focus is in it. The caller moves focus into it, and an unhandled Escape inside it calls
 * `onDismiss`.
 */
export function FloatingToolbar({
  ref,
  className,
  isOpen,
  triggerRef,
  getTargetRect,
  targetKey = '',
  placement = 'top start',
  onDismiss,
  rowRef,
  rowClassName,
  onFocus,
  onBlur,
  children,
  ...rest
}: FloatingToolbarProps) {
  const zIndex = useLayerZIndex('dropdown');
  const shouldUpdatePosition = useFollowAnchor({
    anchorRef: triggerRef,
    isOpen,
    target: targetKey,
  });
  const inView = useTargetInView({ isOpen, triggerRef, getTargetRect, targetKey });
  const [holdsFocus, setHoldsFocus] = useState(false);
  // A closed toolbar holds no focus: its row may leave with focus inside and no blur reaching React.
  if (!isOpen && holdsFocus) setHoldsFocus(false);
  const onKeyDown = (event: KeyboardEvent) => {
    if (
      event.key !== 'Escape' ||
      !onDismiss ||
      event.defaultPrevented ||
      isComposingKey(event.nativeEvent)
    )
      return;
    event.preventDefault();
    event.stopPropagation();
    onDismiss();
  };
  const { 'aria-label': label, 'aria-labelledby': labelledBy, ...props } = rest;
  return (
    <Popover
      ref={ref}
      {...hooks.root({ className, props })}
      isOpen={isOpen && (inView || holdsFocus)}
      isNonModal
      triggerRef={triggerRef}
      {...(getTargetRect ? { getTargetRect } : {})}
      placement={placement}
      shouldUpdatePosition={shouldUpdatePosition}
      offset={DEFAULT_OVERLAY_GAP}
      style={{ zIndex }}
    >
      <ToolbarRow
        ref={rowRef}
        className={mergeClassNames(hooks.slotClass('row'), rowClassName)}
        onFocus={(event) => {
          setHoldsFocus(true);
          onFocus?.(event);
        }}
        onBlur={(event) => {
          const next = event.relatedTarget;
          if (!isNode(next) || !event.currentTarget.contains(next)) {
            setHoldsFocus(false);
          }
          onBlur?.(event);
        }}
        aria-label={label}
        aria-labelledby={labelledBy}
        justify="start"
        space="xs"
        onKeyDown={onKeyDown}
      >
        {children}
      </ToolbarRow>
    </Popover>
  );
}

'use client';

import {
  type PointerEvent,
  type ReactNode,
  type Ref,
  type RefObject,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { useControllableState } from '../../core/controllable-state.js';
import { createHooks } from '../../core/hooks.js';
import type { BaseProps, ContainerProps } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings, contentStrings } from '../../core/strings/index.js';
import { Button as AriaButton, getInteractionModality } from '../../primitives/index.js';
import { isOverflowing } from '../../utils/is-overflowing.js';
import { TOOLTIP_DELAY } from '../../utils/overlay-defaults.js';
import { tabbableSelector } from '../../utils/tabbable.js';
import { toFocusHolder, useFocusHandover } from '../../utils/use-focus-handover.js';
import { useForwardedRef } from '../../utils/use-forwarded-ref.js';
import { useLayoutChanges } from '../../utils/use-layout-changes.js';
import { useResizeObserver } from '../../utils/use-resize-observer.js';
import {
  ManualTooltip,
  type ManualTooltipState,
  type TooltipPlacement,
  useManualTooltipState,
} from './tooltip.js';
import { useHintEscape } from './use-hint-escape.js';

/** The pointer handlers the component owns on its text. */
type TruncationPointerHandler = 'onPointerEnter' | 'onPointerLeave' | 'onPointerDown';

export interface TruncationTooltipProps
  extends Omit<ContainerProps<'span'>, 'children' | TruncationPointerHandler>, BaseProps {
  /** The text. The stylesheet cuts it (ellipsis or line clamp); the tooltip shows it whole. */
  children: ReactNode;
  /** Preferred side of the text. Defaults to `top`; the tooltip flips when it does not fit. */
  placement?: TooltipPlacement | undefined;
  /** Hover delay before the tooltip opens, in milliseconds. Keyboard focus opens it at once. */
  delay?: number | undefined;
  /** Draws a "Show more" control after cut text that shows it whole in place, then "Show less". */
  isExpandable?: boolean | undefined;
  /** Whether expandable text is shown whole (controlled). */
  isExpanded?: boolean | undefined;
  /** Whether expandable text starts whole (uncontrolled). Defaults to `false`. */
  defaultExpanded?: boolean | undefined;
  /** Called with the requested state when the reader shows more or less. */
  onExpandedChange?: ((isExpanded: boolean) => void) | undefined;
}

const hooks = createHooks('truncation-tooltip', ['panel', 'toggle']);

/** Whether an element's content is cut by its box (an inline ellipsis or a line clamp). */
function isTruncated(element: Element): boolean {
  return isOverflowing(element, 'horizontal') || isOverflowing(element, 'vertical');
}

/**
 * Opens on keyboard focus of the nearest focusable element holding the text and closes on its blur.
 * Focus while the reader uses a pointer (a press, or focus a script moves after one) is not visible
 * focus and opens nothing, as React Aria's tooltips decide.
 */
function useFocusReveal(ref: RefObject<HTMLElement | null>, { open, close }: ManualTooltipState) {
  useEffect(() => {
    const target = ref.current?.closest<HTMLElement>(tabbableSelector);
    if (!target) return;
    const onFocus = () => {
      if (getInteractionModality() !== 'pointer') open(true);
    };
    const onBlur = () => close();
    target.addEventListener('focus', onFocus);
    target.addEventListener('blur', onBlur);
    return () => {
      target.removeEventListener('focus', onFocus);
      target.removeEventListener('blur', onBlur);
    };
  }, [ref, open, close]);
}

/** A ref to no element, for text whose cut is never watched. */
const unwatched: RefObject<HTMLElement | null> = { current: null };

/**
 * Whether expandable text in `ref` is cut, measured when it changes and on resize, which draws its
 * control. Whole text is not measured: it keeps the value it had before it was shown whole, which
 * it returns to when cut again. Text that is not expandable is never measured here (the tooltip
 * measures it when it could open), so it forces no layout and holds no observers.
 */
function useIsCut(
  ref: RefObject<HTMLElement | null>,
  children: ReactNode,
  { isExpandable, isWhole }: { isExpandable: boolean; isWhole: boolean },
) {
  const [isCut, setCut] = useState(false);
  const watched = isExpandable ? ref : unwatched;
  const measure = useCallback(() => {
    if (!isWhole) setCut(isExpandable && ref.current !== null && isTruncated(ref.current));
  }, [ref, isExpandable, isWhole]);
  useResizeObserver([watched], measure);
  // A child re-rendering its own text, or a late font, cuts the text without resizing the box.
  useLayoutChanges(watched, measure);
  useLayoutEffect(measure, [measure, children]);
  return isCut;
}

/** The "Show more" or "Show less" control of expandable text. */
function ExpandControl({
  ref,
  isExpanded,
  textId,
  onPress,
}: {
  ref: Ref<HTMLButtonElement>;
  isExpanded: boolean;
  textId: string;
  onPress: () => void;
}) {
  const strings = useText(commonStrings, contentStrings);
  return (
    <AriaButton
      ref={ref}
      className={hooks.slotClass('toggle')}
      aria-expanded={isExpanded}
      aria-controls={textId}
      onPress={onPress}
    >
      {isExpanded ? strings.showLess : strings.showMore}
    </AriaButton>
  );
}

/**
 * The panel's copy of the text: an inert, hidden copy of the page's elements without their ids, so
 * the panel keeps the text's markup (such as its direction) but owns no second instance of the
 * children's ids, refs or focusable controls.
 */
function PanelText({
  sourceRef,
  children,
}: {
  sourceRef: RefObject<HTMLElement | null>;
  children: ReactNode;
}) {
  const copyRef = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const copy = copyRef.current;
    const source = sourceRef.current;
    if (!copy || !source) return;
    copy.replaceChildren(...Array.from(source.childNodes, (node) => node.cloneNode(true)));
    for (const element of copy.querySelectorAll('[id]')) element.removeAttribute('id');
  }, [sourceRef, children]);
  return <span ref={copyRef} aria-hidden="true" inert />;
}

/** The text's pointer handlers: rest to open after `delay`, leave or press to close. */
function createPointerHandlers(state: ManualTooltipState, delay: number) {
  const { schedule, close } = state;
  return {
    onPointerEnter: (event: PointerEvent) => {
      if (event.pointerType !== 'touch') schedule(delay);
    },
    onPointerLeave: () => close(),
    onPointerDown: () => close(),
  };
}

/**
 * Text that shows its full content in a tooltip only while the stylesheet cuts it short. The
 * tooltip is visual: the text is already in the page, so nothing new is announced.
 */
export function TruncationTooltip({
  children,
  placement = 'top',
  delay = TOOLTIP_DELAY,
  isExpandable = false,
  isExpanded,
  defaultExpanded = false,
  onExpandedChange,
  className,
  ref: callerRef,
  ...rest
}: TruncationTooltipProps) {
  const [ref, setRef] = useForwardedRef(callerRef);
  const state = useManualTooltipState(() => ref.current !== null && isTruncated(ref.current));
  useFocusReveal(ref, state);
  useHintEscape({ isOpen: state.isOpen, close: state.close, ref });
  const pointerHandlers = createPointerHandlers(state, delay);
  const [expanded, setExpanded] = useControllableState(
    isExpanded,
    defaultExpanded,
    onExpandedChange,
  );
  const isWhole = isExpandable && expanded;
  const isCut = useIsCut(ref, children, { isExpandable, isWhole });
  // Show less leaves when the text fits by then; focus waits on the text.
  const controlRef = useFocusHandover<HTMLButtonElement>(() => toFocusHolder(ref.current));
  // The panel mounts the first time it opens and then stays, so it can animate out.
  const [hasShown, setShown] = useState(false);
  if (state.isOpen && !hasShown) setShown(true);
  const textId = `${useId()}-text`;
  const id = rest.id ?? (isExpandable ? textId : undefined);

  return (
    <>
      <span
        {...rest}
        id={id}
        {...hooks.root({ className, data: { expanded: isWhole } })}
        {...pointerHandlers}
        ref={setRef}
      >
        {children}
      </span>
      {isExpandable && (isWhole || isCut) ? (
        <ExpandControl
          ref={controlRef}
          isExpanded={isWhole}
          textId={id ?? textId}
          onPress={() => {
            state.close();
            setExpanded(!isWhole);
          }}
        />
      ) : null}
      {/* Without trigger props the panel is isolated from an enclosing tooltip trigger. */}
      {hasShown ? (
        <ManualTooltip
          state={state}
          triggerRef={ref}
          className={hooks.slotClass('panel')}
          placement={placement}
        >
          <PanelText sourceRef={ref}>{children}</PanelText>
        </ManualTooltip>
      ) : null}
    </>
  );
}

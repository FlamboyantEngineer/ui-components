'use client';

import {
  cloneElement,
  type ComponentProps,
  isValidElement,
  type ReactNode,
  useContext,
  useState,
} from 'react';
import { useControllableState } from '../../core/controllable-state.js';
import type { OpenStateProps } from '../../core/events.js';
import { splitDataAttributes } from '../../core/hooks.js';
import type { BaseProps, Placement, RefProps } from '../../core/props.js';
import {
  Focusable,
  OverlayArrow,
  Tooltip as AriaTooltip,
  TooltipTrigger as AriaTooltipTrigger,
  TooltipTriggerStateContext,
} from '../../primitives/index.js';
import { TOOLTIP_DELAY, TOOLTIP_OFFSET } from '../../utils/overlay-defaults.js';
import { useCloseWhenLocked } from '../../utils/use-close-when-locked.js';
import { PointerEntry } from '../../utils/use-pointer-entry.js';
import { useLayerZIndex } from '../portal/portal.js';
import { useInCallerTrigger } from './caller-trigger.js';
import { TooltipEscape } from './tooltip-escape.js';
import { tooltipHooks as hooks } from './tooltip-hooks.js';
import { TooltipScrollGuard } from './tooltip-scroll-guard.js';

export type TooltipVariant = 'default' | 'info';

export type TooltipPlacement = Placement;

/** `description` describes the trigger by the hint; `label` makes the hint the trigger's name. */
export type TooltipRelationship = 'description' | 'label';

/** Caller props for the panel. Its `id` belongs to React Aria, which describes the trigger by it. */
type TooltipPanelBaseProps = Omit<BaseProps, 'id'>;

/** What opens the tooltip: hover and keyboard focus, or keyboard focus only. */
export type TooltipTriggerType = 'hover' | 'focus';

export interface TooltipTriggerProps extends OpenStateProps {
  /** One focusable element followed by its `TooltipContent`. */
  children: [trigger: ReactNode, content: ReactNode];
  /** Milliseconds the pointer rests on the trigger before the hint opens. Defaults to 500. */
  delay?: number | undefined;
  /** Milliseconds after the pointer leaves before the hint closes. Defaults to 500. */
  closeDelay?: number | undefined;
  /** `focus` opens the hint on keyboard focus only. Defaults to hover and focus. */
  trigger?: TooltipTriggerType | undefined;
  /** Never opens the hint. */
  isDisabled?: boolean | undefined;
  /** Whether pressing the trigger closes the hint. Defaults to true. */
  shouldCloseOnPress?: boolean | undefined;
}

export interface TooltipContentProps extends TooltipPanelBaseProps, RefProps<HTMLDivElement> {
  /** The hint. Plain text or inline content; never interactive. */
  children: ReactNode;
  /** `default` for a hint on a control, `info` for a softer explanatory note. Defaults to `default`. */
  variant?: TooltipVariant | undefined;
  /** Preferred side of the trigger. Defaults to `top`; the tooltip flips when it does not fit. */
  placement?: TooltipPlacement | undefined;
}

export interface TooltipProps
  extends Omit<TooltipTriggerProps, 'children'>, Omit<TooltipContentProps, 'children' | 'ref'> {
  /** The hint. Plain text or inline content; never interactive. */
  content: ReactNode;
  /** The focusable trigger, such as a `Button` or `Link`. */
  children: ReactNode;
  /**
   * `description` (the default) describes the trigger by the open hint. `label` makes string
   * content the trigger's accessible name, open or not, as for an icon-only control.
   */
  relationship?: TooltipRelationship | undefined;
}

/** The naming props a labelled trigger receives. */
interface TriggerLabelProps {
  'aria-label'?: string | undefined;
  'aria-describedby'?: string | undefined;
}

/**
 * Whether the hint was closed at once, for the next hint, and has not opened since. React Aria 3.53
 * keeps such a hint waiting for an exit animation it never plays: a second close, as when the same
 * Tab passes its trigger, then draws it again, unseen but exposed as a tooltip, for good. Drawing
 * nothing until it opens again also clears that wait.
 */
function useSkippedExit(): boolean {
  const state = useContext(TooltipTriggerStateContext);
  const isOpen = state?.isOpen === true;
  const [isSkipped, setSkipped] = useState(false);
  const next = !isOpen && (isSkipped || state?.shouldSkipAnimation === true);
  if (next !== isSkipped) setSkipped(next);
  return next;
}

/** Renders a hint portalled from its `TooltipTrigger`. */
export function TooltipContent({
  variant = 'default',
  children,
  className,
  placement = 'top',
  ...rest
}: TooltipContentProps) {
  const zIndex = useLayerZIndex('tooltip');
  if (useSkippedExit()) return null;
  return (
    <TooltipScrollGuard>
      <AriaTooltip
        {...rest}
        placement={placement}
        offset={TOOLTIP_OFFSET}
        {...hooks.root({ className, data: { variant, layer: 'tooltip' } })}
        style={{ zIndex }}
      >
        <OverlayArrow className={hooks.slotClass('arrow')} />
        <span {...hooks.slot('content')}>{children}</span>
      </AriaTooltip>
    </TooltipScrollGuard>
  );
}

/**
 * Names the trigger element by `label`. React Aria describes the trigger by the open panel; here
 * the panel repeats the name, so an empty `aria-describedby`, which wins over React Aria's, keeps it
 * from being read twice. A trigger's own name and description still win.
 */
function labelTrigger(children: ReactNode, label: string): ReactNode {
  if (!isValidElement<TriggerLabelProps>(children)) return children;
  return cloneElement(children, {
    'aria-label': children.props['aria-label'] ?? label,
    'aria-describedby': children.props['aria-describedby'] ?? '',
  });
}

/** Opens the adjacent tooltip for a focusable child without adding a wrapper element. */
export function TooltipTrigger({
  children: [trigger, content],
  delay = TOOLTIP_DELAY,
  isDisabled = false,
  isOpen: isOpenProp,
  defaultOpen = false,
  onOpenChange,
  ...rest
}: TooltipTriggerProps) {
  const [isOpen, setOpen] = useControllableState(isOpenProp, defaultOpen, onOpenChange);
  // The panel mounts the first time it opens and then stays, so it can animate out; a trigger that
  // is never hovered or focused costs no panel.
  const [hasOpened, setOpened] = useState(isOpen);
  if (isOpen && !hasOpened) setOpened(true);
  // Close an open disabled hint once so it stays closed when it is enabled again.
  useCloseWhenLocked(isOpen, isDisabled, () => setOpen(false));
  const inCallerTrigger = useInCallerTrigger();
  const focusable =
    isValidElement(trigger) && typeof trigger.type === 'string' ? (
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a host element trigger takes the DOM props Focusable passes
      <Focusable>{trigger as ComponentProps<typeof Focusable>['children']}</Focusable>
    ) : (
      trigger
    );
  if (inCallerTrigger) return focusable;
  return (
    <AriaTooltipTrigger
      {...rest}
      delay={delay}
      isDisabled={isDisabled}
      isOpen={isOpen && !isDisabled}
      onOpenChange={setOpen}
    >
      <TooltipEscape />
      <PointerEntry isDisabled={isDisabled}>{focusable}</PointerEntry>
      {hasOpened ? content : null}
    </AriaTooltipTrigger>
  );
}

/** A hint shown on hover or keyboard focus, with an optional accessible label for the trigger. */
export function Tooltip({
  content,
  children,
  variant,
  placement,
  className,
  relationship = 'description',
  ...rest
}: TooltipProps) {
  const isLabel = relationship === 'label' && typeof content === 'string';
  const trigger = isLabel ? labelTrigger(children, content) : children;
  const [data, triggerProps] = splitDataAttributes(rest);
  return (
    <TooltipTrigger {...triggerProps}>
      {trigger}
      <TooltipContent {...data} variant={variant} className={className} placement={placement}>
        {content}
      </TooltipContent>
    </TooltipTrigger>
  );
}

export type {
  AnchoredTooltipProps,
  AnchoredTooltipRelationship,
  TooltipAnchor,
  TooltipRect,
  TooltipVirtualAnchor,
} from './anchored-tooltip.js';
export { AnchoredTooltip } from './anchored-tooltip.js';
export { useInCallerTrigger } from './caller-trigger.js';
export type { ManualTooltipState } from './manual-tooltip.js';
export { ManualTooltip, useManualTooltipState } from './manual-tooltip.js';
export type { TruncationTooltipProps } from './truncation-tooltip.js';
export { TruncationTooltip } from './truncation-tooltip.js';

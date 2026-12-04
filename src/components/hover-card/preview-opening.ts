'use client';

// How a PreviewTrigger opens its preview, on press or on hover, as React Aria's DialogTrigger and
// PreviewTrigger do, but through hooks: the trigger then renders the same providers and button with
// or without a preview, so a preview that comes or goes never remounts the button.

import { type HTMLAttributes, type RefObject, useMemo, useRef } from 'react';
import {
  DialogContext,
  OverlayTriggerStateContext,
  PopoverContext,
  useOverlayTrigger,
  useOverlayTriggerState,
  usePreviewTrigger,
} from '../../primitives/index.js';
import { focusRestoreEvent } from '../../utils/keep-control-focus-return.js';
import { HOVER_CARD_CLOSE_DELAY, HOVER_CARD_DELAY } from '../../utils/overlay-defaults.js';
import { usePointerEntry } from '../../utils/use-pointer-entry.js';
import { usePreviewEscape } from '../../utils/use-preview-escape.js';
import { usePreviewState } from '../../utils/use-preview-state.js';

/** `press` opens the preview on a click, Enter or Space; `hover` on hover, keyboard focus or long press. */
export type PreviewTriggerType = 'press' | 'hover';

/** What one way of opening the preview gives the trigger button and its popover. */
interface Opening {
  /** ARIA and event props for the trigger button. */
  triggerProps: Record<string, unknown>;
  /** Runs on a press of the trigger. */
  onPress?: (() => void) | undefined;
  /** The overlay state the preview's popover reads. */
  state: unknown;
  /** The props a dialog in the popover takes. */
  dialog: object | null;
  /** The props the popover takes. */
  popover: object;
}

interface OpeningOptions {
  isActive: boolean;
  isOpen: boolean;
  setOpen: (isOpen: boolean) => void;
  buttonRef: RefObject<HTMLButtonElement | null>;
}

interface CardOpeningOptions extends Omit<OpeningOptions, 'isActive'> {
  /** How the preview opens; `undefined` without a preview. */
  mode: PreviewTriggerType | undefined;
  /** The trigger button's id, which names the press preview's dialog. */
  triggerId: string;
  /** Milliseconds before a hover preview opens. Defaults to 600. */
  delay?: number | undefined;
  /** Milliseconds before a hover preview closes. Defaults to 200. */
  closeDelay?: number | undefined;
  isDisabled?: boolean | undefined;
}

/** What the trigger renders: props for its button and the contexts around button and popover. */
interface CardOpening {
  triggerProps: Record<string, unknown> | undefined;
  onPress: (() => void) | undefined;
  /** Provider values, the same three contexts with or without a preview. */
  contexts: Array<[unknown, unknown]>;
}

interface HoverCardOpeningOptions {
  triggerRef: RefObject<HTMLElement | null>;
  /** The ref that hears hover events. An inactive preview can detach from its button. */
  eventTriggerRef?: RefObject<HTMLElement | null> | undefined;
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  delay?: number | undefined;
  closeDelay?: number | undefined;
  isDisabled?: boolean | undefined;
}

interface HoverCardOpening {
  triggerProps: HTMLAttributes<HTMLElement>;
  overlayState: {
    isOpen: boolean;
    open: () => void;
    close: () => void;
    setOpen: (isOpen: boolean) => void;
    toggle: () => void;
    point: null;
    setPoint: () => void;
  };
  popover: {
    trigger: 'PreviewTrigger';
    triggerRef: RefObject<HTMLElement | null>;
    ref: RefObject<HTMLElement | null>;
    isNonModal: boolean;
    shouldSkipAnimation: boolean;
  };
}

function usePressOpening({ isActive, isOpen, setOpen, buttonRef }: OpeningOptions): Opening {
  const state = useOverlayTriggerState({ isOpen: isActive && isOpen, onOpenChange: setOpen });
  const { triggerProps, overlayProps } = useOverlayTrigger({ type: 'dialog' }, state, buttonRef);
  const { onPress, ...ariaProps } = triggerProps;
  return {
    triggerProps: ariaProps,
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- React Aria's overlay trigger opens on press without reading the event, and this press has no pointer event to give.
    onPress: () => onPress?.({} as never),
    state,
    dialog: overlayProps,
    popover: { trigger: 'DialogTrigger', triggerRef: buttonRef, id: overlayProps.id },
  };
}

/** Runs a delayed, non-modal preview and adapts its state to the popover's overlay context. */
export function useHoverCardOpening({
  triggerRef,
  eventTriggerRef = triggerRef,
  isOpen,
  onOpenChange,
  delay = HOVER_CARD_DELAY,
  closeDelay = HOVER_CARD_CLOSE_DELAY,
  isDisabled = false,
}: HoverCardOpeningOptions): HoverCardOpening {
  // Each card has its own preview state, so a tooltip inside it can open without closing the card.
  const state = usePreviewState({
    isOpen: isOpen && !isDisabled,
    onOpenChange,
    delay,
    closeDelay,
  });
  const popoverRef = useRef<HTMLElement>(null);
  usePreviewEscape(state, { triggerRef, popoverRef });
  const { triggerProps, popoverProps } = usePreviewTrigger(
    { isDisabled, triggerRef: eventTriggerRef, popoverRef },
    state,
  );
  const overlayState = useMemo<HoverCardOpening['overlayState']>(
    () => ({
      isOpen: state.isOpen,
      open: () => state.open(),
      close: () => state.close(),
      setOpen: (open: boolean) => (open ? state.open() : state.close()),
      toggle: () => (state.isOpen ? state.close() : state.open()),
      point: null,
      setPoint: () => {},
    }),
    [state],
  );
  return {
    triggerProps,
    overlayState,
    popover: {
      trigger: 'PreviewTrigger',
      triggerRef,
      ref: popoverRef,
      isNonModal: true,
      shouldSkipAnimation: state.shouldSkipAnimation,
      ...popoverProps,
    },
  };
}

function useHoverOpening({
  isActive,
  isOpen,
  setOpen,
  buttonRef,
  delay,
  closeDelay,
  isDisabled,
}: OpeningOptions & Pick<CardOpeningOptions, 'delay' | 'closeDelay' | 'isDisabled'>): Opening {
  const idleRef = useRef<HTMLButtonElement>(null);
  const disabled = Boolean(isDisabled) || !isActive;
  const { triggerProps, overlayState, popover } = useHoverCardOpening({
    triggerRef: buttonRef,
    eventTriggerRef: isActive ? buttonRef : idleRef,
    isOpen,
    onOpenChange: setOpen,
    delay,
    closeDelay,
    isDisabled: disabled,
  });
  // The style only stops the touch callout of a long press, a visual style the hooks leave out.
  const { style: _style, ...ariaProps } = triggerProps;
  const continued = usePointerEntry(ariaProps, disabled);
  return {
    triggerProps: continued,
    state: overlayState,
    dialog: null,
    popover,
  };
}

/**
 * Opens the preview on press, as a dialog popover that takes focus, or on hover, keyboard focus or a
 * long press without moving focus. Both ways are always set up, and only the active one reaches the
 * button and the popover.
 */
export function usePreviewOpening({
  mode,
  triggerId,
  delay,
  closeDelay,
  isDisabled,
  ...options
}: CardOpeningOptions): CardOpening {
  const press = usePressOpening({ ...options, isActive: mode === 'press' });
  const hover = useHoverOpening({
    ...options,
    isActive: mode === 'hover',
    delay,
    closeDelay,
    isDisabled,
  });
  const opening = mode === 'press' ? press : mode === 'hover' ? hover : undefined;
  // A press preview's dialog is named by its trigger, as React Aria's DialogTrigger names it.
  const labelledBy = mode === 'press' ? { 'aria-labelledby': triggerId } : null;
  return {
    triggerProps: opening?.triggerProps,
    onPress: opening?.onPress,
    contexts: [
      [OverlayTriggerStateContext, opening?.state ?? null],
      [DialogContext, opening?.dialog ? { ...opening.dialog, ...labelledBy } : null],
      [PopoverContext, opening ? { ...opening.popover, ...labelledBy } : null],
    ],
  };
}

/**
 * Moves focus to `element` the way React Aria's focus scopes restore it: through the cancelable
 * `react-aria-focus-scope-restore` event, which a preview trigger takes to refocus itself without
 * reopening its preview.
 */
export function restoreFocus(element: HTMLElement): void {
  const event = new CustomEvent(focusRestoreEvent, {
    bubbles: true,
    cancelable: true,
  });
  if (element.dispatchEvent(event)) element.focus();
}

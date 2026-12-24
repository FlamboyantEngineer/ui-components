'use client';

import {
  createContext,
  type CSSProperties,
  type JSX,
  type ReactElement,
  type ReactNode,
  type RefObject,
  useContext,
  useState,
} from 'react';
import type {
  OpenStateProps,
  OverlayDismissProps,
  OverlayPositionProps,
} from '../../core/events.js';
import { CloseGlyph } from '../../core/glyphs.js';
import { dialogTitleLevel, HeadingLevelContext } from '../../core/heading-level.js';
import type { BaseProps, RefProps } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings, contentStrings } from '../../core/strings/index.js';
import {
  Dialog,
  DialogTrigger,
  OverlayArrow,
  OverlayTriggerStateContext,
  Popover as AriaPopover,
  PopoverContext,
  useSlottedContext,
} from '../../primitives/index.js';
import { stopConsumedEscape } from '../../utils/consumed-escape.js';
import { FormBoundary } from '../../utils/form-boundary.js';
import { isEmptyNode } from '../../utils/is-empty-node.js';
import {
  closePreviewOnEscape,
  NestedOverlaysContext,
  useNestedOverlays,
} from '../../utils/nested-overlays.js';
import { POPOVER_ARROW_OFFSET, POPOVER_OFFSET } from '../../utils/overlay-defaults.js';
import { usePageHolder } from '../../utils/page-holder.js';
import { useMergedRefs } from '../../utils/use-merged-refs.js';
import { useScrollGuardedState } from '../../utils/use-scroll-guarded-state.js';
import { Button } from '../button/button.js';
import { OverlayLayerScope, triggerWidthProperty, useLayerZIndex } from '../portal/portal.js';
import { popoverHooks as hooks } from './popover-hooks.js';
import { PopoverDescriptionContext, PopoverHeader, PopoverTitle } from './popover-parts.js';
import { PopoverPresence } from './popover-presence.js';
import { usePopoverAnchor } from './use-popover-anchor.js';
import { gutterTranslate, usePopoverGutter } from './use-popover-gutter.js';

/** A pressable trigger and the `Popover` it opens. */
export interface PopoverTriggerProps extends OpenStateProps {
  /** The trigger (a `Button` or another pressable), then its `Popover`. */
  children: ReactNode;
}

/** The floating panel the library's anchored overlays share, carrying the caller's hooks. */
interface PopoverPanelProps
  extends
    BaseProps,
    RefProps<HTMLElement>,
    OverlayPositionProps,
    Omit<OverlayDismissProps, 'isOutsideDismissDisabled'>,
    Pick<OpenStateProps, 'isOpen' | 'onOpenChange'> {
  /** Internal panel composition, preserving a caller DOM id independently of a dialog's id. */
  render?: ((props: JSX.IntrinsicElements['div']) => ReactElement) | undefined;
  /** The element it is placed against, outside a trigger or instead of the trigger. */
  triggerRef?: RefObject<Element | null> | undefined;
  /** Rebinds positioning on anchor replacement while presence keeps the shared trigger ref. */
  placementRef?: RefObject<Element | null> | undefined;
  /** Leaves the page outside reachable, visible to assistive technology and scrollable. */
  isNonModal?: boolean | undefined;
  /** The arrow's hook class; when given, an arrow pointing at the trigger leads the panel. */
  arrowClassName?: string | undefined;
  /** A hint shown on hover, such as a hover card: not counted as an open interactive overlay. */
  isHint?: boolean | undefined;
  /** Places the panel again when true after being false, to follow an anchor that moved. */
  shouldUpdatePosition?: boolean | undefined;
  /** Measured properties for the panel, such as a dropdown's `--ui-trigger-width`. */
  style?: CSSProperties | undefined;
  'aria-label'?: string | undefined;
  'aria-labelledby'?: string | undefined;
  children: ReactNode;
}

export interface PopoverRenderProps {
  /** Closes the popover. */
  close: () => void;
}

export interface PopoverProps
  extends
    RefProps<HTMLElement>,
    BaseProps,
    OverlayPositionProps,
    Omit<OverlayDismissProps, 'isOutsideDismissDisabled'>,
    Pick<OpenStateProps, 'isOpen' | 'onOpenChange'> {
  /** Outside a `PopoverTrigger`, the element it is placed against; inside one, a different anchor. */
  triggerRef?: RefObject<Element | null> | undefined;
  /** Leaves the page outside reachable, visible to assistive technology and scrollable. */
  isNonModal?: boolean | undefined;
  /** Sizes the panel to its placement anchor, following changes to the anchor's width. */
  matchTriggerWidth?: boolean | undefined;
  /** The heading, which also names the dialog unless `aria-label` or `aria-labelledby` is given. */
  title?: ReactNode;
  /** Names the dialog. */
  'aria-label'?: string | undefined;
  /** Names the dialog by another element. */
  'aria-labelledby'?: string | undefined;
  /** Describes the dialog by another element, overriding its `PopoverDescription`. */
  'aria-describedby'?: string | undefined;
  /** Shows a close button in the header. */
  showCloseButton?: boolean | undefined;
  /** Shows an arrow pointing at the trigger. */
  showArrow?: boolean | undefined;
  /** The body; a function receives `close`. */
  children?: ReactNode | ((renderProps: PopoverRenderProps) => ReactNode);
}

interface DefaultPopoverHeaderProps extends Pick<PopoverProps, 'title' | 'showCloseButton'> {
  onClose: () => void;
}

const PopoverTriggerContext = createContext(false);

/** The opener toggles on press; its focus must not close the popover before that press ends. */
function useTriggerDismissal(
  shouldClose: PopoverProps['shouldCloseOnInteractOutside'],
  isNonModal: boolean,
) {
  const inTrigger = useContext(PopoverTriggerContext);
  const triggerRef = useSlottedContext(PopoverContext)?.triggerRef;
  const onOutside = (element: Element) => {
    if (triggerRef?.current?.contains(element)) return false;
    return shouldClose?.(element) ?? true;
  };
  return inTrigger && isNonModal ? onOutside : shouldClose;
}

function DefaultPopoverHeader({ title, showCloseButton, onClose }: DefaultPopoverHeaderProps) {
  const strings = useText(commonStrings, contentStrings);
  if (isEmptyNode(title) && !showCloseButton) return null;
  return (
    <PopoverHeader>
      {isEmptyNode(title) ? null : <PopoverTitle>{title}</PopoverTitle>}
      {showCloseButton ? (
        <Button
          icon={CloseGlyph}
          label={strings.close}
          size="sm"
          className={hooks.slotClass('close')}
          onPress={onClose}
        />
      ) : null}
    </PopoverHeader>
  );
}

/** Opens the `Popover` among its children when its trigger, such as a `Button`, is pressed. */
export function PopoverTrigger({ children, ...openState }: PopoverTriggerProps) {
  return (
    <DialogTrigger {...openState}>
      <PopoverTriggerContext value>{children}</PopoverTriggerContext>
    </DialogTrigger>
  );
}

const noTrigger: RefObject<Element | null> = { current: null };

interface ScrollGuardOptions {
  isOpen: boolean | undefined;
  onOpenChange: ((isOpen: boolean) => void) | undefined;
  triggerRef: RefObject<Element | null> | undefined;
  isNonModal: boolean;
}

/**
 * The open state a nonmodal panel hands React Aria, which ignores the closes `useScrollCloseGuard`
 * refuses: a queued scroll event of an ancestor that has not moved since the panel opened. React
 * Aria closes through the trigger's state inside a trigger and through `onOpenChange` otherwise, so
 * both are guarded.
 */
function usePanelState({ isOpen, onOpenChange, triggerRef, isNonModal }: ScrollGuardOptions) {
  const anchor = useSlottedContext(PopoverContext)?.triggerRef;
  return useScrollGuardedState({
    isOpen,
    onOpenChange,
    triggerRef: triggerRef ?? anchor ?? noTrigger,
    isGuarded: isNonModal,
    followsPage: false,
  });
}

/**
 * The floating panel the library's anchored overlays share: a React Aria popover on the `dropdown`
 * layer, with an optional arrow. It adds no hooks of its own; the caller passes them.
 */
export function PopoverPanel({
  ref,
  placementRef,
  arrowClassName,
  isHint = false,
  children,
  style,
  isOpen,
  onOpenChange,
  render,
  isEscapeDismissDisabled,
  ...rest
}: PopoverPanelProps) {
  const zIndex = useLayerZIndex('dropdown');
  const [panel, setPanel] = useState<HTMLElement | null>(null);
  const panelRefs = useMergedRefs(setPanel, ref);
  const gutter = usePopoverGutter(panel);
  const inherited = useSlottedContext(PopoverContext);
  usePageHolder(panel, !isHint && !(rest.isNonModal ?? inherited?.isNonModal ?? false));
  const guarded = usePanelState({
    isOpen,
    onOpenChange,
    triggerRef: rest.triggerRef,
    isNonModal: rest.isNonModal ?? false,
  });
  return (
    <>
      {isHint ? null : (
        <PopoverPresence
          isOpen={isOpen}
          triggerRef={rest.triggerRef}
          onClose={() => onOpenChange?.(false)}
          // A non-modal panel stays open while the reader works around it.
          closesOnPress={rest.isNonModal ? false : rest.shouldCloseOnInteractOutside}
          holdsEscape={!rest.isNonModal}
        />
      )}
      <OverlayTriggerStateContext value={guarded}>
        <AriaPopover
          {...rest}
          {...(placementRef ? { triggerRef: placementRef } : {})}
          isKeyboardDismissDisabled={isEscapeDismissDisabled}
          style={({ placement }) => ({
            ...style,
            zIndex,
            translate: gutterTranslate(placement, gutter) ?? style?.translate,
          })}
          ref={panelRefs}
          {...(render ? { render } : {})}
        >
          {arrowClassName ? <OverlayArrow className={arrowClassName} /> : null}
          <OverlayLayerScope layer="dropdown">
            <FormBoundary>{children}</FormBoundary>
          </OverlayLayerScope>
        </AriaPopover>
      </OverlayTriggerStateContext>
    </>
  );
}

/**
 * A dialog floating against its trigger: an optional title and close button, then the body, with an
 * optional arrow. Inside a `PopoverTrigger` it opens when the trigger is pressed; otherwise `isOpen`,
 * `onOpenChange` and `triggerRef` control it. Focus moves in on open, stays inside while open and
 * returns to the trigger on close; Escape and outside presses close it.
 */
export function Popover({
  title,
  showCloseButton = false,
  showArrow = false,
  matchTriggerWidth = false,
  offset,
  children,
  id,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledby,
  'aria-describedby': ariaDescribedby,
  className,
  ...rest
}: PopoverProps) {
  const trigger = useContext(OverlayTriggerStateContext);
  const { placementRef, measurement } = usePopoverAnchor(
    rest.triggerRef,
    matchTriggerWidth && (rest.isOpen ?? trigger?.isOpen) === true,
  );
  const [descriptionId, setDescriptionId] = useState<string>();
  const nested = useNestedOverlays();
  const shouldCloseOnInteractOutside = useTriggerDismissal(
    rest.shouldCloseOnInteractOutside,
    rest.isNonModal === true,
  );
  // A controlled popover outside a trigger closes through its caller.
  const close = () => (rest.isOpen === undefined ? trigger?.close() : rest.onOpenChange?.(false));
  return (
    <PopoverPanel
      {...rest}
      placementRef={placementRef}
      shouldCloseOnInteractOutside={shouldCloseOnInteractOutside}
      offset={offset ?? (showArrow ? POPOVER_ARROW_OFFSET : POPOVER_OFFSET)}
      {...hooks.root({ className, props: rest, data: { matchTriggerWidth } })}
      style={
        matchTriggerWidth
          ? { ...triggerWidthProperty, ...measurement, width: 'var(--ui-trigger-width)' }
          : triggerWidthProperty
      }
      arrowClassName={showArrow ? hooks.slotClass('arrow') : undefined}
    >
      <PopoverTriggerContext value={false}>
        <NestedOverlaysContext value={nested}>
          <Dialog
            id={id}
            aria-label={ariaLabel}
            aria-labelledby={ariaLabelledby}
            aria-describedby={ariaDescribedby ?? descriptionId}
            className={hooks.slotClass('dialog')}
            // React Aria's Dialog forwards no keyboard handlers, so the listener goes on its element: an
            // Escape the content already handled stops there, before React Aria's popover closes.
            render={(props) => (
              <section
                {...props}
                onKeyDown={(event) => {
                  if (!stopConsumedEscape(event)) closePreviewOnEscape(event, nested);
                }}
              />
            )}
          >
            <DefaultPopoverHeader title={title} showCloseButton={showCloseButton} onClose={close} />
            {children === undefined || children === null ? null : (
              <div {...hooks.slot('body')}>
                <PopoverDescriptionContext value={setDescriptionId}>
                  <HeadingLevelContext value={dialogTitleLevel}>
                    {typeof children === 'function' ? children({ close }) : children}
                  </HeadingLevelContext>
                </PopoverDescriptionContext>
              </div>
            )}
          </Dialog>
        </NestedOverlaysContext>
      </PopoverTriggerContext>
    </PopoverPanel>
  );
}

export type {
  PopoverDescriptionProps,
  PopoverHeaderProps,
  PopoverTitleProps,
} from './popover-parts.js';
export { PopoverDescription, PopoverHeader, PopoverTitle } from './popover-parts.js';
export { PopoverPresence } from './popover-presence.js';
export { gutterTranslate, usePopoverGutter } from './use-popover-gutter.js';

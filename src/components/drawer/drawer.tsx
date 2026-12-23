'use client';

import { type KeyboardEvent, type ReactNode, type RefObject, useRef, useState } from 'react';
import type { OpenStateProps, OverlayDismissProps } from '../../core/events.js';
import { CloseGlyph } from '../../core/glyphs.js';
import { dialogTitleLevel, HeadingLevelContext } from '../../core/heading-level.js';
import { createHooks } from '../../core/hooks.js';
import { AvailableLoadingBoundary, useHoldFocusOnLeave } from '../../core/loading-boundary.js';
import type { BaseProps, RefProps, Size } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings } from '../../core/strings/index.js';
import {
  DialogContext,
  Heading,
  Sheet,
  SheetBackdrop,
  SheetContent,
  SheetOverlay,
  SheetTrigger,
  useLocale,
  useSlottedContext,
} from '../../primitives/index.js';
import { stopConsumedEscape } from '../../utils/consumed-escape.js';
import { DialogEnteringContext } from '../../utils/dialog-entering.js';
import { getDeepActiveElement } from '../../utils/focus-target.js';
import { FormBoundary } from '../../utils/form-boundary.js';
import { isHTMLElement } from '../../utils/is-element.js';
import { isEmptyNode } from '../../utils/is-empty-node.js';
import {
  closePreviewOnEscape,
  type NestedOverlays,
  NestedOverlaysContext,
  useNestedOverlays,
} from '../../utils/nested-overlays.js';
import { type OverlayEdge, resolveOverlayEdge } from '../../utils/overlay-edge.js';
import { getOwnerDocument } from '../../utils/owner-window.js';
import { useMergedRefs } from '../../utils/use-merged-refs.js';
import { Button } from '../button/button.js';
import { DialogHostEntryContext } from '../dialog/dialog.js';
import type { OverlayLayer } from '../portal/layers.js';
import {
  OverlayLayerScope,
  useLayerZIndex,
  usePortalContainer,
  useStackedLayer,
} from '../portal/portal.js';
import { useSheetDeparture } from './sheet-departure.js';
import { useSheetEntrance } from './sheet-entrance.js';

/** A pressable trigger and the `Drawer` it opens. */
export interface DrawerTriggerProps extends OpenStateProps {
  /** The trigger (a `Button` or another pressable), then its `Drawer`. */
  children: ReactNode;
}

/** The way a swipe dismisses the drawer: toward an edge, or either way along an axis. */
export type DrawerSwipeDirection = OverlayEdge | 'vertical' | 'horizontal';

/** The drawer's extent away from its edge, which the host stylesheet maps to a length. */
export type DrawerSize = Extract<Size, 'sm' | 'md' | 'lg'>;

export interface DrawerRenderProps {
  /** Closes the drawer. */
  close: () => void;
}

// The overlay holds the sheet's swipe geometry, so its element is not swappable.
export interface DrawerProps
  extends RefProps<HTMLDivElement>, OpenStateProps, OverlayDismissProps, BaseProps {
  /**
   * The viewport edge it slides in from; `start` and `end` follow the reading direction. Defaults
   * to `end`.
   */
  side?: OverlayEdge | undefined;
  /** Defaults to `md`. */
  size?: DrawerSize | undefined;
  /** The heading, which names the dialog. */
  title: ReactNode;
  /** Shows a close button in the header. */
  showCloseButton?: boolean | undefined;
  /** Content at the bottom of the drawer, such as its actions. */
  footer?: ReactNode;
  /** The body; a function receives `close`. */
  children?: ReactNode | ((renderProps: DrawerRenderProps) => ReactNode);
  /** The direction a swipe dismisses it. Defaults to its `side`. */
  swipeDirection?: DrawerSwipeDirection | undefined;
  /**
   * Amounts of the panel left visible that it rests at, opening at the first: pixels, or
   * percentages of the panel such as `'50%'`.
   */
  snapPoints?: ReadonlyArray<number | string> | undefined;
  /** Refuses Escape, outside presses, swiping it away and the close button. */
  isDismissDisabled?: boolean | undefined;
  /**
   * The overlay layer, which sets the z-index. Defaults to `drawer`, raised to the layer of the
   * overlay it is rendered in, such as a modal's, when that one stacks higher.
   */
  layer?: OverlayLayer | undefined;
}

interface DrawerHeaderProps extends Pick<DrawerProps, 'title' | 'showCloseButton'> {
  isDisabled: boolean;
  onClose: () => void;
}

const hooks = createHooks(
  'drawer',
  ['backdrop', 'panel', 'dialog', 'header', 'title', 'close', 'body', 'footer'],
  {
    root: 'drawer-overlay',
    panel: 'drawer-content',
    dialog: 'drawer',
    header: 'drawer-header',
    title: 'drawer-title',
    close: 'drawer-close',
    footer: 'drawer-footer',
  },
);

function DrawerHeader({ title, showCloseButton, isDisabled, onClose }: DrawerHeaderProps) {
  const strings = useText(commonStrings);
  return (
    <div {...hooks.slot('header')}>
      <Heading slot="title" {...hooks.slot('title')}>
        {title}
      </Heading>
      {showCloseButton ? (
        <Button
          icon={CloseGlyph}
          label={strings.close}
          {...hooks.slot('close')}
          isDisabled={isDisabled}
          onPress={onClose}
        />
      ) : null}
    </div>
  );
}

/**
 * React Aria sizes the sheet's overlay to the page rounded down to whole pixels, anchored to the top
 * of the document, so on a page of fractional height scrolled to its end the overlay clips the
 * panel up to a pixel short of the viewport's bottom edge. The sheet then never sees the panel whole:
 * it misses `data-expanded`, and its observer may never learn that the panel entered. One more pixel
 * keeps the overlay over the whole viewport; the page under an open drawer does not scroll.
 */
const coverScrolledViewport = {
  height: 'max(calc(var(--page-height) + 1px), 100dvh)',
} as const;

/** Opens the `Drawer` among its children when its trigger, such as a `Button`, is pressed. */
export function DrawerTrigger({ children, ...openState }: DrawerTriggerProps) {
  return <SheetTrigger {...openState}>{children}</SheetTrigger>;
}

/**
 * What a drawer gives its content while it shows: the sheet's entrance as React Aria defers it for
 * the dialog (until the panel has slid in), so a field with `autoFocus` waits for it too, and an
 * available loading boundary. It closes the drawer once the panel has left the viewport. Closing while the content it was opened from loads, focus waits on
 * that content's boundary to return to the opener.
 */
function DrawerOpening({
  overlayRef,
  sheet,
  nested,
  refusesEscape,
  children,
}: {
  overlayRef: RefObject<HTMLDivElement | null>;
  sheet: { isEntering: boolean; isExiting: boolean; state: { close: () => void } };
  nested: NestedOverlays;
  refusesEscape: boolean;
  children: ReactNode;
}) {
  const { isEntering, isExiting, state } = sheet;
  useSheetDeparture({ overlayRef, isEntering, isExiting, close: state.close });
  const dialog = useSlottedContext(DialogContext);
  const container = usePortalContainer();
  const [opener] = useState(() => getDeepActiveElement(getOwnerDocument(container)));
  useSheetEntrance({ overlayRef, opener, isEntering, refusesEscape, close: state.close });
  useHoldFocusOnLeave(
    () => overlayRef.current,
    () => (isHTMLElement(opener) ? opener : null),
  );
  return (
    <DialogEnteringContext value={dialog?.isEntering ?? false}>
      <NestedOverlaysContext value={nested}>
        <AvailableLoadingBoundary>{children}</AvailableLoadingBoundary>
      </NestedOverlaysContext>
    </DialogEnteringContext>
  );
}

/**
 * The dialog's key handler. React Aria's sheet offers no keyboard-only refusal, so a refused Escape
 * stops at the dialog, as does one the content already handled.
 */
function createEscapeRefusal(isEscapeDismissDisabled: boolean, nested: NestedOverlays) {
  return (event: KeyboardEvent<HTMLElement>) => {
    if (stopConsumedEscape(event) || closePreviewOnEscape(event, nested)) return;
    if (event.key !== 'Escape' || !isEscapeDismissDisabled) return;
    event.stopPropagation();
    event.preventDefault();
  };
}

/**
 * A panel that slides in from an edge of the viewport over a page it blocks (React Aria `Sheet`):
 * a title, an optional close button, the body and a footer. Focus moves in once it has entered and
 * stays inside; Escape, an outside press and a swipe toward its edge close it, and focus returns to
 * the trigger. Snap points, swipe directions and nested drawers come from React Aria.
 */
function DrawerOverlay({
  ref,
  side = 'end',
  size = 'md',
  title,
  showCloseButton = false,
  footer,
  children,
  isOutsideDismissDisabled = false,
  isEscapeDismissDisabled = false,
  shouldCloseOnInteractOutside,
  isDismissDisabled = false,
  snapPoints,
  layer,
  id,
  className,
  ...rest
}: DrawerProps) {
  const physicalSide = resolveOverlayEdge(side, useLocale().direction);
  const overlayRef = useRef<HTMLDivElement>(null);
  const rootRefs = useMergedRefs(overlayRef, ref);
  const stackedLayer = useStackedLayer('drawer');
  const resolvedLayer = layer ?? stackedLayer;
  const zIndex = useLayerZIndex(resolvedLayer);
  const nested = useNestedOverlays();
  const onKeyDown = createEscapeRefusal(isEscapeDismissDisabled, nested);
  return (
    <SheetOverlay
      {...rest}
      {...hooks.root({ className, props: rest, data: { size, side: physicalSide } })}
      position={side}
      snapPoints={snapPoints ? [...snapPoints] : undefined}
      preventDismissal={isDismissDisabled}
      shouldCloseOnInteractOutside={(element) =>
        !isOutsideDismissDisabled && (shouldCloseOnInteractOutside?.(element) ?? true)
      }
      style={{ zIndex, ...coverScrolledViewport }}
      ref={rootRefs}
    >
      {(sheet) => (
        <DrawerOpening
          overlayRef={overlayRef}
          sheet={sheet}
          nested={nested}
          refusesEscape={isEscapeDismissDisabled || isDismissDisabled}
        >
          <SheetBackdrop {...hooks.slot('backdrop', { side: physicalSide })} />
          <Sheet {...hooks.slot('panel', { side: physicalSide })}>
            <SheetContent
              id={id}
              {...hooks.slot('dialog')}
              // React Aria's Dialog forwards no keyboard handlers, so the listener goes on its element.
              render={(props) => <section {...props} onKeyDown={onKeyDown} />}
            >
              {({ close }) => (
                <OverlayLayerScope layer={resolvedLayer}>
                  <DrawerHeader
                    title={title}
                    showCloseButton={showCloseButton}
                    isDisabled={isDismissDisabled}
                    onClose={close}
                  />
                  {children === undefined || children === null ? null : (
                    <div {...hooks.slot('body')}>
                      <HeadingLevelContext value={dialogTitleLevel}>
                        <FormBoundary>
                          {typeof children === 'function' ? children({ close }) : children}
                        </FormBoundary>
                      </HeadingLevelContext>
                    </div>
                  )}
                  {isEmptyNode(footer) ? null : <div {...hooks.slot('footer')}>{footer}</div>}
                </OverlayLayerScope>
              )}
            </SheetContent>
          </Sheet>
        </DrawerOpening>
      )}
    </SheetOverlay>
  );
}

/**
 * A drawer whose dialogs are never the modal of a dialog host entry that drew it: the drawer is that
 * modal, and the dialogs inside keep their own open state.
 */
export function Drawer(props: DrawerProps) {
  return (
    <DialogHostEntryContext value={null}>
      <DrawerOverlay {...props} />
    </DialogHostEntryContext>
  );
}

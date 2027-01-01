'use client';

import {
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  type RefObject,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { useDataSlotHooks } from '../../core/data-slot-names.js';
import { AvailableLoadingBoundary } from '../../core/loading-boundary.js';
import { Dialog, OverlayTriggerStateContext } from '../../primitives/index.js';
import { stopConsumedEscape } from '../../utils/consumed-escape.js';
import { findControllingElement, resolveFocusTarget } from '../../utils/focus-target.js';
import { isComposingKey } from '../../utils/is-composing-key.js';
import { isElement, isFromWithin } from '../../utils/is-element.js';
import { isEmptyNode } from '../../utils/is-empty-node.js';
import {
  closePreviewOnEscape,
  type NestedOverlays,
  NestedOverlaysContext,
  useNestedOverlays,
} from '../../utils/nested-overlays.js';
import {
  preventPrimaryActionButtonDefault,
  PrimaryActionKeysContext,
} from '../../utils/primary-action-keys.js';
import { useLatest } from '../../utils/use-latest.js';
import { useOpener } from '../../utils/use-opener.js';
import { usePortalContainer } from '../portal/portal.js';
import type { DialogProps, DialogRenderProps } from './dialog.js';
import { InitialFocus, useFocusReturn } from './dialog-focus.js';
import { BuiltInFooter } from './dialog-footer.js';
import { BuiltInHeader } from './dialog-header.js';
import { dialogHooks } from './dialog-hooks.js';
import { DialogBody, DialogPartContext } from './dialog-parts.js';
import { DialogShownContext } from './dialog-retained.js';
import { claimPrimaryShortcut, isEnterSubmit } from './dialog-shortcut.js';
import type { DialogActions } from './use-dialog-actions.js';

type DialogSurfaceProps = Omit<
  DialogProps,
  | 'isOpen'
  | 'defaultOpen'
  | 'onOpenChange'
  | 'isOutsideDismissDisabled'
  | 'isEscapeDismissDisabled'
  | 'shouldCloseOnInteractOutside'
  | 'isNonModal'
  | 'placement'
  | 'size'
  | 'bodyLayout'
  | 'className'
> &
  Required<Pick<DialogProps, 'tone' | 'initialFocus' | 'isDismissDisabled'>> & {
    /** Escape would close the dialog: neither keyboard dismissal nor every dismissal is refused. */
    canEscape: boolean;
    /** The dialog floats over a page it does not block, so it handles Escape and focus return. */
    isFloating: boolean;
    /** The dialog stays mounted while closed, so it returns focus itself at each close. */
    isRetained: boolean;
    actionState: DialogActions;
  };

interface DialogOpeningProps extends Pick<DialogProps, 'finalFocus' | 'onExitComplete'> {
  /** Focus returns to the element focused at the opening when nothing else restores it. */
  returnsToOpener: boolean;
  dialogRef: RefObject<HTMLElement | null>;
}

interface EscapeOptions {
  canEscape: boolean;
  isFloating: boolean;
  shouldCloseOnEscape: DialogProps['shouldCloseOnEscape'];
  close: () => void;
  nested: NestedOverlays;
}

/**
 * Escape that would close the dialog: the caller may refuse it; a floating dialog closes itself,
 * and a blocking one leaves it to React Aria's overlay above. An Escape the content already
 * handled, or a refused one, stops here. A preview open inside takes it first, and a list or menu open
 * over a floating dialog, which React Aria's overlays know nothing of, has it for itself.
 */
function handleEscape(event: KeyboardEvent<HTMLElement>, options: EscapeOptions) {
  if (stopConsumedEscape(event) || closePreviewOnEscape(event, options.nested)) return;
  if (!options.canEscape || isComposingKey(event.nativeEvent)) return;
  if (options.isFloating && options.nested.holdsEscape(isFromWithin(event))) return;
  const isRefused = options.shouldCloseOnEscape?.() === false;
  if (!isRefused && !options.isFloating) return;
  event.stopPropagation();
  event.preventDefault();
  if (!isRefused) options.close();
}

/**
 * A press in a floating dialog closes the lists and menus opened from it. The dialog is a top layer,
 * where React Aria's outside presses do not count.
 */
function createFloatingPress(nested: NestedOverlays) {
  return (event: PointerEvent<HTMLElement>) => {
    if (isFromWithin(event) && isElement(event.target)) nested.closePressed(event.target);
  };
}

/** Runs the primary action on Control+Enter when it can run. */
function handlePrimaryShortcut(event: KeyboardEvent<HTMLElement>, actionState: DialogActions) {
  if (!claimPrimaryShortcut(event)) return;
  if (!actionState.canRun('primary')) return;
  event.preventDefault();
  actionState.run('primary');
}

/**
 * Plain Enter in a one-line field runs the primary action (UIC-DIALOG-6.4). The dialog hears the
 * key before the field, since a field may keep it from bubbling, and runs the action once the
 * field's own handlers have taken its value, unless one of them took the key.
 */
function toEnterSubmit(actionState: DialogActions) {
  return (event: KeyboardEvent<HTMLElement>) => {
    if (!isEnterSubmit(event, event.currentTarget)) return;
    const native = event.nativeEvent;
    setTimeout(() => {
      if (native.defaultPrevented || !actionState.canRun('primary')) return;
      actionState.run('primary');
    });
  };
}

/** What function children receive: `close`, and the primary action unless `actions` replace it. */
function toRenderProps(actionState: DialogActions): DialogRenderProps {
  return {
    close: actionState.close,
    runPrimaryAction: () => actionState.run('primary'),
  };
}

/** Calls `onExitComplete` when the dialog leaves the page after closing, not when torn down open. */
function useExitComplete(onExitComplete: DialogProps['onExitComplete']) {
  const isOpen = useContext(OverlayTriggerStateContext)?.isOpen ?? true;
  const latest = useLatest({ isOpen, onExitComplete });
  useLayoutEffect(
    () => () => {
      if (!latest.current.isOpen) latest.current.onExitComplete?.();
    },
    [latest],
  );
}

/**
 * The end of one opening of the dialog: when it unmounts after closing, focus returns and
 * `onExitComplete` runs. It lives as long as the dialog, or, for a retained dialog, as long as one
 * showing. It renders after the dialog element, so the dialog's ref is set when its effects run.
 */
function DialogOpening({
  finalFocus,
  onExitComplete,
  returnsToOpener,
  dialogRef,
}: DialogOpeningProps) {
  const focusedAtOpening = useOpener({
    dialogRef,
    container: usePortalContainer(),
    getTarget: () => resolveFocusTarget(finalFocus),
  });
  // React Aria's own restoration cannot see an opener inside a shadow root.
  const isShadowed =
    focusedAtOpening !== null && focusedAtOpening.getRootNode() !== focusedAtOpening.ownerDocument;
  const opener = returnsToOpener || isShadowed ? focusedAtOpening : null;
  // An opener inside a menu leaves with the menu: focus then goes to the control that opened it.
  const [successor] = useState(() => (opener ? findControllingElement(opener) : null));
  useFocusReturn({
    containerRef: dialogRef,
    finalFocus,
    fallback: () => (opener?.isConnected ? opener : successor),
  });
  useExitComplete(onExitComplete);
  return null;
}

/**
 * The dialog's key handlers: Escape, the primary shortcut, then the caller's handler; with
 * `submitOnEnter`, plain Enter in a one-line field heard first.
 */
function toDialogKeyDown({
  canEscape,
  isFloating,
  shouldCloseOnEscape,
  actionState,
  nested,
  onCallerKeyDown,
  submitOnEnter,
}: Pick<
  DialogSurfaceProps,
  'canEscape' | 'isFloating' | 'shouldCloseOnEscape' | 'submitOnEnter'
> & {
  actionState: DialogActions;
  nested: NestedOverlays;
  onCallerKeyDown: DialogSurfaceProps['onKeyDown'];
}) {
  const onKeyDownCapture = submitOnEnter ? toEnterSubmit(actionState) : undefined;
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === 'Escape') {
      const { close } = actionState;
      handleEscape(event, { canEscape, isFloating, shouldCloseOnEscape, close, nested });
      return;
    }
    handlePrimaryShortcut(event, actionState);
    if (!event.defaultPrevented) onCallerKeyDown?.(event);
    preventPrimaryActionButtonDefault(event);
  };
  return { onKeyDown, onKeyDownCapture };
}

function DialogContents({
  children,
  renderProps,
  ...header
}: Pick<DialogProps, 'title' | 'description' | 'headerActions' | 'showCloseButton' | 'children'> & {
  renderProps: DialogRenderProps;
}) {
  const content = typeof children === 'function' ? children(renderProps) : children;
  const hasHeading =
    !isEmptyNode(header.title) ||
    !isEmptyNode(header.description) ||
    !isEmptyNode(header.headerActions);
  return (
    <>
      {hasHeading || header.showCloseButton ? <BuiltInHeader {...header} /> : null}
      {hasHeading && content !== null && content !== undefined ? (
        <DialogBody>{content}</DialogBody>
      ) : (
        content
      )}
    </>
  );
}

/**
 * The dialog as a place of its own to work: menus and popups inside stay usable while the page
 * beneath loads, know the dialog they are in, and leave its primary action's keys to it.
 */
function DialogScope({ nested, children }: { nested: NestedOverlays; children: ReactNode }) {
  return (
    <PrimaryActionKeysContext value={true}>
      <NestedOverlaysContext value={nested}>
        <AvailableLoadingBoundary>{children}</AvailableLoadingBoundary>
      </NestedOverlaysContext>
    </PrimaryActionKeysContext>
  );
}

/** The dialog element: header, body and footer, with its focus, Escape and shortcut handling. */
export function DialogSurface({
  title,
  description,
  headerActions,
  showCloseButton,
  children,
  initialFocus,
  finalFocus,
  isDismissDisabled,
  canEscape,
  isFloating,
  isRetained,
  shouldCloseOnEscape,
  onExitComplete,
  role,
  id,
  'aria-label': ariaLabel,
  'aria-describedby': ariaDescribedby,
  onKeyDown: onCallerKeyDown,
  submitOnEnter,
  actionState,
  ...footer
}: DialogSurfaceProps) {
  const hooks = useDataSlotHooks(dialogHooks);
  const [descriptionId, setDescriptionId] = useState<string>();
  const dialogRef = useRef<HTMLElement>(null);
  const isShown = useContext(DialogShownContext);
  const nested = useNestedOverlays();
  const onPress = isFloating ? createFloatingPress(nested) : undefined;
  const keys = toDialogKeyDown({
    canEscape,
    isFloating,
    shouldCloseOnEscape,
    actionState,
    nested,
    onCallerKeyDown,
    submitOnEnter,
  });
  return (
    <>
      <DialogScope nested={nested}>
        <Dialog
          ref={dialogRef}
          id={id}
          role={role}
          {...hooks.slot('dialog')}
          aria-label={ariaLabel}
          aria-describedby={descriptionId ?? ariaDescribedby}
          // React Aria's Dialog forwards no keyboard handlers, so the listener goes on its element.
          render={(props) => <section {...props} {...keys} onPointerDownCapture={onPress} />}
        >
          <DialogPartContext
            value={{ close: actionState.close, isDismissDisabled, setDescriptionId }}
          >
            <DialogContents
              {...{ title, description, headerActions, showCloseButton, children }}
              renderProps={toRenderProps(actionState)}
            />
            <BuiltInFooter {...footer} {...{ actionState, isDismissDisabled }} />
            {initialFocus === 'dialog' || !isShown ? null : (
              <InitialFocus
                dialogRef={dialogRef}
                target={initialFocus === 'first' ? undefined : initialFocus}
              />
            )}
          </DialogPartContext>
        </Dialog>
      </DialogScope>
      {isShown ? (
        <DialogOpening
          {...{ finalFocus, onExitComplete, dialogRef }}
          // A floating or retained dialog returns focus itself, to the element focused at opening.
          returnsToOpener={isFloating || isRetained}
        />
      ) : null}
    </>
  );
}

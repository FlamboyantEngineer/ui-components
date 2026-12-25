'use client';

import { type ReactNode, type RefObject, useId, useLayoutEffect, useMemo, useRef } from 'react';
import type { AriaLabellingProps } from '../../core/events.js';
import type { BaseProps, Key, RefProps } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings, contentStrings, tableStrings } from '../../core/strings/index.js';
import { Popover } from '../../primitives/index.js';
import { DEFAULT_POINT_OFFSET } from '../../utils/overlay-defaults.js';
import { StatusRegion } from '../../utils/status-region.js';
import { useFollowAnchor } from '../../utils/use-follow-anchor.js';
import { useFrameFlag } from '../../utils/use-frame-flag.js';
import { useLatest } from '../../utils/use-latest.js';
import type { IconSource } from '../icon/icon.js';
import { PopoverPresence } from '../popover/popover.js';
import { triggerWidthProperty, useLayerZIndex } from '../portal/portal.js';
import { completionListHooks } from './completion-list-hooks.js';
import type { Completion } from './completion-match.js';
import { CompletionOptions } from './completion-options.js';
import { useActiveCompletion } from './use-active-completion.js';
import type { CompletionsModel } from './use-completions.js';
import { useMirrorScrollHold } from './use-mirror-scroll-hold.js';

/** A completion with the key the editor moves and acts on. */
export interface CompletionListItem extends Completion {
  id: Key;
  /** An imported icon component or rendered element before the label. */
  icon?: IconSource;
  /**
   * The heading of the group the item belongs to. Items next to each other with the same group
   * show together under it; items without one show without a heading.
   */
  group?: string | undefined;
}

/** What an item's renderer knows about it. */
export interface CompletionListItemState {
  /** The item is the active option, which Enter or Tab would insert. */
  isActive: boolean;
}

export interface CompletionListProps extends RefProps<HTMLElement>, BaseProps, AriaLabellingProps {
  /** Shows the list. It opens only with items or an empty state to show. */
  isOpen: boolean;
  /** Called when the popover asks to close. */
  onOpenChange?: ((isOpen: boolean) => void) | undefined;
  /**
   * Called when the list comes on screen or leaves it. It shows a frame after `isOpen` asks for it,
   * so an editor inserts an option by key only once this reports `true`.
   */
  onShownChange?: ((isShown: boolean) => void) | undefined;
  /** The element the list opens against, such as the editor's frame or a caret marker it places. */
  anchorRef: RefObject<Element | null>;
  /**
   * The box in the viewport the list opens against instead of the anchor's, such as the caret's
   * in an editor that places no marker; null keeps it where it is.
   */
  getTargetRect?: (() => DOMRect | null) | undefined;
  /**
   * Opens above the anchor when there is more room there. Defaults to `true`; `false` keeps the
   * list below, as tall as the room below allows, so it never covers the line being typed.
   */
  shouldFlip?: boolean | undefined;
  /** The element the list stays inside, such as an editor's stage. Defaults to the document's body. */
  boundaryElement?: Element | null | undefined;
  items: readonly CompletionListItem[];
  /** The active option, which the editor names in `aria-activedescendant`. */
  activeKey: Key | null;
  /** Called when the pointer moves over an option. */
  onActiveKeyChange?: ((key: Key) => void) | undefined;
  /** Called when an option is pressed. */
  onAction: (key: Key) => void;
  /** Draws an option's content instead of its label and description. */
  renderItem?:
    ((item: CompletionListItem, state: CompletionListItemState) => ReactNode) | undefined;
  /** Shown instead of the options while there are none, such as `No people found`. */
  emptyState?: ReactNode;
  /** A line after the options, such as a match count and key hints. */
  footer?: ReactNode;
}

/** Draws a completion's content instead of its label and description. */
type CompletionRenderer = (completion: Completion, state: CompletionListItemState) => ReactNode;

interface ControlCompletionListProps {
  model: CompletionsModel;
  listId: string;
  anchorRef: RefObject<Element | null>;
  renderCompletion?: CompletionRenderer | undefined;
  /** The owning component's slot class for the list's popover. */
  className: string;
  shouldFlip?: boolean | undefined;
}

const hooks = completionListHooks;

/**
 * Whether the list is on screen: a frame after it opens with something to show, so focus-driven
 * scrolling settles first. `onShownChange` hears each change, never the hidden list it mounts as.
 */
function useShownList({
  isOpen,
  items,
  emptyState,
  anchorRef,
  onShownChange,
}: CompletionListProps) {
  const isShown = useFrameFlag(isOpen && (items.length > 0 || emptyState !== undefined), anchorRef);
  const report = useLatest(onShownChange);
  const reported = useRef(false);
  useLayoutEffect(() => {
    if (reported.current === isShown) return;
    reported.current = isShown;
    report.current?.(isShown);
  }, [report, isShown]);
  return isShown;
}

/** Whether the popover may flip above its anchor, and the element it stays inside. */
function toPopoverBounds({ shouldFlip = true, boundaryElement }: CompletionListProps) {
  return boundaryElement ? { shouldFlip, boundaryElement } : { shouldFlip };
}

/** What the list says in place of options, in the popover's own live region. */
function CompletionStatus({ id, children }: { id: string; children: ReactNode }) {
  return (
    <StatusRegion>
      {children === null ? null : (
        <div {...hooks.slot('empty')} id={id}>
          {children}
        </div>
      )}
    </StatusRegion>
  );
}

/**
 * A list of completions for an editor that keeps focus and owns the caret: a listbox in a
 * non-modal popover against an anchor, with the active option's documentation and a footer. It
 * draws options only: the editor moves `activeKey`, names the active option in
 * `aria-activedescendant` and calls `onAction`.
 */
export function CompletionList(props: CompletionListProps) {
  const { onOpenChange, anchorRef, items, activeKey, emptyState, footer } = props;
  const strings = useText(commonStrings, contentStrings, tableStrings);
  const zIndex = useLayerZIndex('dropdown');
  const generatedId = useId();
  const listId = props.id ?? generatedId;
  const isShown = useShownList(props);
  // The editor passes new items as the caret moves, which moves the anchor.
  const shouldUpdatePosition = useFollowAnchor({ anchorRef, isOpen: isShown, target: items });
  useActiveCompletion(listId, activeKey, { isOpen: isShown, anchorRef });
  const isMirrorScroll = useMirrorScrollHold(anchorRef, isShown);
  const documentation = items.find((item) => item.id === activeKey)?.documentation;
  const documentationId = documentation ? `${listId}-documentation` : undefined;
  const { className, ref, ...rest } = props;
  const label = props['aria-labelledby'] ? undefined : (props['aria-label'] ?? strings.suggestions);
  return (
    <>
      <PopoverPresence
        isOpen={isShown}
        triggerRef={anchorRef}
        onClose={() => onOpenChange?.(false)}
        closesOnPress={false}
      />
      <Popover
        {...hooks.root({ className, props: rest })}
        ref={ref}
        isOpen={isShown}
        onOpenChange={(open) => {
          if (open || !isMirrorScroll()) onOpenChange?.(open);
        }}
        isNonModal
        triggerRef={anchorRef}
        {...(props.getTargetRect ? { getTargetRect: props.getTargetRect } : {})}
        placement="bottom start"
        {...toPopoverBounds(props)}
        shouldUpdatePosition={shouldUpdatePosition}
        offset={DEFAULT_POINT_OFFSET}
        style={{ ...triggerWidthProperty, zIndex }}
      >
        {items.length > 0 ? (
          <div
            {...hooks.slot('listbox')}
            id={listId}
            role="listbox"
            aria-label={label}
            aria-labelledby={props['aria-labelledby']}
            aria-describedby={props['aria-describedby']}
            aria-details={props['aria-details']}
          >
            <CompletionOptions
              items={items}
              listId={listId}
              props={props}
              documentationId={documentationId}
            />
          </div>
        ) : null}
        <CompletionStatus id={listId}>{items.length > 0 ? null : emptyState}</CompletionStatus>
        {documentation ? (
          <div
            {...hooks.slot('documentation')}
            id={documentationId}
            onPointerDown={(event) => event.preventDefault()}
          >
            {documentation}
          </div>
        ) : null}
        {footer ? (
          <div {...hooks.slot('footer')} onPointerDown={(event) => event.preventDefault()}>
            {footer}
          </div>
        ) : null}
      </Popover>
    </>
  );
}

/** The list of a text control's completions, drawn from its completions model. */
export function ControlCompletionList({
  model,
  listId,
  anchorRef,
  renderCompletion,
  className,
  shouldFlip,
}: ControlCompletionListProps) {
  // A parent layout update must not restart the position pause while it is being resumed.
  // Every lookup, including a caret move with equal matches, supplies a new options array.
  const items = useMemo(
    () => model.options.map((option, index) => ({ ...option, id: index })),
    [model.options],
  );
  return (
    <CompletionList
      id={listId}
      className={className}
      shouldFlip={shouldFlip}
      isOpen={model.isOpen}
      onOpenChange={(open) => (open ? undefined : model.close())}
      onShownChange={model.setShown}
      anchorRef={anchorRef}
      items={items}
      activeKey={model.activeIndex}
      onActiveKeyChange={(key) => model.setActiveIndex(Number(key))}
      onAction={(key) => {
        const option = model.options[Number(key)];
        if (option) model.apply(option);
      }}
      renderItem={renderCompletion}
    />
  );
}

export type { Completion } from './completion-match.js';
export { matchCompletions, scoreCompletion } from './completion-match.js';
export { getCompletionOptionId } from './completion-option-id.js';
export { isSameSource } from './completion-state.js';
export type { CompletionInputAttributes, TextCompletions } from './text-completions.js';
export { toCompletionInputAttributes, useTextCompletions } from './text-completions.js';
export type { CompletionTrigger } from './trigger-completions.js';
export { createTriggerCompletions } from './trigger-completions.js';
export { useActiveOption } from './use-active-option.js';
export type {
  CompletionAnswer,
  CompletionContext,
  CompletionRange,
  CompletionReason,
  CompletionResult,
  Completions,
  CompletionsModel,
  CompletionSource,
} from './use-completions.js';
export { useCompletions } from './use-completions.js';

'use client';

import { type ReactNode, useContext, useRef } from 'react';
import type {
  AriaLabellingProps,
  OpenStateProps,
  OverlayPositionProps,
} from '../../core/events.js';
import type { BaseProps, RefProps } from '../../core/props.js';
import { useStrings } from '../../core/provider.js';
import { Dialog, DialogTrigger, OverlayTriggerStateContext } from '../../primitives/index.js';
import { useLockedOpenState } from '../../utils/use-locked-open-state.js';
import { useMergedRefs } from '../../utils/use-merged-refs.js';
import { PopoverPanel } from '../popover/popover.js';
import { EmojiPickerBody } from './emoji-picker-body.js';
import { EmojiPickerContext, EmojiPickerDismissContext } from './emoji-picker-context.js';
import { emojiPickerHooks as hooks } from './emoji-picker-hooks.js';
import { EmojiPickerPreview, EmojiPickerSearch } from './emoji-picker-parts.js';
import {
  type EmojiChoiceFilters,
  type EmojiChoiceHandlers,
  type EmojiPickerStateOptions,
  type EmojiSources,
  type SkinToneState,
  useEmojiPickerState,
} from './emoji-picker-state.js';
import { EmojiPickerSkinTones } from './skin-tone-picker.js';

export interface EmojiPickerProps
  extends
    RefProps<HTMLElement>,
    AriaLabellingProps,
    SkinToneState,
    EmojiSources,
    EmojiChoiceHandlers,
    EmojiChoiceFilters,
    Pick<EmojiPickerStateOptions, 'loadEmoji' | 'renderEmoji' | 'virtualized'>,
    BaseProps {
  /** Hide the skin tone choice, for a host that sets the tone elsewhere. */
  hideSkinTones?: boolean | undefined;
  /** Called with the search text as it changes, for a host that fetches custom emoji. */
  onSearchChange?: ((value: string) => void) | undefined;
  /** Focus the search field when the picker mounts. */
  autoFocus?: boolean | undefined;
  /**
   * The picker's parts (`EmojiPickerSearch`, `EmojiPickerBody`, `EmojiPickerPreview`,
   * `EmojiPickerSkinTones`) in a layout of the caller's own, instead of the default one.
   */
  children?: ReactNode;
}

export interface EmojiPickerTriggerProps
  extends Omit<EmojiPickerProps, 'children'>, OpenStateProps {
  /** The button that opens the picker, such as a `Button`. */
  children: ReactNode;
  /**
   * Opens nothing, and closes an open picker for good: re-enabling leaves it closed. Disable the
   * button too, so it reads as unavailable.
   */
  isDisabled?: boolean | undefined;
  /** Where the popover opens against the button. Defaults to `bottom`. */
  placement?: OverlayPositionProps['placement'];
}

/** The search field, the body and a footer with the preview and the skin tones. */
function EmojiPickerLayout({ hideSkinTones }: Pick<EmojiPickerProps, 'hideSkinTones'>) {
  return (
    <>
      <EmojiPickerSearch />
      <EmojiPickerBody />
      <div {...hooks.slot('footer')}>
        <EmojiPickerPreview />
        {hideSkinTones ? null : <EmojiPickerSkinTones />}
      </div>
    </>
  );
}

/**
 * Chooses a standard or custom emoji: search, category tabs, a two-dimensional emoji grid, recently
 * used emoji and a skin tone choice. Data comes in as props and leaves through callbacks.
 */
export function EmojiPicker({
  ref,
  onSelect,
  skinTone,
  defaultSkinTone,
  onSkinToneChange,
  hideSkinTones,
  recentEmoji,
  onRecentEmojiChange,
  customEmoji,
  onSearchChange,
  autoFocus,
  loadEmoji,
  renderEmoji,
  virtualized,
  categories,
  emojiVersion,
  filterEmoji,
  children,
  className,
  ...rest
}: EmojiPickerProps) {
  const strings = useStrings();
  const rootRef = useRef<HTMLElement>(null);
  const rootRefs = useMergedRefs(rootRef, ref);
  const state = useEmojiPickerState({
    onSelect,
    skinTone,
    defaultSkinTone,
    onSkinToneChange,
    recentEmoji,
    onRecentEmojiChange,
    customEmoji,
    onSearchChange,
    autoFocus,
    loadEmoji,
    renderEmoji,
    virtualized,
    categories,
    emojiVersion,
    filterEmoji,
    rootRef,
  });
  return (
    <Dialog
      {...rest}
      ref={rootRefs}
      {...hooks.root({ className, data: { loading: !state.data.emoji && !state.data.failed } })}
      aria-label={rest['aria-label'] ?? strings.emojiPicker}
    >
      <EmojiPickerContext value={state}>
        {children ?? <EmojiPickerLayout hideSkinTones={hideSkinTones} />}
      </EmojiPickerContext>
    </Dialog>
  );
}

/** The trigger's picker, which closes the trigger's own popover when the reader chooses. */
function TriggeredEmojiPicker(props: EmojiPickerProps) {
  const overlay = useContext(OverlayTriggerStateContext);
  return (
    <EmojiPickerDismissContext value={overlay ? () => overlay.close() : null}>
      <EmojiPicker autoFocus {...props} />
    </EmojiPickerDismissContext>
  );
}

/** Opens an `EmojiPicker` in a popover from the button it wraps; choosing an emoji closes it. */
export function EmojiPickerTrigger({
  children,
  isDisabled = false,
  isOpen: openProp,
  defaultOpen,
  onOpenChange,
  placement,
  ...props
}: EmojiPickerTriggerProps) {
  const { isOpen, changeOpen } = useLockedOpenState(
    { isOpen: openProp, defaultOpen, onOpenChange },
    isDisabled,
  );
  return (
    <DialogTrigger isOpen={isOpen} onOpenChange={changeOpen}>
      {children}
      <PopoverPanel {...hooks.slot('popover', { layer: 'dropdown' })} placement={placement}>
        <TriggeredEmojiPicker {...props} />
      </PopoverPanel>
    </DialogTrigger>
  );
}

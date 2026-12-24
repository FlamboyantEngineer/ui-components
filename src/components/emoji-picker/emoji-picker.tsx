'use client';

import { type ReactNode, useContext, useEffect, useRef } from 'react';
import type {
  AriaLabellingProps,
  OpenStateProps,
  OverlayPositionProps,
} from '../../core/events.js';
import type { BaseProps, RefProps } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings, contentStrings } from '../../core/strings/index.js';
import {
  DialogContext,
  DialogTrigger,
  OverlayTriggerStateContext,
  useSlottedContext,
} from '../../primitives/index.js';
import { containsFocus } from '../../utils/composed-focus.js';
import { createListCodec } from '../../utils/json-codec.js';
import { useLockedOpenState } from '../../utils/use-locked-open-state.js';
import { useMergedRefs } from '../../utils/use-merged-refs.js';
import { usePersistedValue } from '../../utils/use-persisted-value.js';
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
   * Keeps the recently used emoji in the provider's storage under this key when the owner does not
   * hold them (`recentEmoji`); without either they last as long as the picker.
   */
  persistKey?: string | undefined;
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

const emojiKeysCodec = createListCodec((value): value is string => typeof value === 'string');

/**
 * The recent emoji: the owner's list, or else the picker's own, kept through the provider's storage
 * under `persistKey` (for the picker's lifetime without one). Either way each choice reports the
 * updated list.
 */
function useRecentEmoji({
  recentEmoji,
  onRecentEmojiChange,
  persistKey,
}: Pick<EmojiPickerProps, 'recentEmoji' | 'onRecentEmojiChange' | 'persistKey'>) {
  const [recent, setRecent] = usePersistedValue<readonly string[]>({
    value: recentEmoji,
    defaultValue: () => [],
    persistKey,
    codec: emojiKeysCodec,
  });
  return {
    recentEmoji: recent,
    onRecentEmojiChange: (next: string[]) => {
      setRecent(next);
      onRecentEmojiChange?.(next);
    },
  };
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
  persistKey,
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
  const strings = useText(commonStrings, contentStrings);
  const rootRef = useRef<HTMLElement>(null);
  const rootRefs = useMergedRefs(rootRef, ref);
  const recent = useRecentEmoji({ recentEmoji, onRecentEmojiChange, persistKey });
  const state = useEmojiPickerState({
    onSelect,
    skinTone,
    defaultSkinTone,
    onSkinToneChange,
    ...recent,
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
  // A plain labelled element, not React Aria's dialog: that one focuses itself on mount, wherever
  // focus was, and takes the id a dialog trigger above it hands its own dialog.
  return (
    <section
      {...rest}
      ref={rootRefs}
      role="dialog"
      tabIndex={-1}
      {...hooks.root({ className, data: { loading: !state.data.emoji && !state.data.failed } })}
      aria-label={
        rest['aria-labelledby'] ? rest['aria-label'] : (rest['aria-label'] ?? strings.emojiPicker)
      }
    >
      <EmojiPickerContext value={state}>
        {children ?? <EmojiPickerLayout hideSkinTones={hideSkinTones} />}
      </EmojiPickerContext>
    </section>
  );
}

/** The trigger's picker, which closes the trigger's own popover when the reader chooses. */
function TriggeredEmojiPicker({ ref: callerRef, ...props }: EmojiPickerProps) {
  const overlay = useContext(OverlayTriggerStateContext);
  // The trigger's own dialog: the id its button controls.
  const trigger = useSlottedContext(DialogContext);
  const rootRef = useRef<HTMLElement>(null);
  const ref = useMergedRefs(rootRef, callerRef);
  // The popover takes focus as it opens: into the search field, or the picker itself without it.
  useEffect(() => {
    const root = rootRef.current;
    if (root && !containsFocus(root)) root.focus();
  }, []);
  return (
    <EmojiPickerDismissContext value={overlay ? () => overlay.close() : null}>
      <EmojiPicker autoFocus id={trigger?.id} {...props} ref={ref} />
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

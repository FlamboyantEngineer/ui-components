'use client';

import { type KeyboardEvent, type ReactNode, type Ref, useLayoutEffect, useRef } from 'react';
import type { AriaLabellingProps } from '../../core/events.js';
import type {
  BaseProps,
  ControlSize,
  Key,
  LoadingState,
  RefProps,
  SelectionValue,
  ValueSelectionMode,
  ValueSelectionModeProps,
} from '../../core/props.js';
import { ComboBox as AriaComboBox } from '../../primitives/index.js';
import { useForwardedRef } from '../../utils/use-forwarded-ref.js';
import { type FieldValidationBehavior, useScopedLock } from '../field/field.js';
import { useChipsLabel } from './combobox-chips.js';
import { ComboboxInputs } from './combobox-frame.js';
import { comboboxHooks as hooks } from './combobox-hooks.js';
import type { ComboboxItem, ComboboxOption } from './combobox-options.js';
import { ComboboxLayout } from './combobox-parts.js';
import { ComboboxEntryText, ComboboxPickedText } from './combobox-picked-text.js';
import {
  type ComboboxChangeDetails,
  type ComboboxInputChangeDetails,
  ComboboxMarksContext,
  type ComboboxOpenChangeDetails,
  useComboboxReasons,
} from './combobox-reasons.js';
import { ComboboxReset, type ComboboxStateValue, useHeldChange } from './combobox-reset.js';
import type { ComboboxLoader } from './combobox-search.js';
import {
  type ComboboxModelOptions,
  useComboboxCollection,
  useComboboxModel,
  useInlineCompletionState,
  useNamedOptions,
} from './combobox-state.js';
import type { ComboboxOptionRenderer } from './combobox-suggestions.js';
import { decodeComboboxValue, useComboboxValues } from './combobox-values.js';

/** `search` leads the field with a search glyph, for a query completed from suggestions. */
export type ComboboxVariant = 'default' | 'search';

/** `single` picks one option; `multiple` picks several, shown as chips. */
export type ComboboxSelectionMode = ValueSelectionMode;

/** The picked option's `id` (or `null`) for a single combobox, the list of ids for a multiple one. */
export type ComboboxValue<M extends ComboboxSelectionMode = 'single'> = SelectionValue<Key, M>;

/** When the list opens: as the reader types, on focus, or only from the keyboard and the button. */
export type ComboboxMenuTrigger = 'input' | 'focus' | 'manual';

export interface ComboboxOptions<M extends ComboboxSelectionMode>
  extends BaseProps, AriaLabellingProps, RefProps<HTMLDivElement> {
  /** Whether the list is open (controlled). */
  isOpen?: boolean | undefined;
  /** Whether the list is open at first, when uncontrolled. */
  defaultOpen?: boolean | undefined;
  /** Called as the list opens or closes, with what opened or closed it. */
  onOpenChange?: ((isOpen: boolean, details: ComboboxOpenChangeDetails) => void) | undefined;
  /** The picked option ids (controlled). */
  value?: ComboboxValue<M> | undefined;
  /** The picked option ids at first, when uncontrolled. */
  defaultValue?: ComboboxValue<M> | undefined;
  /** Called with the picked option ids and why they changed. */
  onChange?: ((value: ComboboxValue<M>, details: ComboboxChangeDetails) => void) | undefined;
  /** The input's text (controlled). */
  inputValue?: string | undefined;
  /** The input's text at first, when uncontrolled. */
  defaultInputValue?: string | undefined;
  /** Called as the input's text changes, with why: typed text, or text the combobox wrote. */
  onInputChange?: ((text: string, details: ComboboxInputChangeDetails) => void) | undefined;
  /** Keeps typed text that names no option instead of reverting it. */
  allowsCustomValue?: boolean | undefined;
  /** When the list opens. Defaults to `input`. */
  menuTrigger?: ComboboxMenuTrigger | undefined;
  /** Opens the list even when no suggestion matches, to say so. Defaults to `true`. */
  allowsEmptyCollection?: boolean | undefined;
  isDisabled?: boolean | undefined;
  isReadOnly?: boolean | undefined;
  /** Marks the input invalid (`aria-invalid`); the combobox draws no message of its own. */
  isInvalid?: boolean | undefined;
  isRequired?: boolean | undefined;
  /**
   * `native` makes a required combobox a native constraint that blocks its form's submit; `aria`
   * only marks it. Defaults to the form's behaviour, else `native`.
   */
  validationBehavior?: FieldValidationBehavior | undefined;
  /** The form name the picked option's id is submitted under. */
  name?: string | undefined;
  /** The id of the native form the submitted value belongs to, wherever the combobox sits. */
  form?: string | undefined;
  placeholder?: string | undefined;
  /** Suggestions the combobox filters itself as the user types. */
  defaultItems?: Iterable<ComboboxItem> | undefined;
  /** Suggestions the caller filters (for example from `onInputChange`, possibly asynchronously). */
  items?: Iterable<ComboboxItem> | undefined;
  /**
   * Options that name chosen ids that arrive from outside and the suggestions do not list now, such
   * as a saved value: the input and the chips show their labels and icons. They are never listed.
   * The combobox remembers the options it picked itself, so earlier search results need none.
   */
  knownOptions?: Iterable<ComboboxOption> | undefined;
  /**
   * What the caller is loading: `loading` while it fetches the suggestions shows a busy indicator and
   * marks the input busy; `loadingMore`, beside `onLoadMore`, ends the list with a loading row.
   */
  loadingState?: LoadingState | undefined;
  /** Defaults to `default`. */
  variant?: ComboboxVariant | undefined;
  /** Field size. Defaults to `md`. */
  size?: ControlSize | undefined;
  /**
   * Renders only the options in view. Defaults to on once the list holds more than 100 options
   * (and stays on); `false` or `true` forces either way.
   */
  virtualized?: boolean | undefined;
  /** Ends the list with an "Add" row for typed text no option has as label; runs with the text. */
  onCreateOption?: ((text: string) => void) | undefined;
  /** Marks the typed text in option labels. */
  highlightMatches?: boolean | undefined;
  /** Keeps the first enabled option highlighted while the list is open, so Enter picks it. */
  autoHighlight?: boolean | undefined;
  /** Completes typed text in the input with the first option that starts with it. */
  completesInline?: boolean | undefined;
  /** Draws each option's content in the list instead of its icon, label and description. */
  renderOption?: ComboboxOptionRenderer | undefined;
  /** Milliseconds after the last keystroke before `loadItems` runs. Defaults to 240. */
  searchDelay?: number | undefined;
  /** Shortest trimmed text that runs `loadItems`; 0 also searches the empty text. Defaults to 1. */
  minSearchLength?: number | undefined;
  /** Shown in the list in place of the provider's `noResults` while nothing is listed. */
  emptyState?: ReactNode;
  /** Controls drawn at the top of the list, above the options, such as filters. */
  listHeader?: ReactNode;
  /** Receives the text input element. */
  inputRef?: Ref<HTMLInputElement> | undefined;
  /** Focuses the input when the combobox mounts. */
  autoFocus?: boolean | undefined;
  /** Compose the input frame and suggestions using ComboboxInput and ComboboxContent. */
  children?: ReactNode;
}

export interface ComboboxCallerPaging {
  loadItems?: undefined;
  searchKey?: undefined;
  /** Called when the end of the list scrolls into view, to load more suggestions. */
  onLoadMore?: (() => void) | undefined;
}

export interface ComboboxManagedPaging {
  /**
   * Searches as the reader types; `items` or `defaultItems` show while the text is too short. It may
   * be a new function on every render: the latest one runs, and only `searchKey` starts a new search.
   */
  loadItems?: ComboboxLoader | undefined;
  /**
   * Names what `loadItems` searches, such as a filter in the list header: a new value searches an
   * open list's text again from its first page.
   */
  searchKey?: Key | undefined;
  onLoadMore?: undefined;
}

/** One choice by default, or multiple chips with `selectionMode="multiple"`. */
export type ComboboxProps<M extends ComboboxSelectionMode = 'single'> = {
  selectionMode?: M | undefined;
} & {
  [Mode in M]: ComboboxOptions<Mode> & ValueSelectionModeProps<Mode>;
}[M] &
  (ComboboxCallerPaging | ComboboxManagedPaging);

/**
 * The props of a combobox of either selection mode, as one type: the value is the ids or one id,
 * as `selectionMode` says. `Combobox` takes the mode-checked `ComboboxProps`; the field builds on
 * this.
 */
export type ComboboxControlProps = {
  /** The owning picker supplies all known labels for the current search source. */
  isSearchScoped?: boolean | undefined;
  selectionMode?: ComboboxSelectionMode | undefined;
} & ComboboxOptions<ComboboxSelectionMode> &
  ComboboxPaging &
  ComboboxEntryProps;

/** What a custom-value field adds: the text it holds as its value, and its Enter key. */
interface ComboboxEntryProps {
  /**
   * The typed text a custom-value field holds, which the input keeps showing whatever React Aria
   * writes; `undefined` leaves the text to the combobox (an option is picked, or no field owns it).
   */
  entryText?: string | undefined;
  /** Called on each key in the input, after the combobox's own handling (which picks on Enter). */
  onInputKeyDown?: ((event: KeyboardEvent<HTMLInputElement>) => void) | undefined;
}

/** Both ways of paging in one type; `ComboboxProps` lets a caller use only one. */
type ComboboxPaging = {
  [Key in keyof (ComboboxCallerPaging & ComboboxManagedPaging)]?:
    NonNullable<(ComboboxCallerPaging | ComboboxManagedPaging)[Key]> | undefined;
};

type ComboboxListProps = Pick<
  ComboboxProps,
  | 'virtualized'
  | 'onCreateOption'
  | 'highlightMatches'
  | 'autoHighlight'
  | 'renderOption'
  | 'listHeader'
>;

/**
 * The props React Aria's `ComboBox` takes as given: all but the suggestions, the open state and
 * the list's own props.
 */
function omitModelProps<P extends ComboboxModelOptions & ComboboxListProps>(props: P) {
  const {
    items,
    defaultItems,
    knownOptions,
    loadItems,
    searchKey,
    isSearchScoped,
    minSearchLength,
    searchDelay,
    onLoadMore,
    isLoadingMore,
    emptyState,
    isOpen,
    defaultOpen,
    onOpenChange,
    onInputChange,
    virtualized,
    onCreateOption,
    highlightMatches,
    autoHighlight,
    renderOption,
    listHeader,
    ...aria
  } = props;
  return aria;
}

/** The props that shape the list of suggestions. */
function pickListProps(props: ComboboxListProps) {
  const { virtualized, onCreateOption, highlightMatches, autoHighlight, renderOption, listHeader } =
    props;
  return { virtualized, onCreateOption, highlightMatches, autoHighlight, renderOption, listHeader };
}

/**
 * The input element, the reasons the combobox reports, its model and collection, the encoded
 * value for React Aria, and the value change React Aria reports, held through a native reset, to `onChange` with its reason; each
 * reported value is remembered with its options.
 */
function useComboboxData({
  inputRef,
  onChange,
  isMultiple,
  model: modelOptions,
  aria,
}: Pick<ComboboxControlProps, 'inputRef' | 'onChange'> & {
  isMultiple: boolean;
  model: ComboboxModelOptions;
  aria: Pick<ComboboxControlProps, 'value' | 'defaultValue' | 'allowsCustomValue'>;
}) {
  const values = useComboboxValues(aria.value, aria.defaultValue);
  const [input, setInput] = useForwardedRef(inputRef);
  const reasons = useComboboxReasons(input);
  const model = useComboboxModel(modelOptions, reasons);
  const { options: remembered, remember } = useNamedOptions(model.flatOptions, {
    ...aria,
    isSearchScoped: modelOptions.isSearchScoped,
  });
  // The last option a single combobox reported as picked.
  const lastPick = useRef<ComboboxStateValue>(null);
  // The memory lasts as long as the refusal it describes: a value the host sets, whether it took
  // the pick or moved elsewhere, makes a later pick of that option a new one.
  useLayoutEffect(() => {
    lastPick.current = null;
  }, [values.value]);
  const reset = useHeldChange(reasons.probeRef, (next) => {
    // Leaving with Tab or a blur commits the highlighted option; when that is the pick just
    // reported and not taken (the host kept its value), the host has already heard it.
    const isRepeat = !isMultiple && next !== null && next === lastPick.current;
    if (isRepeat && reasons.marksRef.current.isLeaving && !aria.allowsCustomValue) return;
    const value = decodeComboboxValue(next);
    remember(value);
    const reason = reasons.readChange(next, !isMultiple);
    lastPick.current = reason === 'select' ? next : null;
    onChange?.(value, { reason });
  });
  const collection = useComboboxCollection(model, modelOptions.knownOptions, remembered);
  return { input, setInput, reasons, model, reset, values, ...collection };
}

/** The list model's loading flags from the caller's `loadingState`. */
function toLoadingFlags(loadingState: LoadingState | undefined) {
  return { isLoading: loadingState === 'loading', isLoadingMore: loadingState === 'loadingMore' };
}

/** A combobox of either selection mode; `Combobox` is its mode-checked face. */
export function ComboboxControl({
  placeholder,
  loadingState,
  variant = 'default',
  size = 'md',
  className,
  allowsEmptyCollection = true,
  completesInline,
  inputRef,
  onChange,
  name,
  children,
  entryText,
  onInputKeyDown,
  ...rest
}: ComboboxControlProps) {
  const { isDisabled, isReadOnly } = useScopedLock(rest);
  const aria = omitModelProps(rest);
  const isMultiple = aria.selectionMode === 'multiple';
  const modelOptions = { ...rest, ...toLoadingFlags(loadingState), isDisabled, isReadOnly };
  const combobox = useComboboxData({ inputRef, onChange, isMultiple, model: modelOptions, aria });
  const { input, setInput, reasons, model, reset, suggestions, known, collection } = combobox;
  const inline = useInlineCompletionState({ completesInline, suggestions });
  const createdRef = useRef<string | null>(null);
  const headersRef = useRef(new Set<HTMLElement>());
  const naming = useChipsLabel({ aria, isEnabled: isMultiple, inputRef: input });
  const data = { variant, size, loading: model.isLoading };
  const parts = {
    field: {
      variant,
      size,
      placeholder,
      isLoading: model.isLoading,
      isEditable: !isDisabled && !isReadOnly,
      chips: isMultiple ? { label: naming, options: model.flatOptions, known } : null,
      completion: inline.field,
      input: { ref: input, setRef: setInput },
      headersRef,
      onKeyDown: onInputKeyDown,
    },
    suggestions: {
      ...pickListProps(rest),
      size,
      items: collection,
      loading: model.loading,
      inputText: model.input.text,
      completion: inline.completion,
      createdRef,
      renderEmpty: model.renderEmpty,
      inputRef: input,
      headersRef,
      isOpen: model.isOpen,
    },
  };
  return (
    <ComboboxMarksContext value={reasons.marksRef}>
      <AriaComboBox<ComboboxItem, ComboboxSelectionMode>
        {...aria}
        {...combobox.values}
        onChange={reset.onChange}
        onSelectionChange={reasons.onSelectionChange}
        name={aria.allowsCustomValue ? name : undefined}
        {...hooks.root({ className, props: aria, data })}
        {...(model.isControlled ? { items: collection } : { defaultItems: collection })}
        defaultFilter={inline.defaultFilter}
        onInputChange={model.input.onInputChange}
        onOpenChange={model.onOpenChange}
        isDisabled={isDisabled}
        isReadOnly={isReadOnly}
        allowsEmptyCollection={allowsEmptyCollection}
      >
        <ComboboxReset {...reset} input={input} isControlled={aria.value !== undefined} />
        <ComboboxPickedText owner={aria} />
        <ComboboxEntryText text={entryText} />
        <ComboboxLayout parts={parts}>{children}</ComboboxLayout>
        <ComboboxInputs name={name} isDisabled={isDisabled} owner={aria} />
      </AriaComboBox>
    </ComboboxMarksContext>
  );
}

/**
 * A text input with a list of suggestions (React Aria `ComboBox`): typed freely when
 * `allowsCustomValue`, or completed from the list; several options may be picked as chips. It is
 * the bare control, named by `aria-label` or `aria-labelledby`; `ComboboxField` gives it a label,
 * validation and the rest of the field base.
 */
export function Combobox<M extends ComboboxSelectionMode = 'single'>(props: ComboboxProps<M>) {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the control reports values in the shape `selectionMode` gives, which is mode M's, so `onChange` only ever receives ComboboxValue<M>
  const control = props as ComboboxControlProps;
  return <ComboboxControl {...control} />;
}

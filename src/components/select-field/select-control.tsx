'use client';

import { createContext, useContext, useMemo, useRef } from 'react';
import { measuredProperty } from '../../core/hooks.js';
import type { Key } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings, contentStrings, fieldStrings } from '../../core/strings/index.js';
import { isFilterableLength } from '../../utils/filterable-list.js';
import { fromCollectionKey } from '../../utils/from-collection-key.js';
import { toCollectionKey } from '../../utils/to-collection-key.js';
import { useLatest } from '../../utils/use-latest.js';
import { useMergedRefs } from '../../utils/use-merged-refs.js';
import { useWidestTextWidth } from '../../utils/use-widest-text-width.js';
import {
  type FieldControlProps,
  FieldFormValue,
  type FieldState,
  toAriaControlProps,
  usePickerEmptyContent,
} from '../field/field.js';
import { SelectChips, SelectRemovedValues } from './select-chips.js';
import { selectFieldHooks as hooks } from './select-field-hooks.js';
import { SelectList, type SelectListProps } from './select-list.js';
import {
  type SelectConfig,
  type SelectKeysValue,
  type SelectModel,
  useSelectActions,
  useSelectModel,
} from './select-model.js';
import { toSelectKeys } from './select-options.js';
import { SelectRoot } from './select-root.js';
import { SelectTrigger } from './select-trigger.js';

export type { SelectConfig, SelectKeysValue } from './select-model.js';

interface SelectControlProps extends SelectConfig {
  control: FieldControlProps;
  state: FieldState<SelectKeysValue>;
  /** The field's label, which names the chips and the clear button. */
  label: string;
  isMultiple: boolean;
  /** A multiple select draws its chips inside the frame, before the trigger. */
  hasChipsInside?: boolean | undefined;
  isMixed?: boolean | undefined;
}

/**
 * The texts a trigger takes its width from in place of its options' labels, for a field that learns
 * its options late and must not change size then.
 */
export const TriggerTextsContext = createContext<readonly string[] | null>(null);

/** The open list's props: its items, how they are drawn, the filter and the search's state. */
function useListProps(
  props: Omit<SelectControlProps, 'control' | 'label'>,
  model: SelectModel,
): Omit<SelectListProps, 'filterText' | 'onFilterTextChange'> {
  const { search } = model;
  const renderEmpty = usePickerEmptyContent(search);
  const isFilterable =
    props.isFilterable ?? (Boolean(search) || isFilterableLength(model.flat.length));
  return {
    items: model.listed,
    popoverProps: props.popoverProps,
    isMultiple: props.isMultiple,
    blockedKeys: model.blockedKeys,
    renderOption: props.renderOption,
    virtualized: props.virtualized,
    optionCount: search ? model.listed.length : model.flat.length,
    isFilterable,
    filtersLocally: !search,
    isLoading: Boolean(search?.isLoading),
    emptyMessage: renderEmpty(),
    more: search?.hasMore ? { isLoading: search.isLoadingMore, onLoadMore: search.loadMore } : null,
    onRetry: search?.hasFailedMore ? search.loadMore : null,
  };
}

/**
 * The trigger's ref (focused after a clear and published to the field), the value label's ref
 * (read for its font), the placeholder, a multiple select's count of its choices and the measured
 * width of the widest text it can show.
 */
function useTrigger(
  control: FieldControlProps,
  props: Omit<SelectControlProps, 'control' | 'label'>,
  model: SelectModel,
) {
  const strings = useText(commonStrings, contentStrings, fieldStrings);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const labelRef = useRef<HTMLSpanElement | null>(null);
  const ref = useMergedRefs(triggerRef, control.ref, props.triggerRef);
  const placeholder = props.placeholder ?? strings.selectPlaceholder;
  const count = model.keys.length;
  const emptyText = model.empty?.label ?? placeholder;
  const { flat } = model;
  const countText = props.isMultiple ? strings.selectedCount(flat.length) : null;
  const fixedTexts = useContext(TriggerTextsContext);
  // Built again only when the options or the texts beside them change.
  const texts = useMemo(
    () => [
      emptyText,
      ...(countText === null ? [] : [countText]),
      ...(fixedTexts ?? flat.map((o) => o.label)),
    ],
    [emptyText, countText, fixedTexts, flat],
  );
  // A stylesheet may draw the chosen option in a font of its own, so a new choice measures again.
  const width = useWidestTextWidth(labelRef, texts, model.single?.id);
  const style = width === null ? undefined : measuredProperty('select-field-label-width', width);
  return {
    ref,
    labelRef,
    placeholder,
    summary:
      props.isMultiple && props.isMixed
        ? placeholder
        : props.isMultiple && count > 0
          ? strings.selectedCount(count)
          : null,
    style,
    focus: () => triggerRef.current?.focus(),
  };
}

/**
 * Removing chips and restoring removed values, as callbacks that keep their identity across renders
 * (they read the latest keys when called), so the chips are not drawn again by a render that
 * changes no choice.
 */
function useValueActions(model: SelectModel, commitKeys: (keys: readonly Key[]) => void) {
  const latest = useLatest({ keys: model.keys, commitKeys });
  return useMemo(
    () => ({
      remove: (removed: Set<Key>) =>
        latest.current.commitKeys(latest.current.keys.filter((key) => !removed.has(key))),
      restore: (key: Key) => latest.current.commitKeys([...latest.current.keys, key]),
    }),
    [latest],
  );
}

/** A multiple select's chips and the committed values its edit removed; nothing for a single one. */
function renderMultipleValues({
  label,
  isMultiple,
  isMixed,
  state,
  model,
  valueActions,
}: {
  label: string;
  isMultiple: boolean;
  isMixed?: boolean | undefined;
  state: FieldState<SelectKeysValue>;
  model: SelectModel;
  valueActions: ReturnType<typeof useValueActions>;
}) {
  if (!isMultiple || isMixed) return { chips: null, removed: null };
  return {
    chips: (
      <SelectChips
        label={label}
        chosen={model.chosen}
        added={model.added}
        isEditable={!state.isReadOnly && !state.isDisabled}
        onRemove={valueActions.remove}
      />
    ),
    removed: (
      <SelectRemovedValues
        removed={model.removed}
        isFull={model.isFull}
        onRestore={valueActions.restore}
      />
    ),
  };
}

/**
 * A select field's control: React Aria's `Select` with the framed trigger, the open list and, for a
 * multiple select, the chips. Every pick, chip removal, clear and restore commits at once.
 */
export function SelectControl({
  control,
  label,
  hasChipsInside = false,
  ...props
}: SelectControlProps) {
  const { state, isMultiple } = props;
  const strings = useText(commonStrings, contentStrings, fieldStrings);
  const model = useSelectModel(props);
  const list = useListProps(props, model);
  const actions = useSelectActions(props, model, list.isFilterable);
  const { ref: triggerRef, labelRef, ...trigger } = useTrigger(control, props, model);
  const submitted = isMultiple ? model.keys : [model.keys[0] ?? ''];
  const { chips, removed } = renderMultipleValues({
    label,
    isMultiple,
    isMixed: props.isMixed,
    state,
    model,
    valueActions: useValueActions(model, actions.commitKeys),
  });
  const select = (
    <SelectRoot
      className={hooks.slotClass('select')}
      style={trigger.style}
      {...toAriaControlProps(control)}
      selectionMode={isMultiple ? 'multiple' : 'single'}
      value={
        isMultiple
          ? model.keys.map(toCollectionKey)
          : model.single
            ? toCollectionKey(model.single.id)
            : null
      }
      onChange={(value) => actions.commitKeys(toSelectKeys(value).map(fromCollectionKey))}
      isOpen={actions.isOpen}
      onOpenChange={actions.changeOpen}
      allowsEmptyCollection
    >
      <SelectTrigger
        ref={triggerRef}
        labelRef={labelRef}
        chosen={model.single}
        previous={model.previous}
        placeholder={trigger.placeholder}
        summary={trigger.summary}
        clearLabel={props.isClearable && state.canClear ? strings.clearValue(label) : null}
        onClear={() => {
          state.clear();
          trigger.focus();
        }}
        onKeyDownCapture={actions.seedFilter}
      />
      <SelectList
        {...list}
        filterText={actions.filterText}
        onFilterTextChange={actions.changeFilter}
      />
    </SelectRoot>
  );
  return (
    <>
      {hasChipsInside ? (
        <div {...hooks.slot('chip-frame')}>
          {chips}
          {select}
        </div>
      ) : (
        select
      )}
      <FieldFormValue
        name={props.name}
        value={submitted.map(String)}
        isDisabled={state.isDisabled}
      />
      {hasChipsInside ? null : chips}
      {removed}
    </>
  );
}

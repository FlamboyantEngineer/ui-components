'use client';

import { type ReactNode, useRef } from 'react';
import { useControllableState } from '../../core/controllable-state.js';
import type { AriaLabellingProps } from '../../core/events.js';
import { PlusGlyph } from '../../core/glyphs.js';
import type { BaseProps, Key, RefProps } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import {
  commonStrings,
  contentStrings,
  queryStrings,
  tableStrings,
} from '../../core/strings/index.js';
import { isFilterableLength } from '../../utils/filterable-list.js';
import { isEmptyNode } from '../../utils/is-empty-node.js';
import { assignOccurrenceKeys, toOccurrenceKey } from '../../utils/stable-keys.js';
import { useCloseWhenLocked } from '../../utils/use-close-when-locked.js';
import { createModuleLoader, useLoadedModule } from '../../utils/use-loaded-module.js';
import { Button } from '../button/button.js';
import { DropdownMenu } from '../dropdown-menu/dropdown-menu.js';
import { FieldScopeContext, useReadOnlyScope, useScopedLock } from '../field/field.js';
import { filterBarHooks as hooks } from './filter-bar-hooks.js';
import { FilterChip, type FilterEditor, UnavailableFilterChip } from './filter-chip.js';
import { createFilterCondition, type FilterCondition, type FilterField } from './filter-model.js';
import { useOpenChip } from './use-open-chip.js';

export interface FilterBarProps extends RefProps<HTMLDivElement>, BaseProps, AriaLabellingProps {
  /** The fields records can be filtered by, in the order the add menu lists them. */
  fields: readonly FilterField[];
  /** The active filters, controlled. */
  value?: readonly FilterCondition[] | undefined;
  /** The filters to start with, uncontrolled. */
  defaultValue?: readonly FilterCondition[] | undefined;
  /** Called with the new filters after each change. */
  onChange?: ((value: FilterCondition[]) => void) | undefined;
  /** A free-text search, such as a `SearchField`, drawn first in the bar. */
  search?: ReactNode;
  /**
   * Shows the filters without letting the reader change them. Defaults to the read-only property panel around it;
   * `false` keeps it usable there.
   */
  isReadOnly?: boolean | undefined;
}

/**
 * Downloaded the first time a reader is about to need the editor (a pointer or focus reaches the
 * bar) or does, so a bar whose filters nobody edits costs only its chips.
 */
const filterEditorLoader = createModuleLoader(
  async () => (await import('./filter-editor.js')).FilterConditionFields,
);

const emptyValue: readonly FilterCondition[] = [];

/**
 * The chips to draw, one per condition, keyed by its field and occurrence; `field` is undefined
 * for a condition whose field the host no longer lists.
 */
function listChips(value: readonly FilterCondition[], fields: readonly FilterField[]) {
  const keyed = assignOccurrenceKeys(value, (condition) => condition.field);
  return keyed.map(({ key, value: condition }, index) => {
    const field = fields.find((candidate) => candidate.id === condition.field);
    return { key, condition, field, index };
  });
}

type FilterChipEntry = ReturnType<typeof listChips>[number];

/** The chips, an editable one for each condition on a known field and an unavailable one else. */
function FilterChipList(props: {
  chips: readonly FilterChipEntry[];
  openKey: string | null;
  lock: ReturnType<typeof useScopedLock>;
  editor: FilterEditor;
  onOpenKeyChange: (key: string | null) => void;
  onChange: (index: number, condition: FilterCondition) => void;
  onRemove: (index: number) => void;
}) {
  const { chips, openKey, onOpenKeyChange, onChange, onRemove } = props;
  const { isDisabled, isReadOnly, isLocked } = props.lock;
  if (chips.length === 0) return null;
  return (
    <ul {...hooks.slot('list')}>
      {chips.map(({ key, condition, field, index }) =>
        field ? (
          <FilterChip
            key={key}
            field={field}
            condition={condition}
            isOpen={openKey === key && !isLocked}
            isDisabled={isDisabled}
            isReadOnly={isReadOnly}
            editor={props.editor}
            onOpenChange={(isOpen) => onOpenKeyChange(isOpen ? key : null)}
            onChange={(next) => onChange(index, next)}
            onRemove={() => onRemove(index)}
          />
        ) : (
          <UnavailableFilterChip
            key={key}
            fieldId={condition.field}
            isDisabled={isDisabled}
            isReadOnly={isReadOnly}
            onRemove={() => onRemove(index)}
          />
        ),
      )}
    </ul>
  );
}

/** The conditions with their chips, and the one whose editor is open: adding one opens its editor. */
function useFilters({
  fields,
  value: controlledValue,
  defaultValue = emptyValue,
  onChange,
}: Pick<FilterBarProps, 'fields' | 'value' | 'defaultValue' | 'onChange'>) {
  const [value, setValue] = useControllableState<readonly FilterCondition[]>(
    controlledValue,
    defaultValue,
    (next) => onChange?.([...next]),
  );
  const { openKey, setOpenKey } = useOpenChip(value);
  const chips = listChips(value, fields);
  const add = (id: Key) => {
    const field = fields.find((candidate) => candidate.id === id);
    if (!field) return;
    const occurrence = value.filter((condition) => condition.field === field.id).length;
    setValue([...value, createFilterCondition(field)]);
    setOpenKey(toOccurrenceKey(field.id, occurrence));
  };
  return { value, setValue, chips, openKey, setOpenKey, add };
}

/**
 * A row of active filters as chips, each reading `Field operator value` and opening its editor in a
 * popover: the operators and the value control follow the field's type. An add menu lists the
 * fields; choosing one adds a filter and opens its editor. Each chip has a remove button, and a
 * clear button removes every filter. A free-text search can lead the row.
 */
export function FilterBar({
  fields,
  value: controlledValue,
  defaultValue,
  onChange,
  search,
  isReadOnly: ownReadOnly,
  className,
  'aria-label': ariaLabel,
  ...rest
}: FilterBarProps) {
  const strings = useText(commonStrings, contentStrings, queryStrings, tableStrings);
  const lock = useScopedLock({ isReadOnly: ownReadOnly });
  const scope = useReadOnlyScope(lock.isReadOnly);
  const filters = useFilters({ fields, value: controlledValue, defaultValue, onChange });
  const { value, setValue, openKey } = filters;
  useCloseWhenLocked(openKey !== null, lock.isLocked, () => filters.setOpenKey(null));
  const editor = useLoadedModule(filterEditorLoader, openKey !== null);
  const addRef = useRef<HTMLButtonElement>(null);
  /** Sets what is left after a removal; focus goes to the add button, which stays. */
  const keep = (next: readonly FilterCondition[]) => {
    setValue(next);
    addRef.current?.focus();
  };
  return (
    <div
      {...rest}
      {...hooks.root({ className, props: rest, data: { ...lock.data, empty: value.length === 0 } })}
      role="group"
      onPointerEnter={() => void editor.load()}
      onFocus={() => void editor.load()}
      aria-label={ariaLabel ?? (rest['aria-labelledby'] ? undefined : strings.filters)}
    >
      <FieldScopeContext value={scope}>
        {isEmptyNode(search) ? null : <div {...hooks.slot('search')}>{search}</div>}
        <FilterChipList
          chips={filters.chips}
          openKey={openKey}
          lock={lock}
          editor={editor}
          onOpenKeyChange={filters.setOpenKey}
          onChange={(index, next) =>
            setValue(value.map((entry, at) => (at === index ? next : entry)))
          }
          onRemove={(index) => keep(value.filter((_, at) => at !== index))}
        />
        <DropdownMenu
          ref={addRef}
          label={strings.addFilter}
          icon={PlusGlyph}
          variant="ghost"
          size="sm"
          isDisabled={lock.isLocked}
          className={hooks.slotClass('add')}
          isFilterable={isFilterableLength(fields.length)}
          items={fields.map((field) => ({ id: field.id, label: field.label }))}
          onAction={filters.add}
        />
        {value.length > 0 ? (
          <Button
            variant="ghost"
            size="sm"
            isDisabled={lock.isLocked}
            className={hooks.slotClass('clear')}
            onPress={() => keep([])}
          >
            {strings.clearAllFilters}
          </Button>
        ) : null}
      </FieldScopeContext>
    </div>
  );
}

export type { FilterOperator } from '../../core/strings/query.js';
export { FilterConditionFields } from './filter-editor.js';
export type {
  FilterMatchOptions,
  FilterRecordValue,
  FilterValueGetter,
} from './filter-matching.js';
export { createFilterMatcher, matchesFilterCondition } from './filter-matching.js';
export type {
  FilterCondition,
  FilterField,
  FilterFieldType,
  FilterOption,
  FilterValue,
} from './filter-model.js';
export { createFilterCondition, isFilterConditionComplete } from './filter-model.js';

'use client';

import { type ReactNode, useRef, useState } from 'react';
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
import { Button } from '../button/button.js';
import { DropdownMenu } from '../dropdown-menu/dropdown-menu.js';
import { useScopedDisabled } from '../field/field.js';
import { filterBarHooks as hooks } from './filter-bar-hooks.js';
import { FilterChip, UnavailableFilterChip } from './filter-chip.js';
import { createFilterCondition, type FilterCondition, type FilterField } from './filter-model.js';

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
}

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
  isDisabled: boolean;
  onOpenKeyChange: (key: string | null) => void;
  onChange: (index: number, condition: FilterCondition) => void;
  onRemove: (index: number) => void;
}) {
  const { chips, openKey, isDisabled, onOpenKeyChange, onChange, onRemove } = props;
  if (chips.length === 0) return null;
  return (
    <ul {...hooks.slot('list')}>
      {chips.map(({ key, condition, field, index }) =>
        field ? (
          <FilterChip
            key={key}
            field={field}
            condition={condition}
            isOpen={openKey === key && !isDisabled}
            isDisabled={isDisabled}
            onOpenChange={(isOpen) => onOpenKeyChange(isOpen ? key : null)}
            onChange={(next) => onChange(index, next)}
            onRemove={() => onRemove(index)}
          />
        ) : (
          <UnavailableFilterChip
            key={key}
            fieldId={condition.field}
            isDisabled={isDisabled}
            onRemove={() => onRemove(index)}
          />
        ),
      )}
    </ul>
  );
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
  defaultValue = emptyValue,
  onChange,
  search,
  className,
  'aria-label': ariaLabel,
  ...rest
}: FilterBarProps) {
  const strings = useText(commonStrings, contentStrings, queryStrings, tableStrings);
  const isDisabled = useScopedDisabled(false);
  const [value, setValue] = useControllableState<readonly FilterCondition[]>(
    controlledValue,
    defaultValue,
    (next) => onChange?.([...next]),
  );
  const [openKey, setOpenKey] = useState<string | null>(null);
  const addRef = useRef<HTMLButtonElement>(null);
  const add = (id: Key) => {
    const field = fields.find((candidate) => candidate.id === id);
    if (!field) return;
    const occurrence = value.filter((condition) => condition.field === field.id).length;
    setValue([...value, createFilterCondition(field)]);
    setOpenKey(toOccurrenceKey(field.id, occurrence));
  };
  /** Sets what is left after a removal; focus goes to the add button, which stays. */
  const keep = (next: readonly FilterCondition[]) => {
    setValue(next);
    addRef.current?.focus();
  };
  const chips = listChips(value, fields);
  // The open chip's condition left: a chip that takes its key later opens only when asked.
  if (openKey !== null && !chips.some((chip) => chip.key === openKey)) setOpenKey(null);

  return (
    <div
      {...rest}
      {...hooks.root({
        className,
        props: rest,
        data: { empty: value.length === 0, disabled: isDisabled },
      })}
      role="group"
      aria-label={ariaLabel ?? (rest['aria-labelledby'] ? undefined : strings.filters)}
    >
      {isEmptyNode(search) ? null : <div {...hooks.slot('search')}>{search}</div>}
      <FilterChipList
        chips={chips}
        openKey={openKey}
        isDisabled={isDisabled}
        onOpenKeyChange={setOpenKey}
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
        isDisabled={isDisabled}
        className={hooks.slotClass('add')}
        isFilterable={isFilterableLength(fields.length)}
        items={fields.map((field) => ({ id: field.id, label: field.label }))}
        onAction={add}
      />
      {value.length > 0 ? (
        <Button
          variant="ghost"
          size="sm"
          isDisabled={isDisabled}
          className={hooks.slotClass('clear')}
          onPress={() => keep([])}
        >
          {strings.clearAllFilters}
        </Button>
      ) : null}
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

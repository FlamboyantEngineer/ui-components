'use client';

import { CloseGlyph } from '../../core/glyphs.js';
import { useText } from '../../core/provider.js';
import { commonStrings, queryStrings, tableStrings } from '../../core/strings/index.js';
import { StatusRegion } from '../../utils/status-region.js';
import type { LoadedModule } from '../../utils/use-loaded-module.js';
import { Button } from '../button/button.js';
import { PickerLoadFailed } from '../field/field.js';
import { Popover, PopoverTrigger } from '../popover/popover.js';
import { filterBarHooks as hooks } from './filter-bar-hooks.js';
import type { FilterConditionFields } from './filter-editor.js';
import { joinFilterConditionText, useFilterConditionText } from './filter-format.js';
import {
  type FilterCondition,
  type FilterField,
  isFilterConditionComplete,
} from './filter-model.js';

/** The condition editor, with its date, number and people fields, downloaded apart from the bar. */
export type FilterEditor = LoadedModule<typeof FilterConditionFields>;

interface FilterChipProps {
  field: FilterField;
  condition: FilterCondition;
  isOpen: boolean;
  isDisabled: boolean;
  /** Shows the filter without its editor and remove button. */
  isReadOnly: boolean;
  editor: FilterEditor;
  onOpenChange: (isOpen: boolean) => void;
  onChange: (condition: FilterCondition) => void;
  onRemove: () => void;
}

/**
 * One active filter: a button reading the field, operator and value that opens the condition's
 * editor in a popover, once the editor is downloaded, and a button that removes the filter.
 */
export function FilterChip({
  field,
  condition,
  isOpen,
  isDisabled,
  isReadOnly,
  editor,
  onOpenChange,
  ...actions
}: FilterChipProps) {
  const strings = useText(commonStrings, queryStrings, tableStrings);
  const text = useFilterConditionText()(condition, field);
  const { module: Fields } = editor;
  const isIncomplete = !isFilterConditionComplete(condition, field);
  return (
    <li {...hooks.slot('chip', { field: field.id, incomplete: isIncomplete, open: isOpen })}>
      <PopoverTrigger
        isOpen={isOpen && (Fields !== null || editor.hasFailed)}
        onOpenChange={onOpenChange}
      >
        <Button
          variant="secondary"
          size="sm"
          isDisabled={isDisabled || isReadOnly}
          // A read-only filter can still be reached and read.
          focusableWhenDisabled={!isDisabled}
          className={hooks.slotClass('chip-button')}
        >
          <span {...hooks.slot('chip-field')}>{text.field}</span>{' '}
          <span {...hooks.slot('chip-operator')}>{text.operator}</span>
          {text.value ? (
            <>
              {' '}
              <span {...hooks.slot('chip-value')}>{text.value}</span>
            </>
          ) : null}
        </Button>
        <Popover title={field.label} placement="bottom start" className={hooks.slotClass('editor')}>
          {Fields ? (
            <Fields
              field={field}
              condition={condition}
              onChange={actions.onChange}
              labelLayout="label-control"
              // oxlint-disable-next-line typescript/unbound-method -- slotClass is a closure from createHooks, so it needs no `this`.
              slotClass={hooks.slotClass}
            />
          ) : null}
          <StatusRegion>
            {Fields ? null : <PickerLoadFailed onRetry={() => void editor.load()} />}
          </StatusRegion>
        </Popover>
      </PopoverTrigger>
      {isReadOnly ? null : (
        <Button
          icon={CloseGlyph}
          size="sm"
          isDisabled={isDisabled}
          label={strings.removeFilter(joinFilterConditionText(text))}
          className={hooks.slotClass('chip-remove')}
          onPress={actions.onRemove}
        />
      )}
    </li>
  );
}

/**
 * A filter whose field the host no longer lists: it cannot be edited, but it still filters, so it
 * stays in view, reading that the field is unavailable, with its remove button.
 */
export function UnavailableFilterChip({
  fieldId,
  isDisabled,
  isReadOnly,
  onRemove,
}: {
  fieldId: string;
  isDisabled: boolean;
  isReadOnly: boolean;
  onRemove: () => void;
}) {
  const strings = useText(commonStrings, queryStrings, tableStrings);
  const text = strings.conditionFieldUnavailable(fieldId);
  return (
    <li {...hooks.slot('chip', { field: fieldId, unavailable: true })}>
      <span {...hooks.slot('chip-field')}>{text}</span>
      {isReadOnly ? null : (
        <Button
          icon={CloseGlyph}
          size="sm"
          isDisabled={isDisabled}
          label={strings.removeFilter(text)}
          className={hooks.slotClass('chip-remove')}
          onPress={onRemove}
        />
      )}
    </li>
  );
}

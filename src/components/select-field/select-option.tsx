'use client';

import type { ReactNode } from 'react';
import { CheckGlyph, MinusGlyph } from '../../core/glyphs.js';
import type { Key, SelectableState } from '../../core/props.js';
import { Glyph, useText } from '../../core/provider.js';
import { fieldStrings } from '../../core/strings/index.js';
import { Text } from '../../primitives/index.js';
import { toCollectionKey, toSectionKey } from '../../utils/to-collection-key.js';
import { PickerItems, PickerOptionRow } from '../field/field.js';
import { selectFieldHooks as hooks } from './select-field-hooks.js';
import type { SelectFieldItem, SelectFieldOption } from './select-options.js';

/** Draws an option's content in the list instead of its icon, label and description. */
export type SelectFieldOptionRenderer = (
  option: SelectFieldOption,
  state: SelectableState,
) => ReactNode;

/** How every option of the list is drawn. */
export interface SelectOptionsDisplay {
  isMultiple: boolean;
  /** Options that cannot be picked now, beside those disabled themselves. */
  blockedKeys: ReadonlySet<Key>;
  renderOption?: SelectFieldOptionRenderer | undefined;
}

function OptionRow({
  id,
  option,
  display,
}: {
  /** The option's collection key. */
  id: string;
  option: SelectFieldOption;
  display: SelectOptionsDisplay;
}) {
  const { isMultiple, blockedKeys, renderOption } = display;
  const strings = useText(fieldStrings);
  return (
    <PickerOptionRow
      id={id}
      option={option}
      hooks={hooks}
      isDisabled={option.isDisabled || blockedKeys.has(option.id)}
      hasIndicator={!isMultiple}
      renderLead={
        isMultiple
          ? (state) => (
              <>
                <span
                  {...hooks.slot('option-check', {
                    indeterminate: !state.isSelected && option.isIndeterminate,
                  })}
                  aria-hidden="true"
                >
                  {state.isSelected ? (
                    <Glyph icon={CheckGlyph} />
                  ) : option.isIndeterminate ? (
                    <Glyph icon={MinusGlyph} />
                  ) : null}
                </span>
                <Text slot="description" hidden>
                  {!state.isSelected && option.isIndeterminate
                    ? strings.selectOptionIndeterminate
                    : null}
                </Text>
              </>
            )
          : undefined
      }
      renderOption={renderOption ? (state) => renderOption(option, state) : undefined}
    />
  );
}

/**
 * The rows of a select's list. Each row carries its collection key as `id`, which also keys it, and
 * the whole list is skipped while its items and display stay the same.
 */
export function SelectListItems({
  items,
  display,
}: {
  items: readonly SelectFieldItem[];
  display: SelectOptionsDisplay;
}) {
  return (
    <PickerItems
      items={items}
      hooks={hooks}
      toSectionKey={toSectionKey}
      renderRow={(option: SelectFieldOption) => (
        <OptionRow id={toCollectionKey(option.id)} option={option} display={display} />
      )}
      dependencies={[display.isMultiple, display.blockedKeys, display.renderOption]}
    />
  );
}

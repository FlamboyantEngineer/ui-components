'use client';

import type { Ref } from 'react';
import type { OpenStateProps } from '../../core/events.js';
import type { BaseProps } from '../../core/props.js';
import {
  Field,
  type FieldInputProps,
  type FieldTextInputProps,
  useFieldControl,
} from '../field/field.js';
import type { TreeItemData } from '../tree/tree.js';
import type { SelectFieldSelectionMode, SelectFieldValue } from './select-field.js';
import { selectFieldHooks as hooks } from './select-field-hooks.js';
import { isNoSelection } from './select-options.js';
import { TreeSelectControl } from './tree-select-control.js';

/** How a chosen node reads: its own label, or its path from the top level. */
export type SelectFieldValueDisplay = 'label' | 'path';

export interface SelectTreeFieldProps<
  T extends TreeItemData,
  M extends SelectFieldSelectionMode = 'single',
>
  extends
    FieldInputProps<SelectFieldValue<M>>,
    OpenStateProps,
    /** `placeholder` is the trigger's text while nothing is chosen; it defaults to `selectPlaceholder`. */
    Pick<FieldTextInputProps, 'placeholder'> {
  mode: 'tree';
  /** The top-level nodes. Each node's `id` must be unique in the whole hierarchy. */
  items: readonly T[];
  /** Plain text for a node: its label, its accessible name and the text the search matches. */
  getTextValue: (item: T) => string;
  /** Children of a node. Defaults to its `children` property. */
  getChildren?: ((item: T) => readonly T[] | undefined) | undefined;
  /** Whether a node without loaded children has some, so expanding it loads them. */
  hasChildItems?: ((item: T) => boolean) | undefined;
  /** Loads the children of an expanded node that has some but none loaded (see `Tree`). */
  // oxlint-disable-next-line quality/no-unknown-returns -- the field awaits a returned promise for its loading state and reads nothing from it; any function the host has fits
  onLoadChildren?: ((item: T) => unknown) | undefined;
  /** `single` (the default) or `multiple`, which draws a checkbox in each row and chosen chips. */
  selectionMode?: M | undefined;
  /**
   * With multiple choice, choosing a node chooses its loaded descendants, a node is chosen exactly
   * when all its children are, and each chosen branch shows as one chip. Defaults to true.
   */
  selectionPropagation?: boolean | undefined;
  /**
   * Lets a branch be chosen: the first press on a closed branch opens it and a press on an open
   * one chooses it. By default a press on a branch only opens or closes it, and only leaves are
   * chosen.
   */
  selectableBranches?: boolean | undefined;
  /** How chosen nodes read in the trigger and the chips. Defaults to `label`. */
  valueDisplay?: SelectFieldValueDisplay | undefined;
  /** Draws a button after the trigger that clears the value in one press. */
  isClearable?: boolean | undefined;
  /** The form name the chosen ids are submitted under, one entry each. */
  name?: string | undefined;
  /** Receives the trigger button, the field's focusable control, while it is on the page. */
  triggerRef?: Ref<HTMLButtonElement> | undefined;
  /** Attributes and hook classes for the portalled popover, independent of the field. */
  popoverProps?: BaseProps | undefined;
  /**
   * Renders only the rows in view. Defaults to on once the tree holds more than 100 nodes (and
   * stays on while the list is open); `false` or `true` forces either way.
   */
  virtualized?: boolean | undefined;
}

/**
 * A field that chooses one node or several from a hierarchy: its trigger opens a popover with a
 * search and a `Tree` (filtered with the matches' ancestors, lazily loaded branches, checkboxes that
 * cascade for multiple choice), and shows the chosen node by label or path, or the chosen nodes as
 * removable chips. It has the field base's label, validation, dirty state, restore, undo and menu.
 */
export function SelectTreeField<
  T extends TreeItemData,
  M extends SelectFieldSelectionMode = 'single',
>(props: SelectTreeFieldProps<T, M>) {
  const isMultiple = props.selectionMode === 'multiple';
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- SelectFieldValue<M> is a key array when M is 'multiple' and a key or null otherwise, as isMultiple says.
  const empty = (isMultiple ? [] : null) as SelectFieldValue<M>;
  const { state, field, rest } = useFieldControl<SelectFieldValue<M>, SelectTreeFieldProps<T, M>>(
    props,
    { initialValue: empty, emptyValue: empty, isEmpty: (value) => isNoSelection(value, true) },
  );
  const { mode, selectionMode = 'single', valueDisplay = 'label', ...config } = rest;
  return (
    <Field
      {...field}
      {...hooks.root({
        className: field.className,
        props: field,
        data: { mode, selectionMode, valueDisplay },
      })}
      state={state}
    >
      {(control) => (
        <TreeSelectControl
          {...config}
          control={control}
          state={state}
          label={field.label}
          isMultiple={isMultiple}
          valueDisplay={valueDisplay}
        />
      )}
    </Field>
  );
}

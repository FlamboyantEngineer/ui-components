'use client';

// A tag's row in the collection: React Aria's `Tag`, without its subscription to the interaction
// modality, so a switch between keyboard and pointer renders no tag.

import {
  createContext,
  type FocusEvent,
  type KeyboardEvent,
  type ReactNode,
  type Ref,
  type RefObject,
  useContext,
  useState,
} from 'react';
import { pickDataAttributes } from '../../core/hooks.js';
import type { BaseProps, Key, RefProps } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { fieldStrings } from '../../core/strings/index.js';
import {
  ButtonContext,
  CollectionRendererContext,
  createLeafComponent,
  DefaultCollectionRenderer,
  FieldInputContext,
  getInteractionModality,
  ItemNode,
  type ListState,
  ListStateContext,
  mergeProps,
  type Node as CollectionNode,
  Provider,
  SelectableCollectionContext,
  SelectionIndicatorContext,
  useDescription,
  useFocusable,
  useFocusRing,
  useGridListItem,
  useHover,
  useKeyboard,
  useObjectRef,
} from '../../primitives/index.js';
import { isElement } from '../../utils/is-element.js';
import { getOwnerWindow } from '../../utils/owner-window.js';
import { requireDefined } from '../../utils/require-defined.js';
import { tagGroupHooks } from './tag-group-hooks.js';

/** What a tag row tells its content. */
interface TagRowState {
  /** The group removes tags and this one is enabled: it shows its remove button. */
  isRemovable: boolean;
  /** The row's id, which names the remove button together with the button's own name. */
  rowId: string;
  /** The tag's key in the collection. */
  itemKey: Key;
}

interface TagRowProps extends Omit<BaseProps, 'id'>, RefProps<HTMLDivElement> {
  /** The tag's key in the collection. */
  id?: Key | undefined;
  /** The tag's name. */
  textValue?: string | undefined;
  /** Leaves the tag out of the keyboard path and of removal. */
  isDisabled?: boolean | undefined;
  /** The row's content, from its state. */
  children: (state: TagRowState) => ReactNode;
}

/** The group's removal: called with the React Aria keys to remove. */
export const TagRemoveContext = createContext<((keys: Set<Key>) => void) | null>(null);

/**
 * Whether the reader uses keys, so the focused row describes Delete and Backspace: the keyboard, or
 * a screen reader's virtual cursor on a device without touch. React Aria's `useTag` subscribes every
 * tag to the modality for this; the row reads it when it takes focus.
 */
function usesKeys(row: Element): boolean {
  const modality = getInteractionModality();
  if (modality === 'virtual') return !('ontouchstart' in getOwnerWindow(row));
  return modality === 'keyboard';
}

/** Whether a key pressed at `target` is the tag's: on its row or its remove button, no other control. */
function isTagKey(row: Element, target: EventTarget): boolean {
  if (target === row) return true;
  const button = isElement(target) ? target.closest(`.${tagGroupHooks.slotClass('remove')}`) : null;
  return button?.closest('[role="row"]') === row;
}

/**
 * Delete and Backspace on the tag or its remove button remove the focused tag, or every selected tag when it
 * is selected.
 */
function useRemoveKeys(state: ListState<unknown>, itemKey: Key, isDisabled: boolean) {
  const onRemove = useContext(TagRemoveContext);
  const remove = () => {
    const manager = state.selectionManager;
    onRemove?.(manager.isSelected(itemKey) ? new Set(manager.selectedKeys) : new Set([itemKey]));
  };
  const { keyboardProps } = useKeyboard({
    isDisabled,
    shortcuts: { Delete: remove, Backspace: remove },
    allowRepeats: true,
  });
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (onRemove && isTagKey(event.currentTarget, event.target)) keyboardProps.onKeyDown?.(event);
  };
  return { onKeyDown, allowsRemoving: onRemove !== null };
}

/**
 * The row's description while the keyboard holds focus on the row itself: the provider's
 * `removeTagDescription`. Set when the row takes focus, so only the focused row renders for it.
 */
function useRemoveDescription(allowsRemoving: boolean) {
  const strings = useText(fieldStrings);
  const [isDescribed, setDescribed] = useState(false);
  const description = useDescription(
    allowsRemoving && isDescribed ? strings.removeTagDescription : undefined,
  );
  const onFocus = (event: FocusEvent<HTMLElement>) =>
    setDescribed(event.target === event.currentTarget && usesKeys(event.currentTarget));
  const onBlur = (event: FocusEvent<HTMLElement>) => {
    if (event.target === event.currentTarget) setDescribed(false);
  };
  return { 'aria-describedby': description['aria-describedby'], onFocus, onBlur };
}

type RowStates = ReturnType<typeof useGridListItem>;

/** The row's data attributes, as React Aria's `Tag` publishes them. */
function rowData(
  states: Omit<RowStates, 'rowProps' | 'gridCellProps' | 'descriptionProps'>,
  more: { isHovered: boolean; isFocusVisible: boolean; allowsRemoving: boolean; mode: string },
) {
  return {
    'data-selected': states.isSelected || undefined,
    'data-disabled': states.isDisabled || undefined,
    'data-hovered': more.isHovered || undefined,
    'data-focused': states.isFocused || undefined,
    'data-focus-visible': more.isFocusVisible || undefined,
    'data-pressed': states.isPressed || undefined,
    'data-allows-removing': more.allowsRemoving || undefined,
    'data-selection-mode': more.mode === 'none' ? undefined : more.mode,
  };
}

/** The row's own props: its keys, focus, hover, tab stop, description and data attributes. */
function useTagRow(
  props: TagRowProps,
  ref: RefObject<HTMLDivElement | null>,
  item: CollectionNode<unknown>,
) {
  const state = requireDefined(useContext(ListStateContext));
  const manager = state.selectionManager;
  const { focusProps, isFocusVisible } = useFocusRing({ within: false });
  const {
    rowProps,
    gridCellProps,
    descriptionProps: _,
    ...states
  } = useGridListItem({ node: item }, state, ref);
  const isDisabled = state.disabledKeys.has(item.key) || props.isDisabled === true;
  const { onKeyDown, allowsRemoving } = useRemoveKeys(state, item.key, isDisabled);
  const describedBy = useRemoveDescription(allowsRemoving);
  const { focusableProps } = useFocusable({ isDisabled }, ref);
  const { hoverProps, isHovered } = useHover({
    isDisabled: !states.allowsSelection && !states.hasAction,
  });
  const tabIndex = !isDisabled && (states.isFocused || manager.focusedKey === null) ? 0 : -1;
  const data = { isHovered, isFocusVisible, allowsRemoving, mode: manager.selectionMode };
  return {
    rowProps: {
      ...mergeProps(
        pickDataAttributes(props),
        focusableProps,
        rowProps,
        { tabIndex },
        describedBy,
        { onKeyDown },
        focusProps,
        hoverProps,
      ),
      ...rowData(states, data),
    },
    gridCellProps,
    isSelected: states.isSelected,
    content: {
      isRemovable: allowsRemoving && !isDisabled,
      rowId: String(rowProps.id),
      itemKey: item.key,
    },
  };
}

/**
 * One tag in a `TagList`: React Aria's `Tag` with the same row, cell, keys and data attributes. Its
 * content is a function of the row's state, and it provides no button slot: the content draws the
 * remove button itself.
 */
export const TagRow = createLeafComponent(
  ItemNode,
  (props: TagRowProps, forwardedRef: Ref<HTMLDivElement>, item: CollectionNode<unknown>) => {
    const ref = useObjectRef(forwardedRef);
    const row = useTagRow(props, ref, item);
    return (
      <div ref={ref} {...row.rowProps} className={props.className}>
        {/* eslint-disable-next-line ui/no-static-inline-style -- React Aria's Tag draws its cell the same way: the cell carries the grid role and takes no part in the tag's layout. */}
        <div {...row.gridCellProps} style={{ display: 'contents' }}>
          <Provider
            values={[
              [ButtonContext, null],
              [CollectionRendererContext, DefaultCollectionRenderer],
              // A list, grid or text field inside the tag is its own, not a part of this group.
              [ListStateContext, null],
              [SelectableCollectionContext, null],
              [FieldInputContext, null],
              [SelectionIndicatorContext, { isSelected: row.isSelected }],
            ]}
          >
            {props.children(row.content)}
          </Provider>
        </div>
      </div>
    );
  },
);

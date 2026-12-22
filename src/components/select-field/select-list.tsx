'use client';

import { type FocusEvent, type ReactNode, useContext, useMemo } from 'react';
import type { BaseProps } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings, fieldStrings } from '../../core/strings/index.js';
import {
  Autocomplete,
  type AutocompleteProps,
  Input,
  ListBox,
  ListBoxLoadMoreItem,
  ListLayout,
  OverlayTriggerStateContext,
  Popover,
  SearchField,
  useFilter,
  useIsHidden,
  Virtualizer,
} from '../../primitives/index.js';
import { isComposingKey, leaveComposingSearchKeys } from '../../utils/is-composing-key.js';
import { DEFAULT_DROPDOWN_OFFSET, DEFAULT_OVERLAY_GUTTER } from '../../utils/overlay-defaults.js';
import { toCollectionKey } from '../../utils/to-collection-key.js';
import { useHighlightKeptInView } from '../../utils/use-highlight-kept-in-view.js';
import { Button } from '../button/button.js';
import {
  flattenPickerItems,
  pickerListLayout,
  usePickerPopoverStyle,
  usePickerVirtualized,
} from '../field/field.js';
import { PopoverPresence } from '../popover/popover.js';
import { selectFieldHooks as hooks } from './select-field-hooks.js';
import { SelectListItems, type SelectOptionsDisplay } from './select-option.js';
import type { SelectFieldItem } from './select-options.js';

/** The next page of a search's results, loaded when the end of the list scrolls into view. */
interface SelectListMore {
  isLoading: boolean;
  onLoadMore: () => void;
}

export interface SelectListProps extends SelectOptionsDisplay {
  popoverProps?: BaseProps | undefined;
  /** The options and groups, in display order. */
  items: readonly SelectFieldItem[];
  /** Draws a filter input above the options. */
  isFilterable: boolean;
  /** Filters the options by the filter text; off when a search already chose them. */
  filtersLocally: boolean;
  filterText: string;
  onFilterTextChange: (text: string) => void;
  /** A search is running: a status line says so above the options it replaces. */
  isLoading: boolean;
  /** Shown when no option is listed. */
  emptyMessage: ReactNode;
  /** Renders only the options in view, or by itself for a long list. */
  virtualized: boolean | undefined;
  /** How many options the list has before its own filter. */
  optionCount: number;
  /** Ends the list with a row that loads the next page; `null` when there is none. */
  more: SelectListMore | null;
  /** Asks again for the next page, which failed; `null` while no page failed. */
  onRetry: (() => void) | null;
}

/** Starts typing after the filter text a key on the closed trigger seeded, not over it. */
function moveCaretToEnd(event: FocusEvent<HTMLInputElement>) {
  const { length } = event.currentTarget.value;
  event.currentTarget.setSelectionRange(length, length);
}

function OptionList(props: SelectListProps & { isVirtualized: boolean }) {
  const strings = useText(commonStrings, fieldStrings);
  const { items, more, emptyMessage, isMultiple, blockedKeys, renderOption } = props;
  const display = { isMultiple, blockedKeys, renderOption };
  const ref = useHighlightKeptInView(props.isVirtualized);
  const list = (
    <ListBox
      ref={ref}
      {...hooks.slot('listbox', { virtualized: props.isVirtualized })}
      // Bulk edits require a fresh press on the option, not the trigger's opening release.
      shouldSelectOnPressUp={!isMultiple}
      renderEmptyState={() => <span {...hooks.slot('empty')}>{emptyMessage}</span>}
    >
      <SelectListItems items={items} display={display} />
      {more ? (
        <ListBoxLoadMoreItem
          className={hooks.slotClass('load-more')}
          isLoading={more.isLoading}
          onLoadMore={more.onLoadMore}
        >
          {strings.loading}
        </ListBoxLoadMoreItem>
      ) : null}
    </ListBox>
  );
  if (!props.isVirtualized) return list;
  return (
    <Virtualizer layout={ListLayout} layoutOptions={pickerListLayout}>
      {list}
    </Virtualizer>
  );
}

/**
 * The open list of a select field: a popover on the `dropdown` layer holding the options and
 * groups, led by a filter input when the list is filterable. Focus stays in the filter while the
 * arrow keys move through the options. Where the select only builds its collection, the list is
 * its options alone, without the popover, the filter or the virtualizer around them.
 */
export function SelectList(props: SelectListProps) {
  return useIsHidden() ? (
    <OptionList {...props} isVirtualized={false} />
  ) : (
    <SelectPopover {...props} />
  );
}

/** Tests an option's label and plain-text description against the filter text. */
function useOptionFilter(
  items: readonly SelectFieldItem[],
): NonNullable<AutocompleteProps<object>['filter']> {
  const { contains } = useFilter({ sensitivity: 'base' });
  const descriptions = useMemo(
    () =>
      new Map(
        flattenPickerItems(items).map((option) => [toCollectionKey(option.id), option.description]),
      ),
    [items],
  );
  return (text, query, node) => {
    const description = descriptions.get(String(node.key));
    return (
      contains(text, query) || (typeof description === 'string' && contains(description, query))
    );
  };
}

function SelectPopover(props: SelectListProps) {
  const strings = useText(commonStrings, fieldStrings);
  const state = useContext(OverlayTriggerStateContext);
  const style = usePickerPopoverStyle();
  const isVirtualized = usePickerVirtualized(props.virtualized, {
    count: props.optionCount,
    isOpen: Boolean(state?.isOpen),
    isPaged: props.more !== null,
  });
  const filter = useOptionFilter(props.items);
  return (
    <>
      <PopoverPresence />
      <Popover
        {...props.popoverProps}
        {...hooks.slot('popover', { layer: 'dropdown' }, props.popoverProps?.className)}
        offset={DEFAULT_DROPDOWN_OFFSET}
        containerPadding={DEFAULT_OVERLAY_GUTTER}
        style={style}
      >
        {props.isLoading && props.items.length > 0 ? (
          <div {...hooks.slot('loading')} role="status">
            {strings.loading}
          </div>
        ) : null}
        {props.isFilterable ? (
          <Autocomplete
            inputValue={props.filterText}
            onInputChange={props.onFilterTextChange}
            filter={props.filtersLocally ? filter : undefined}
          >
            <SearchField {...hooks.slot('search')} aria-label={strings.search} autoFocus>
              <Input
                {...hooks.slot('search-input')}
                onFocus={moveCaretToEnd}
                onKeyDownCapture={(event) => {
                  leaveComposingSearchKeys(event);
                  if (
                    event.key !== 'Escape' ||
                    event.defaultPrevented ||
                    isComposingKey(event.nativeEvent) ||
                    !state
                  )
                    return;
                  event.preventDefault();
                  event.stopPropagation();
                  state.close();
                }}
              />
            </SearchField>
            <OptionList {...props} isVirtualized={isVirtualized} />
          </Autocomplete>
        ) : (
          <OptionList {...props} isVirtualized={isVirtualized} />
        )}
        {props.onRetry ? (
          <div {...hooks.slot('load-failed')}>
            <span role="status">{strings.searchFailed}</span>
            <Button size="sm" variant="ghost" onPress={props.onRetry}>
              {strings.retry}
            </Button>
          </div>
        ) : null}
      </Popover>
    </>
  );
}

'use client';

import { type FocusEvent, type ReactNode, useCallback, useContext, useMemo } from 'react';
import type { BaseProps } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings, fieldStrings } from '../../core/strings/index.js';
import {
  Autocomplete,
  type AutocompleteProps,
  Input,
  OverlayTriggerStateContext,
  Popover,
  SearchField,
  useIsHidden,
} from '../../primitives/index.js';
import { FilterNotice, FilterStatus } from '../../utils/filter-status.js';
import { isComposingKey, leaveComposingSearchKeys } from '../../utils/is-composing-key.js';
import { DEFAULT_DROPDOWN_OFFSET, DEFAULT_OVERLAY_GUTTER } from '../../utils/overlay-defaults.js';
import { StatusRegion } from '../../utils/status-region.js';
import { toCollectionKey } from '../../utils/to-collection-key.js';
import { useTextFilter } from '../../utils/use-text-filter.js';
import {
  isPickerSection,
  PickerListBox,
  PickerLoadFailed,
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

type OptionFilter = NonNullable<AutocompleteProps<object>['filter']>;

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
  const { items, more, emptyMessage, isMultiple, blockedKeys, renderOption } = props;
  return (
    <PickerListBox
      {...hooks.slot('listbox', { virtualized: props.isVirtualized })}
      hooks={hooks}
      isVirtualized={props.isVirtualized}
      // Bulk edits require a fresh press on the option, not the trigger's opening release.
      shouldSelectOnPressUp={!isMultiple}
      renderEmpty={() => <FilterNotice>{emptyMessage}</FilterNotice>}
      loadMore={more}
    >
      <SelectListItems items={items} display={{ isMultiple, blockedKeys, renderOption }} />
    </PickerListBox>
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

/**
 * Tests an option's label, plain-text description and keywords against the filter text. React Aria filters
 * the whole list again for a new function, so it stays the same one while the options do.
 */
function useOptionFilter(items: readonly SelectFieldItem[]): OptionFilter {
  const { contains } = useTextFilter();
  const searchedTexts = useMemo(
    () =>
      new Map(
        items
          .flatMap((item) => (isPickerSection(item) ? [...item.options] : [item]))
          .map((option) => [
            toCollectionKey(option.id),
            [
              ...(typeof option.description === 'string' ? [option.description] : []),
              ...(option.keywords ?? []),
            ],
          ]),
      ),
    [items],
  );
  return useCallback<OptionFilter>(
    (text, query, node) =>
      contains(text, query) ||
      (searchedTexts.get(String(node.key)) ?? []).some((other) => contains(other, query)),
    [searchedTexts, contains],
  );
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
        <StatusRegion>
          {props.isLoading && props.items.length > 0 ? (
            <div {...hooks.slot('loading')}>{strings.loading}</div>
          ) : null}
        </StatusRegion>
        {props.isFilterable ? (
          <Autocomplete
            inputValue={props.filterText}
            onInputChange={props.onFilterTextChange}
            filter={props.filtersLocally ? filter : undefined}
          >
            <FilterStatus>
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
            </FilterStatus>
          </Autocomplete>
        ) : (
          <OptionList {...props} isVirtualized={isVirtualized} />
        )}
        <StatusRegion>
          {props.onRetry ? (
            <div {...hooks.slot('load-failed')}>
              <PickerLoadFailed onRetry={props.onRetry} />
            </div>
          ) : null}
        </StatusRegion>
      </Popover>
    </>
  );
}

'use client';

import { type FocusEvent, memo, useCallback, useId, useMemo, useState } from 'react';
import { useControllableState } from '../../core/controllable-state.js';
import { createHooks } from '../../core/hooks.js';
import type { BaseProps, RefProps } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings, contentStrings, queryStrings } from '../../core/strings/index.js';
import { CheckboxGroup as AriaCheckboxGroup, useNumberFormatter } from '../../primitives/index.js';
import { FilterNotice, FilterStatus } from '../../utils/filter-status.js';
import { isFilterableLength } from '../../utils/filterable-list.js';
import { Button } from '../button/button.js';
import { Checkbox } from '../checkbox/checkbox.js';
import { useScopedReadOnly } from '../field/field.js';
import { SearchField } from '../search-field/search-field.js';
import { useHeadingLevel } from '../section-header/section-header.js';
import { type FacetListOption, listFacetOptions } from './facet-options.js';

export interface FacetListProps extends RefProps<HTMLDivElement>, BaseProps {
  /** The facet's name: the visible heading, which names the group of values. */
  label: string;
  /** The facet's values, in order. */
  options: readonly FacetListOption[];
  /** The ticked values, controlled. */
  value?: readonly string[] | undefined;
  /** The values ticked at first, uncontrolled. */
  defaultValue?: readonly string[] | undefined;
  /** Called with the ticked values, in option order, after each change. */
  onChange?: ((value: string[]) => void) | undefined;
  /** How many values show before the "show more" button. Defaults to 5. */
  limit?: number | undefined;
  /** Draws a search field that narrows the values. Defaults to on for more than 10 values. */
  isFilterable?: boolean | undefined;
  /** Lists the ticked values first. The order holds while focus is in the list. */
  selectedFirst?: boolean | undefined;
}

const hooks = createHooks('facet-list', [
  'label',
  'search',
  'options',
  'option',
  'option-label',
  'count',
  'empty',
  'toggle',
]);

const emptyValue: readonly string[] = [];
/** The counts' number format, one object so the formatter keeps its identity between renders. */
const countFormat: Intl.NumberFormatOptions = {};

/** The ticked values when focus came into the list, so ticking never moves a value under the reader. */
function useFrozenOrder(value: readonly string[]) {
  const [frozen, setFrozen] = useState<readonly string[] | null>(null);
  return {
    order: frozen ?? value,
    onFocus: () => {
      if (frozen === null) setFrozen(value);
    },
    onBlur: (event: FocusEvent<HTMLDivElement>) => {
      if (!event.currentTarget.contains(event.relatedTarget)) setFrozen(null);
    },
  };
}

/**
 * The ticked values in option order, then the ticked values no option shows in their previous
 * order: values whose options come and go as counts refresh stay ticked.
 */
function orderTicked(options: readonly FacetListOption[], ticked: readonly string[]): string[] {
  const values = options.map((option) => option.value);
  const known = new Set(values);
  const selected = new Set(ticked);
  return [
    ...values.filter((entry) => selected.has(entry)),
    ...ticked.filter((entry) => !known.has(entry)),
  ];
}

/**
 * One value's checkbox, named by its label with its count. Memoized: a tick still redraws each
 * checkbox, which reads the group's state, but no option draws again on its own account.
 */
const FacetOption = memo(function FacetOption({
  option,
  format,
}: {
  option: FacetListOption;
  format: (count: number) => string;
}) {
  const strings = useText(commonStrings, contentStrings, queryStrings);
  const formatted = option.count === undefined ? null : format(option.count);
  return (
    <Checkbox
      size="sm"
      value={option.value}
      isDisabled={option.isDisabled}
      aria-label={formatted === null ? undefined : strings.labelWithCount(option.label, formatted)}
      className={hooks.slotClass('option')}
    >
      <span {...hooks.slot('option-label')}>{option.label}</span>
      {formatted === null ? null : <span {...hooks.slot('count')}>{formatted}</span>}
    </Checkbox>
  );
});

interface FacetSearchProps {
  label: string;
  query: string;
  onQueryChange: (query: string) => void;
}

/** The search within the values; it only narrows what shows, so a read-only list keeps it usable. */
function FacetSearch({ label, query, onQueryChange }: FacetSearchProps) {
  const strings = useText(commonStrings, contentStrings, queryStrings);
  return (
    <SearchField
      size="sm"
      label={strings.filterLabel(label)}
      isReadOnly={false}
      className={hooks.slotClass('search')}
      value={query}
      onChange={onQueryChange}
      // The query is no value of a form around the list: Enter must not submit that form.
      onSubmit={() => {}}
    />
  );
}

/** What shows in place of the values once the search leaves none. */
function NoMatches() {
  const strings = useText(commonStrings);
  return (
    <p {...hooks.slot('empty')}>
      <FilterNotice>{strings.noResults}</FilterNotice>
    </p>
  );
}

interface FoldButtonProps {
  /** How many options the press reveals, or 0 once all show and the press folds them. */
  nextCount: number;
  /** The id of the options it folds. */
  controls: string;
  onToggle: () => void;
}

/** Shows a page more of the values past the limit, or, once all show, folds them away again. */
function FoldButton({ nextCount, controls, onToggle }: FoldButtonProps) {
  const strings = useText(commonStrings, contentStrings, queryStrings);
  return (
    <Button
      variant="ghost"
      size="sm"
      className={hooks.slotClass('toggle')}
      aria-expanded={nextCount === 0}
      aria-controls={controls}
      onPress={onToggle}
    >
      {nextCount === 0 ? strings.showLess : strings.showMoreValues(nextCount)}
    </Button>
  );
}

/** The pages revealed past the fold, which a new query starts again from none. */
function useRevealedPages(query: string) {
  const [revealed, setRevealed] = useState({ query, pages: 0 });
  const pages = revealed.query === query ? revealed.pages : 0;
  return {
    pages,
    reveal: () => setRevealed({ query, pages: pages + 1 }),
    fold: () => setRevealed({ query, pages: 0 }),
  };
}

/**
 * The values of one facet as checkboxes with record counts, for narrowing a collection: an optional
 * search within the values, a fold past `limit` with a button to show the rest, and optionally the
 * ticked values first.
 */
export function FacetList({
  ref,
  label,
  options,
  value: controlledValue,
  defaultValue = emptyValue,
  onChange,
  limit = 5,
  isFilterable = isFilterableLength(options.length),
  selectedFirst = false,
  className,
  id,
  ...rest
}: FacetListProps) {
  const isReadOnly = useScopedReadOnly(undefined);
  const labelId = useId();
  const optionsId = useId();
  const [value, setValue] = useControllableState(controlledValue, defaultValue, (next) =>
    onChange?.([...next]),
  );
  const [query, setQuery] = useState('');
  // A query outlives its field when the options shrink; it must not keep narrowing them unseen.
  const activeQuery = isFilterable ? query : '';
  const { pages, reveal, fold } = useRevealedPages(activeQuery);
  const headingLevel = useHeadingLevel(undefined);
  const frozen = useFrozenOrder(value);
  const firstValues = selectedFirst ? frozen.order : null;
  const { shown, nextCount, matchCount } = useMemo(
    () => listFacetOptions({ options, query: activeQuery, firstValues, limit, pages }),
    [options, activeQuery, firstValues, limit, pages],
  );
  const count = useNumberFormatter(countFormat);
  const format = useCallback((amount: number) => count.format(amount), [count]);
  const groupValue = useMemo(() => [...value], [value]);
  const choose = (ticked: string[]) => setValue(orderTicked(options, ticked));
  const canFold = nextCount > 0 || pages > 0;
  return (
    <div
      ref={ref}
      {...hooks.root({
        className,
        props: rest,
        data: { expanded: pages > 0, readonly: isReadOnly },
      })}
      id={id}
      onFocus={frozen.onFocus}
      onBlur={frozen.onBlur}
    >
      <div {...hooks.slot('label')} id={labelId} role="heading" aria-level={headingLevel}>
        {label}
      </div>
      <FilterStatus isFilterable={isFilterable}>
        {isFilterable ? <FacetSearch label={label} query={query} onQueryChange={setQuery} /> : null}
        <AriaCheckboxGroup
          {...hooks.slot('options')}
          id={optionsId}
          aria-labelledby={labelId}
          value={groupValue}
          isReadOnly={isReadOnly}
          onChange={choose}
        >
          {shown.map((option) => (
            <FacetOption key={option.value} option={option} format={format} />
          ))}
        </AriaCheckboxGroup>
        {matchCount === 0 ? <NoMatches /> : null}
      </FilterStatus>
      {canFold ? (
        <FoldButton
          nextCount={nextCount}
          controls={optionsId}
          onToggle={nextCount > 0 ? reveal : fold}
        />
      ) : null}
    </div>
  );
}

export type { FacetListOption } from './facet-options.js';

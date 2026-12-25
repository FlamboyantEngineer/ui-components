'use client';

import { type ReactNode, useMemo, useState } from 'react';
import { createHooks } from '../../core/hooks.js';
import type { BaseProps, RefProps } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings } from '../../core/strings/index.js';
import { useFormBoundary } from '../../utils/form-boundary.js';
import { useLatest } from '../../utils/use-latest.js';
import { Button } from '../button/button.js';
import { EmptyState } from '../empty-state/empty-state.js';
import { createTextFilter } from '../text-match/match-ranges.js';
import { FilterMatchProvider } from '../text-match/text-match.js';
import { VisuallyHidden } from '../visually-hidden/visually-hidden.js';
import {
  hasNoPropertyMatch,
  PropertyScopeContext,
  type PropertyScopeFilter,
  type PropertyScopeValue,
  usePropertyScope,
  usePropertyTallies,
} from './scope-tally.js';

export interface PropertyScopeProps extends RefProps<HTMLDivElement>, BaseProps {
  /** The query as typed. Property rows below stay visible only while their texts hold every term. */
  query?: string | undefined;
  /**
   * Whether a row matches: called with the texts of its section, group and card, its label and its
   * keywords joined by spaces, and the query. Defaults to the texts holding every term.
   */
  filter?: PropertyScopeFilter | undefined;
  /** Shows a clear button in the no-match message, which calls this to empty the query. */
  onClear?: (() => void) | undefined;
  /** The property sections, groups, cards and rows the query filters. */
  children?: ReactNode;
}

const hooks = createHooks('property-scope', ['status']);

/**
 * Filters the property sections, groups, cards and rows below it by a query the caller owns:
 * rows whose texts miss a term hide but stay mounted, matching containers open, matched text is
 * marked, and a status message reports a query nothing matches.
 */
export function PropertyScope(props: PropertyScopeProps) {
  return <ScopeLevel {...props} isInherited={false} />;
}

/** Hands a level to the parts inside it, up to the body of an overlay one of them opens. */
export function PropertyScopeProvider({
  value,
  children,
}: {
  value: PropertyScopeValue;
  children: ReactNode;
}) {
  const boundary = useFormBoundary();
  const bounded = useMemo(() => ({ value, boundary }), [value, boundary]);
  return <PropertyScopeContext value={bounded}>{children}</PropertyScopeContext>;
}

/**
 * A property panel's scope. An inherited one filters nothing of its own and has no status: its
 * content follows the enclosing scope, in the same element tree, so a panel that gains or loses
 * its own query keeps its content mounted.
 */
export function ScopeLevel({
  query = '',
  filter,
  onClear,
  isInherited,
  children,
  className,
  ...rest
}: PropertyScopeProps & { isInherited: boolean }) {
  const strings = useText(commonStrings);
  const parent = usePropertyScope();
  const matches = useMemo(() => createTextFilter(query), [query]);
  // A query lifted to reveal a field stays lifted until the query changes.
  const [liftedQuery, setLiftedQuery] = useState<string | null>(null);
  const isLifted = liftedQuery === query;
  const isFiltering = !isLifted && (filter ? query.trim() !== '' : matches !== null);
  const { report, total } = usePropertyTallies();
  const latestClear = useLatest(onClear);
  const own = useMemo(
    () => ({
      matches,
      isFiltering,
      query,
      filter,
      path: '',
      report,
      reveal: () => {
        setLiftedQuery(query);
        latestClear.current?.();
      },
    }),
    [matches, isFiltering, query, filter, report, latestClear],
  );
  const hasNoMatch = !isInherited && hasNoPropertyMatch(isFiltering, total);

  return (
    <div {...rest} {...hooks.root({ className })}>
      <FilterMatchProvider query={isLifted ? '' : query} ignoreAccents isInherited={isInherited}>
        <PropertyScopeProvider value={isInherited ? parent : own}>{children}</PropertyScopeProvider>
      </FilterMatchProvider>
      {isInherited ? null : (
        // Said apart from the drawn notice, whose text changes with every key of the query.
        <VisuallyHidden role="status">{hasNoMatch ? strings.noResults : ''}</VisuallyHidden>
      )}
      {isInherited ? null : (
        <div {...hooks.slot('status')}>
          {hasNoMatch ? (
            <EmptyState
              size="sm"
              description={
                <>
                  {strings.noPropertyMatches(query.trim())}
                  {onClear ? (
                    <>
                      {' '}
                      <Button variant="ghost" size="xs" onPress={onClear}>
                        {strings.clearFilter}
                      </Button>
                    </>
                  ) : null}
                </>
              }
            />
          ) : null}
        </div>
      )}
    </div>
  );
}

export type { PropertyScopeFilter } from './scope-tally.js';
export {
  matchesPropertyScope,
  usePropertyScope,
  usePropertyScopeLevel,
  useReportPropertyTally,
} from './scope-tally.js';

'use client';

import {
  type ReactNode,
  type RefObject,
  useContext,
  useId,
  useReducer,
  useRef,
  useState,
} from 'react';
import { useControllableState } from '../../core/controllable-state.js';
import type { AriaLabellingProps } from '../../core/events.js';
import { ChevronLeftGlyph, ChevronRightGlyph } from '../../core/glyphs.js';
import type { BaseProps, Key, RefProps } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings, viewStrings } from '../../core/strings/index.js';
import { useLocale } from '../../primitives/index.js';
import { containsFocus, isFocusLost } from '../../utils/composed-focus.js';
import { getOwnerWindow } from '../../utils/owner-window.js';
import { toKeyIdentity } from '../../utils/to-key-identity.js';
import { useLatest } from '../../utils/use-latest.js';
import { Button } from '../button/button.js';
import { SearchField } from '../search-field/search-field.js';
import type { TreeHandle } from '../tree/tree.js';
import { settingsViewHooks as hooks } from './settings-hooks.js';
import { SettingsNav } from './settings-nav.js';
import { SettingsPage, type SettingsRowContext } from './settings-page.js';
import { SettingsRefusalContext, useRefusalNavigation } from './settings-refusal.js';
import { SettingsResults } from './settings-results.js';
import { searchSettings, type SettingsResultGroup } from './settings-search.js';
import {
  collectBranchKeys,
  findFirstPageSection,
  findOpenedPage,
  pruneSections,
} from './settings-tree.js';
import type { SettingsSection } from './settings-types.js';
import { useSettingsBranches } from './use-settings-branches.js';

export type { SettingsResultGroup } from './settings-search.js';
export type {
  SettingRenderProps,
  SettingsItem,
  SettingsPageRenderProps,
  SettingsSection,
  SettingsSetValue,
} from './settings-types.js';

/** The part a narrow view shows: the tree or the page. */
export type SettingsViewPane = 'nav' | 'page';

export interface SettingsViewProps<V extends object>
  extends BaseProps, AriaLabellingProps, RefProps<HTMLElement> {
  /** The top-level sections. */
  sections: readonly SettingsSection<V>[];
  /** The values every control reads. */
  values: V;
  /** Called with a copy of the values holding a control's new value, and that value's key. */
  onValuesChange?: ((values: V, key: keyof V) => void) | undefined;
  /** The section whose page shows, controlled. */
  currentKey?: Key | undefined;
  /** The section whose page shows first. Defaults to the first section with a page. */
  defaultCurrentKey?: Key | undefined;
  onCurrentKeyChange?: ((key: Key) => void) | undefined;
  /** The search query, controlled. */
  query?: string | undefined;
  defaultQuery?: string | undefined;
  onQueryChange?: ((query: string) => void) | undefined;
  /** The notice of a query nothing matches. */
  emptyState?: ReactNode;
}

/**
 * Focuses the heading of the page that opened when a narrow view hides the tree, and the row that
 * held focus with it. A tree that stays beside the page keeps focus, as does content of the page
 * that took it.
 */
function focusShownPage(nav: HTMLElement | null, titleRef: RefObject<HTMLElement | null>) {
  const view = getOwnerWindow(nav);
  // The tree is hidden once this render commits.
  view.requestAnimationFrame(() => {
    if (!nav || view.getComputedStyle(nav).display !== 'none') return;
    if (containsFocus(nav) || isFocusLost(nav)) titleRef.current?.focus();
  });
}

function useSettingsNavigation<V extends object>({
  sections,
  currentKey,
  defaultCurrentKey,
  onCurrentKeyChange,
}: Pick<
  SettingsViewProps<V>,
  'sections' | 'currentKey' | 'defaultCurrentKey' | 'onCurrentKeyChange'
>) {
  const [current, setCurrent] = useControllableState<Key | undefined>(
    currentKey,
    defaultCurrentKey ?? findFirstPageSection(sections)?.id,
    (key) => {
      if (key !== undefined) onCurrentKeyChange?.(key);
    },
  );
  const [pane, setPane] = useState<SettingsViewPane>('nav');
  const treeRef = useRef<TreeHandle>(null);
  const navRef = useRef<HTMLElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const page =
    (current === undefined ? undefined : findOpenedPage(sections, current)) ??
    findFirstPageSection(sections);
  const { expanded, setExpanded, reveal } = useSettingsBranches(sections, page?.id);
  const open = (key: Key) => {
    const next = findOpenedPage(sections, key);
    if (!next) return;
    reveal(next.id);
    setCurrent(next.id);
    setPane('page');
    focusShownPage(navRef.current, titleRef);
  };
  const back = (node: Node | null) => {
    setPane('nav');
    // The tree is hidden in a narrow view until this render commits: focus its row after it.
    if (page)
      getOwnerWindow(node).requestAnimationFrame(() => void treeRef.current?.focusKey(page.id));
  };
  return { page, expanded, setExpanded, pane, open, back, treeRef, navRef, titleRef };
}

function BackButton({ onPress }: { onPress: () => void }) {
  const common = useText(commonStrings);
  const isRtl = useLocale().direction === 'rtl';
  return (
    <Button
      className={hooks.slotClass('back')}
      variant="ghost"
      size="sm"
      startIcon={isRtl ? ChevronRightGlyph : ChevronLeftGlyph}
      onPress={onPress}
    >
      {common.back}
    </Button>
  );
}

/**
 * The values and writer every row's control gets, and the ids its label points to. The writer
 * builds on the newest values: those of an earlier write in the same event, and the host's current
 * ones for a control that writes long after it was drawn.
 */
function useRowContext<V extends object>(
  values: V,
  onValuesChange: SettingsViewProps<V>['onValuesChange'],
): SettingsRowContext<V> {
  const baseId = useId();
  const latestRef = useLatest({ values, onValuesChange });
  // Drawing again after a write hands `latestRef` back to the host's values, also when it refused.
  const [, drawAgain] = useReducer((writes: number) => writes + 1, 0);
  return {
    values,
    setValue: (key, value) => {
      const { current } = latestRef;
      const next = { ...current.values, [key]: value };
      latestRef.current = { ...current, values: next };
      drawAgain();
      current.onValuesChange?.(next, key);
    },
    getControlId: (setting) => `${baseId}-${setting.id}`,
  };
}

/** What a query finds, the tree it leaves and what the page area shows. */
function describeSearch<V extends object>(sections: readonly SettingsSection<V>[], query: string) {
  const isSearching = query.trim() !== '';
  const search = searchSettings(sections, query);
  const shown = isSearching ? pruneSections(sections, search.sectionKeys) : sections;
  const state = !isSearching ? 'page' : search.groups.length > 0 ? 'results' : 'no-results';
  return { isSearching, search, shown, state };
}

/** The search box and its query, with the input it focuses after clearing. */
function useSettingsQuery(
  props: Pick<SettingsViewProps<object>, 'query' | 'defaultQuery' | 'onQueryChange'>,
) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useControllableState(
    props.query,
    props.defaultQuery ?? '',
    props.onQueryChange,
  );
  const clear = () => {
    setQuery('');
    inputRef.current?.focus();
  };
  return { inputRef, query, setQuery, clear };
}

interface SettingsPageAreaProps<V extends object> {
  /** The query while searching, else `undefined`. */
  query: string | undefined;
  groups: readonly SettingsResultGroup<V>[];
  sections: readonly SettingsSection<V>[];
  page: SettingsSection<V> | undefined;
  context: SettingsRowContext<V>;
  titleRef: RefObject<HTMLHeadingElement | null>;
  emptyState: ReactNode;
  onClear: () => void;
  onBack: () => void;
}

/** The page column: the search results while searching, else the current section's page. */
function SettingsPageArea<V extends object>({
  query,
  groups,
  sections,
  page,
  context,
  titleRef,
  emptyState,
  onClear,
  onBack,
}: SettingsPageAreaProps<V>) {
  // A refused Save's message, shown on the page that opens for the section it names.
  const refusal = useContext(SettingsRefusalContext);
  const refusedPage = refusal ? findOpenedPage(sections, refusal.section) : undefined;
  // The page column scrolls, so each page (and the results) gets a column of its own: it starts at
  // its top, and a page component two sections share keeps no state from one to the other.
  const pageKey = query === undefined && page ? toKeyIdentity(page.id) : 'results';
  return (
    <div key={pageKey} {...hooks.slot('page')}>
      {query !== undefined ? (
        <SettingsResults
          query={query}
          groups={groups}
          context={context}
          emptyState={emptyState}
          onClear={onClear}
        />
      ) : page ? (
        <SettingsPage
          {...context}
          section={page}
          titleRef={titleRef}
          back={<BackButton onPress={onBack} />}
          refusal={refusedPage?.id === page.id ? refusal?.message : undefined}
        />
      ) : null}
    </div>
  );
}

/**
 * A tree of settings sections under a search box beside the current section's page. A query
 * lists the matching settings of every page, with their controls, in place of the page.
 */
export function SettingsView<V extends object>({
  sections,
  values,
  onValuesChange,
  currentKey,
  defaultCurrentKey,
  onCurrentKeyChange,
  query: controlledQuery,
  defaultQuery,
  onQueryChange,
  emptyState,
  className,
  'aria-label': ariaLabel,
  ...rest
}: SettingsViewProps<V>) {
  const strings = useText(viewStrings);
  const common = useText(commonStrings);
  const { inputRef, query, setQuery, clear } = useSettingsQuery({
    query: controlledQuery,
    defaultQuery,
    onQueryChange,
  });
  const nav = useSettingsNavigation({
    sections,
    currentKey,
    defaultCurrentKey,
    onCurrentKeyChange,
  });
  const { isSearching, search, shown, state } = describeSearch(sections, query);
  const context = useRowContext(values, onValuesChange);
  useRefusalNavigation({ open: nav.open, setQuery, titleRef: nav.titleRef });
  const label = rest['aria-labelledby'] ? ariaLabel : (ariaLabel ?? strings.settings);
  return (
    <section
      {...rest}
      aria-label={label}
      {...hooks.root({
        className,
        props: rest,
        data: { state, pane: isSearching ? 'page' : nav.pane },
      })}
    >
      <div {...hooks.slot('layout')}>
        <SearchField
          className={hooks.slotClass('search')}
          label={strings.searchSettings}
          isReadOnly={false}
          placeholder={common.search}
          value={query}
          onChange={setQuery}
          inputRef={inputRef}
        />
        <SettingsNav
          label={label}
          labelledBy={rest['aria-labelledby']}
          sections={shown}
          currentKey={isSearching ? undefined : nav.page?.id}
          expandedKeys={isSearching ? new Set(collectBranchKeys(shown)) : nav.expanded}
          // A search opens every branch it leaves, whatever the reader had closed.
          onExpandedChange={isSearching ? undefined : nav.setExpanded}
          onAction={(key) => {
            if (isSearching) setQuery('');
            nav.open(key);
          }}
          handleRef={nav.treeRef}
          navRef={nav.navRef}
        />
        <SettingsPageArea
          query={isSearching ? query : undefined}
          groups={search.groups}
          sections={sections}
          page={nav.page}
          context={context}
          titleRef={nav.titleRef}
          emptyState={emptyState}
          onClear={clear}
          onBack={() => nav.back(inputRef.current)}
        />
      </div>
    </section>
  );
}

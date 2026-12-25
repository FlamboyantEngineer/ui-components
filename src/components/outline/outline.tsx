'use client';

import {
  createContext,
  memo,
  type MouseEvent,
  type ReactNode,
  type RefObject,
  useContext,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import type { AriaLabellingProps, ExpansionProps } from '../../core/events.js';
import { createHooks } from '../../core/hooks.js';
import type { BaseProps, LoadingState, RefProps } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings, contentStrings, richTextStrings } from '../../core/strings/index.js';
import { containsComposed } from '../../utils/composed-focus.js';
import { isEmptyNode } from '../../utils/is-empty-node.js';
import {
  formatOutlineNumber,
  type FormatOutlineNumberOptions,
} from '../../utils/outline-number.js';
import { getElementByIdFrom } from '../../utils/owner-window.js';
import { requireDefined } from '../../utils/require-defined.js';
import { scrollToStartWithin } from '../../utils/scroll-geometry.js';
import { useLatest } from '../../utils/use-latest.js';
import { useMergedRefs } from '../../utils/use-merged-refs.js';
import { useStoreValue } from '../../utils/use-store-value.js';
import { createValueStore, type ValueStore } from '../../utils/value-store.js';
import { EmptyState } from '../empty-state/empty-state.js';
import { ExpandToggle } from '../expand-toggle/expand-toggle.js';
import {
  flattenOutline,
  nestOutlineHeadings,
  type OutlineEntry,
  type OutlineHeading,
} from './outline-tree.js';
import { type OutlineCurrentChange, useCurrentHeading } from './use-current-heading.js';
import { useOutlineExpansion } from './use-outline-expansion.js';
import { useOutlineFocusRecovery } from './use-outline-focus.js';
import { useOutlineKeys } from './use-outline-keys.js';

export type { OutlineHeading } from './outline-tree.js';
export type { OutlineCurrentChange } from './use-current-heading.js';

export interface OutlineProps
  extends BaseProps, AriaLabellingProps, ExpansionProps, RefProps<HTMLElement> {
  /** The document's headings in document order. */
  headings: readonly OutlineHeading[];
  /**
   * The id of the current heading (controlled); `null` marks none. Scroll tracking and followed
   * entries still report through `onCurrentKeyChange`.
   */
  currentKey?: string | null | undefined;
  /** The heading current at first (uncontrolled), until tracking or a followed entry moves it. */
  defaultCurrentKey?: string | null | undefined;
  /**
   * Called with a heading's id when scroll tracking or a followed entry makes it current, and why:
   * `scroll` for tracking, `follow` for an entry the reader followed. The heading tracking finds
   * as the outline mounts is not reported.
   */
  onCurrentKeyChange?: ((id: string, details: OutlineCurrentChange) => void) | undefined;
  /** The scrolling viewport that holds the headings; the outline marks the heading read there. */
  viewportRef?: RefObject<HTMLElement | null> | undefined;
  /** How far below the viewport's top a heading must reach to become current, in pixels. */
  trackingOffset?: number | undefined;
  /** Called with a heading's id when the reader follows its entry, before it scrolls into view. */
  onNavigate?: ((id: string) => void) | undefined;
  /** Entries at this heading level or deeper start collapsed. Defaults to none. */
  collapseBelowLevel?: number | undefined;
  /** Numbers the entries by their place in the outline (1, 1.1, 1.2). */
  isNumbered?: boolean | undefined;
  /** How numbers are written, for `formatOutlineNumber`. */
  numberOptions?: FormatOutlineNumberOptions | undefined;
  /**
   * What is loading: either value publishes `data-loading`; an empty outline shows a loading notice, one with headings `aria-busy`.
   */
  loadingState?: LoadingState | undefined;
  /** The notice an empty outline shows when it is not loading. Without it the outline shows nothing. */
  emptyState?: ReactNode;
}

/** What every entry shares; it changes only with the outline's settings, so no entry redraws for it. */
interface OutlineContextValue {
  baseId: string;
  hasToggles: boolean;
  isNumbered: boolean;
  numberOptions: FormatOutlineNumberOptions | undefined;
  /** Each entry's marks, read by the entry itself, so a new current heading redraws two entries. */
  marks: ValueStore<OutlineMarks>;
  setExpanded: (entry: OutlineEntry, isExpanded: boolean) => void;
  onFollow: (event: MouseEvent<HTMLAnchorElement>, id: string) => void;
}

/** The current heading, the headings it nests under, the tab stop and the expanded parents. */
interface OutlineMarks {
  current: string | null | undefined;
  currentAncestors: ReadonlySet<string>;
  tabStop: string | undefined;
  expanded: ReadonlySet<string>;
}

const CURRENT = 1;
const CURRENT_WITHIN = 2;
const EXPANDED = 4;
const TAB_STOP = 8;

/** One entry's marks as bits, so an entry redraws only when one of its own changes. */
function readMarks(marks: OutlineMarks, id: string): number {
  return (
    (marks.current === id ? CURRENT : 0) |
    (marks.currentAncestors.has(id) ? CURRENT_WITHIN : 0) |
    (marks.expanded.has(id) ? EXPANDED : 0) |
    (marks.tabStop === id ? TAB_STOP : 0)
  );
}

const OutlineContext = createContext<OutlineContextValue | null>(null);

const hooks = createHooks('outline', ['empty', 'list', 'item', 'row', 'link', 'number', 'label']);

/** A plain primary click; others (a new tab, a download) keep the browser's behaviour. */
function isPlainClick(event: MouseEvent) {
  return (
    !event.defaultPrevented &&
    event.button === 0 &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.shiftKey &&
    !event.altKey
  );
}

/**
 * Scrolls the heading into view and moves focus to it when it can take focus. The heading is looked
 * up in the tree `scope` is in (a shadow root, else its document), as tracking looks it up. Inside
 * the outline's viewport only that viewport, and the scrollers within it, move; the page stays.
 */
function revealHeading(scope: Node, id: string, viewport: HTMLElement | null) {
  const target = getElementByIdFrom(scope, id);
  if (!target) return;
  if (viewport && containsComposed(viewport, target)) scrollToStartWithin(target, viewport);
  else target.scrollIntoView({ block: 'start' });
  if (target.hasAttribute('tabindex')) target.focus({ preventScroll: true });
}

const OutlineList = memo(function OutlineList(props: {
  entries: readonly OutlineEntry[];
  id?: string | undefined;
  hidden?: boolean | undefined;
}) {
  return (
    <ol {...hooks.slot('list')} id={props.id} hidden={props.hidden}>
      {props.entries.map((entry) => (
        <OutlineItem key={entry.heading.id} entry={entry} />
      ))}
    </ol>
  );
});

/** One entry, drawn again only when its own marks change (UIC-OUTLINE-2.3). */
const OutlineItem = memo(function OutlineItem({ entry }: { entry: OutlineEntry }) {
  const strings = useText(commonStrings, contentStrings, richTextStrings);
  const context = requireDefined(useContext(OutlineContext));
  const { heading, children } = entry;
  const marks = useSyncExternalStore(
    context.marks.subscribe,
    () => readMarks(context.marks.get(), heading.id),
    () => readMarks(context.marks.get(), heading.id),
  );
  const hasChildren = children.length > 0;
  const isExpanded = hasChildren && (marks & EXPANDED) !== 0;
  const isCurrent = (marks & CURRENT) !== 0;
  const listId = `${context.baseId}-${entry.path.join('-')}`;
  return (
    <li
      {...hooks.slot('item', {
        level: heading.level,
        current: isCurrent,
        currentWithin: (marks & CURRENT_WITHIN) !== 0,
        expanded: isExpanded,
      })}
    >
      <div {...hooks.slot('row')}>
        {context.hasToggles ? (
          <ExpandToggle
            size="xs"
            isExpandable={hasChildren}
            isExpanded={isExpanded}
            onExpandedChange={(next) => context.setExpanded(entry, next)}
            label={strings.sectionsIn(heading.label)}
            aria-controls={hasChildren ? listId : undefined}
            excludeFromTabOrder
          />
        ) : null}
        <a
          {...hooks.slot('link')}
          href={`#${heading.id}`}
          aria-current={isCurrent ? 'location' : undefined}
          aria-expanded={hasChildren ? isExpanded : undefined}
          tabIndex={(marks & TAB_STOP) === 0 ? -1 : 0}
          onClick={(event) => context.onFollow(event, heading.id)}
        >
          {context.isNumbered ? (
            <>
              <span {...hooks.slot('number')}>
                {formatOutlineNumber(entry.path, context.numberOptions)}
              </span>{' '}
            </>
          ) : null}
          <span {...hooks.slot('label')}>{heading.label}</span>
        </a>
      </div>
      {hasChildren ? <OutlineList entries={children} id={listId} hidden={!isExpanded} /> : null}
    </li>
  );
});

/**
 * Keeps focus in the outline when an entry holding it is hidden or removed. It reads the entries'
 * marks, so it checks after the commit that redraws the entries for them, not only after the
 * outline's own.
 */
function OutlineFocusKeeper(props: {
  rootRef: RefObject<HTMLElement | null>;
  entries: readonly OutlineEntry[];
  marks: ValueStore<OutlineMarks>;
}) {
  useStoreValue(props.marks);
  useOutlineFocusRecovery(props.rootRef, props.entries);
  return null;
}

/**
 * A document outline: a navigation landmark with the document's headings as nested links. It marks
 * the heading being read, follows the scroll of a viewport, scrolls to a heading when its entry is
 * followed, collapses and expands sections, and can number its entries.
 */
export function Outline(props: OutlineProps) {
  const { headings, loadingState, emptyState, isNumbered = false } = props;
  const isLoading = loadingState !== undefined;
  const { className, id, ref, numberOptions, onNavigate } = props;
  const { 'aria-label': ariaLabel, 'aria-labelledby': labelledBy } = props;
  const { 'aria-describedby': describedBy, 'aria-details': details } = props;
  const strings = useText(commonStrings, contentStrings, richTextStrings);
  const baseId = useId();
  const roots = useMemo(() => nestOutlineHeadings(headings), [headings]);
  const entries = useMemo(() => flattenOutline(roots), [roots]);
  const parents = useMemo(() => entries.filter((entry) => entry.children.length > 0), [entries]);
  const { isExpanded, setExpanded } = useOutlineExpansion(parents, props);
  const { current, follow, currentAncestors } = useCurrentHeading(entries, props);
  const rootRef = useRef<HTMLElement>(null);
  const mergedRef = useMergedRefs(rootRef, ref);
  const keys = useOutlineKeys({ rootRef, entries, current, isExpanded, setExpanded });
  const view: OutlineMarks = {
    current,
    currentAncestors,
    tabStop: keys.tabStop,
    expanded: new Set(parents.filter(isExpanded).map((entry) => entry.heading.id)),
  };
  const [marks] = useState(() => createValueStore(view));
  useLayoutEffect(() => {
    marks.set(view);
  });
  const latest = useLatest({ setExpanded, follow, onNavigate, viewportRef: props.viewportRef });
  const hasToggles = parents.length > 0;
  const context = useMemo<OutlineContextValue>(
    () => ({
      baseId,
      hasToggles,
      isNumbered,
      numberOptions,
      marks,
      setExpanded: (entry, next) => latest.current.setExpanded(entry, next),
      onFollow: (event, headingId) => {
        if (!isPlainClick(event)) return;
        event.preventDefault();
        latest.current.onNavigate?.(headingId);
        latest.current.follow(headingId);
        const viewport = latest.current.viewportRef?.current ?? null;
        revealHeading(viewport ?? event.currentTarget, headingId, viewport);
      },
    }),
    [baseId, hasToggles, isNumbered, numberOptions, marks, latest],
  );
  const hasNotice = roots.length === 0 && (isLoading || !isEmptyNode(emptyState));
  return (
    <nav
      {...hooks.root({ className, props, data: { numbered: isNumbered, loading: isLoading } })}
      id={id}
      ref={mergedRef}
      aria-label={ariaLabel ?? (labelledBy ? undefined : strings.outline)}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      aria-details={details}
      aria-busy={(isLoading && !hasNotice) || undefined}
      onFocus={keys.onFocus}
      onKeyDown={keys.onKeyDown}
    >
      {hasNotice ? (
        <EmptyState
          variant={isLoading ? 'loading' : 'empty'}
          size="sm"
          description={isLoading ? strings.loading : emptyState}
          className={hooks.slotClass('empty')}
        />
      ) : null}
      {roots.length > 0 ? (
        <OutlineContext value={context}>
          <OutlineList entries={roots} />
        </OutlineContext>
      ) : null}
      <OutlineFocusKeeper rootRef={rootRef} entries={entries} marks={marks} />
    </nav>
  );
}

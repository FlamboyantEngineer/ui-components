'use client';

import {
  type ComponentProps,
  createContext,
  Fragment,
  type JSX,
  type ReactNode,
  type RefObject,
  type SyntheticEvent,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { AriaLabellingProps } from '../../core/events.js';
import type { BaseProps, Key } from '../../core/props.js';
import {
  type CollectionRenderer,
  CollectionRendererContext,
  TabList as AriaTabList,
} from '../../primitives/index.js';
import { fromCollectionKey } from '../../utils/from-collection-key.js';
import { isElement } from '../../utils/is-element.js';
import { keyCollectionChildren } from '../../utils/key-collection-children.js';
import { useEqualValue } from '../../utils/use-equal-value.js';
import {
  type TabActions,
  TabActionsContext,
  type TabListModel,
  TabsSharedContext,
} from './tab-actions.js';
import { tabsHooks as hooks } from './tab-hooks.js';
import type { TabsListProps } from './tab-list.js';
import { useClosedPanelFocus, useLastTabFocus, useRemovedTabSuccessor } from './tab-selection.js';
import { useElementMutations } from './use-element-mutations.js';

type Part = { id: string; key: Key; kind: 'tab' | 'action' };

/** The parts of a list, which keep their identity while the same tabs carry actions. */
export interface TabListPartsModel {
  parts: readonly Part[];
  ids: readonly string[];
  byId: ReadonlyMap<string, Part>;
}

/** The list's parts and, by action part id, what each action draws in this render. */
interface TabListParts {
  model: TabListPartsModel | null;
  contents: ReadonlyMap<string, ReactNode>;
}

const isSameModel = (kept: TabListPartsModel | null, next: TabListPartsModel | null) =>
  kept !== null &&
  next !== null &&
  kept.ids.length === next.ids.length &&
  kept.ids.every((id, index) => id === next.ids[index]);

/**
 * Actions have identities separate from selection keys, including typed and whitespace keys. The
 * model keeps its identity while the same tabs carry actions, so a `renderAfterTab` written inline
 * draws fresh content without measuring the list again.
 */
export function useTabListParts(
  state: TabListModel | null,
  renderAfterTab: ((key: Key) => ReactNode) | undefined,
): TabListParts {
  const collection = state?.collection;
  const built = useMemo(() => {
    const contents = new Map<string, ReactNode>();
    if (!collection || !renderAfterTab) return { model: null, contents };
    const parts: Part[] = [];
    for (const node of collection) {
      parts.push({ id: JSON.stringify(['tab', node.key]), key: node.key, kind: 'tab' });
      const content = renderAfterTab(fromCollectionKey(node.key));
      if (content === null || content === undefined || content === false) continue;
      const id = JSON.stringify(['action', node.key]);
      parts.push({ id, key: node.key, kind: 'action' });
      contents.set(id, content);
    }
    if (contents.size === 0) return { model: null, contents };
    const model: TabListPartsModel = {
      parts,
      ids: parts.map((part) => part.id),
      byId: new Map(parts.map((part) => [part.id, part])),
    };
    return { model, contents };
  }, [collection, renderAfterTab]);
  return { model: useEqualValue(built.model, isSameModel), contents: built.contents };
}

interface PartsContextValue {
  model: TabListPartsModel | null;
  contents: ReadonlyMap<string, ReactNode>;
  tabKeys: ReadonlySet<Key> | null;
  visible: ReadonlySet<string> | null;
  outer: CollectionRenderer;
}

const PartsContext = createContext<PartsContextValue | null>(null);
type CollectionRootProps = ComponentProps<CollectionRenderer['CollectionRoot']>;

/** One measured element per part; actions stay independent of whether their tab is rendered. */
function PartsRoot(props: CollectionRootProps) {
  const { collection } = props;
  const value = useContext(PartsContext);
  if (!value) return null;
  if (!value.model) {
    const OuterRoot = value.outer.CollectionRoot;
    return (
      <CollectionRendererContext value={value.outer}>
        {value.tabKeys ? (
          [...collection].flatMap((node) =>
            value.tabKeys?.has(node.key)
              ? [<Fragment key={String(node.key)}>{node.render?.(node)}</Fragment>]
              : [],
          )
        ) : (
          <OuterRoot {...props} />
        )}
      </CollectionRendererContext>
    );
  }
  const nodes = new Map([...collection].map((node) => [node.key, node]));
  return (
    <CollectionRendererContext value={value.outer}>
      {value.model.parts.map((part) => {
        if (value.visible && !value.visible.has(part.id)) return null;
        const node = nodes.get(part.key);
        return (
          <Fragment key={part.id}>
            {part.kind === 'tab' ? (
              node?.render?.(node)
            ) : (
              <span {...hooks.slot('action')}>{value.contents.get(part.id)}</span>
            )}
          </Fragment>
        );
      })}
    </CollectionRendererContext>
  );
}

/** Collection children commit late; update ownership on actual mounted IDs, never guessed IDs. */
function useOwnedTabIds(listRef: RefObject<HTMLElement | null>, enabled: boolean): string {
  const [ids, setIds] = useState('');
  const currentIds = useRef('');
  useElementMutations(
    () => (enabled ? listRef.current : null),
    () => {
      const element = listRef.current;
      if (!element) return;
      const next = [...element.querySelectorAll<HTMLElement>('.ui-tabs__tab[role="tab"]')]
        .flatMap((tab) => (tab.id && tab.closest('.ui-tabs__list') === element ? [tab.id] : []))
        .join(' ');
      if (currentIds.current !== next) {
        currentIds.current = next;
        setIds(next);
      }
    },
    ownedIdMutations,
  );
  return ids;
}

const ownedIdMutations: MutationObserverInit = {
  childList: true,
  subtree: true,
  attributes: true,
  attributeFilter: ['id', 'role'],
};

interface TabListPartsProps extends BaseProps {
  model: TabListPartsModel | null;
  contents: ReadonlyMap<string, ReactNode>;
  visible: ReadonlySet<string> | null;
  tabKeys: ReadonlySet<Key> | null;
  listRef: RefObject<HTMLElement | null>;
  label: AriaLabellingProps;
  children: ReactNode;
}

/**
 * Whether an event is for the list: not from an ordinary part, nor from an overlay such a part
 * opened, whose events React bubbles here from outside the list.
 */
const isListEvent = ({ target, currentTarget }: SyntheticEvent) =>
  isElement(target) && currentTarget.contains(target) && !target.closest('.ui-tabs__action');

/** Leave ordinary parts to their own keys and let browser Tab order visit their controls. */
export function withTabActionEvents(
  props: JSX.IntrinsicElements['div'],
): JSX.IntrinsicElements['div'] {
  return {
    ...props,
    onFocus: (event) => {
      if (isListEvent(event)) props.onFocus?.(event);
    },
    onKeyDown: (event) => {
      if (event.key === 'Tab' || !isListEvent(event)) return;
      props.onKeyDown?.(event);
    },
    onKeyDownCapture: (event) => {
      if (event.key === 'Tab' || !isListEvent(event)) return;
      props.onKeyDownCapture?.(event);
    },
  };
}

/** React Aria builds its collection before mounting the visible list and its action parts. */
export function TabListCollection({ actions, ...props }: TabsListProps & { actions: TabActions }) {
  return (
    <TabActionsContext value={actions}>
      <AriaTabList {...props}>{keyCollectionChildren(props.children)}</AriaTabList>
    </TabActionsContext>
  );
}

/**
 * Publish committed collection state before the overlays read it in their layout effects, and
 * select the tab that follows a removed selected one, keeping focus when the last tab closes.
 */
export function TabListStateSync({
  state,
  listRef,
}: {
  state: TabListModel;
  listRef: RefObject<HTMLElement | null>;
}) {
  const { stateRef } = useContext(TabsSharedContext);
  const chosenRef = useRemovedTabSuccessor(state);
  useLastTabFocus(state, listRef);
  useClosedPanelFocus(state, listRef, chosenRef);
  useLayoutEffect(() => {
    stateRef.current = state;
  });
  return null;
}

/** The visual list retains its geometry and handlers; the semantic list owns only native tabs. */
export function TabListParts({
  model,
  contents,
  visible,
  tabKeys,
  listRef,
  label,
  children,
}: TabListPartsProps) {
  const { orientation } = useContext(TabsSharedContext);
  const outer = useContext(CollectionRendererContext);
  const renderer = useMemo<CollectionRenderer>(
    () => ({ ...outer, CollectionRoot: PartsRoot }),
    [outer],
  );
  const value = useMemo(
    () => ({ model, contents, visible, tabKeys, outer }),
    [model, contents, visible, tabKeys, outer],
  );
  const ids = useOwnedTabIds(listRef, model !== null);
  return (
    <PartsContext value={value}>
      <CollectionRendererContext value={renderer}>
        {model ? (
          <div
            {...hooks.slot('owner')}
            role="tablist"
            aria-label={label['aria-label']}
            aria-labelledby={label['aria-labelledby']}
            aria-describedby={label['aria-describedby']}
            aria-details={label['aria-details']}
            aria-orientation={orientation}
            aria-owns={ids || undefined}
          />
        ) : null}
        {children}
      </CollectionRendererContext>
    </PartsContext>
  );
}

'use client';

import {
  type JSX,
  memo,
  type ReactElement,
  type ReactNode,
  type RefObject,
  useContext,
  useId,
  useRef,
} from 'react';
import type { AriaLabellingProps } from '../../core/events.js';
import { dataAttributes } from '../../core/hooks.js';
import type { BaseProps, Key, NativeProps, RefProps, SelectableState } from '../../core/props.js';
import { SelectionIndicator, Tab as AriaTab } from '../../primitives/index.js';
import { normalizeCount } from '../../utils/count.js';
import { fromCollectionKey } from '../../utils/from-collection-key.js';
import { isShallowEqual } from '../../utils/is-shallow-equal.js';
import { joinIds } from '../../utils/join-ids.js';
import { mergeProps } from '../../utils/merge-props.js';
import type { ElementRender } from '../../utils/render-element.js';
import { toCollectionItemKey } from '../../utils/to-collection-key.js';
import type { BadgeCountVariant } from '../badge/badge.js';
import { Icon, type IconSource, toIconProps } from '../icon/icon.js';
import {
  isTabDisabled,
  type TabActions,
  TabActionsContext,
  TabsSharedContext,
} from './tab-actions.js';
import { tabsHooks as hooks } from './tab-hooks.js';
import { useTabMenuTarget } from './tab-menu.js';
import { TabCount, TabRemoveMark } from './tab-parts.js';
import { type TabDropPosition, type TabReorder, useTabDrag } from './tab-reorder.js';

export interface TabsTriggerProps
  extends Omit<BaseProps, 'id'>, AriaLabellingProps, RefProps<HTMLDivElement> {
  /** Pairs the tab with the `TabsContent` of the same `id`. */
  id?: Key | undefined;
  /** Refuses selection and focus. */
  isDisabled?: boolean | undefined;
  /** Protects a pinned tab from all close actions. */
  isPinned?: boolean | undefined;
  /** Set to false to keep this tab open in a removable list. */
  isRemovable?: boolean | undefined;
  /** Makes the tab a link that navigates when selected. */
  href?: string | undefined;
  /** Called when the tab is right-clicked or the context menu key is pressed on it. */
  onContextMenu?: NativeProps<'div'>['onContextMenu'];
  /**
   * Replaces the tab's element with the caller's own, given its props and state. A tab with `href`
   * receives an anchor's props and the replacement renders an `<a>`.
   */
  render?: ElementRender<'div', SelectableState> | undefined;
  /** The tab's label. */
  children?: ReactNode;
  /** The tab's text in an overflow menu, a rename field and a drag, when its label is not plain text. */
  textValue?: string | undefined;
  /** A decorative icon before the label. */
  icon?: IconSource;
  /** A count after the label. Zero, negative and non-finite values show nothing. */
  count?: number | null | undefined;
  /** Counts above this show as `<max>+`. Defaults to 99. */
  countMax?: number | undefined;
  /** Count appearance. Defaults to `subtle`. */
  countVariant?: BadgeCountVariant | undefined;
  /** The tab's accessible description while it shows a count. Defaults to the provider's `itemCount`. */
  countLabel?: string | undefined;
}

/** The drag and drop of a movable tab: its element's props, ref and states. */
interface TabDrag {
  dragProps: object;
  ref: RefObject<HTMLElement | null>;
  isDragging: boolean;
  dropPosition: TabDropPosition | null;
}

interface TabItemProps extends TabsTriggerProps {
  actions: TabActions;
  drag?: TabDrag | undefined;
}

type TabRender = NonNullable<TabsTriggerProps['render']>;
type TabElementProps = JSX.IntrinsicElements['div'] | JSX.IntrinsicElements['a'];

/** Whether a tab refuses focus: on its own, through the list's `disabledKeys`, or with the list. */
function useIsTabDisabled(key: Key | undefined, isDisabled: boolean | undefined): boolean {
  const shared = useContext(TabsSharedContext);
  return isDisabled === true || (key !== undefined && isTabDisabled(shared, key));
}

/** Merges the props a list adds into the tab's element, handing the result to the caller's `render`. */
// oxlint-disable-next-line quality/no-object-parameters -- the props a React Aria list adds, merged without reading them
function renderWithProps(render: TabRender | undefined, extra: object): TabRender {
  return (props, state) => {
    const merged = mergeProps(props, extra);
    if (render) return render(merged, state);
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- merged props with href are link props for the anchor
    return 'href' in merged ? <a {...(merged as NativeProps<'a'>)} /> : <div {...merged} />;
  };
}

/** A tab's plain-text name: its `textValue`, or a label that is plain text. */
function readTabText(textValue: string | undefined, children: ReactNode): string | undefined {
  return textValue ?? (typeof children === 'string' ? children : undefined);
}

/** The building block draws a tab with `href` as an `<a>`; its props reach the caller's `render`. */
function toTabRender(render: TabRender | undefined) {
  return render
    ? (props: TabElementProps, state: SelectableState) =>
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- React Aria hands tab props for the div a custom render draws
        render(props as JSX.IntrinsicElements['div'], state)
    : undefined;
}

/** The props a list's actions add to the element of the tab `key`. */
function useTabActionProps(
  actions: TabActions,
  {
    key,
    isDisabled,
    isPinned,
    isRemovable,
    drag,
    onContextMenu,
  }: {
    key: Key | undefined;
    isDisabled: boolean;
    isPinned: boolean | undefined;
    isRemovable: boolean | undefined;
    drag: TabDrag | undefined;
    onContextMenu: TabsTriggerProps['onContextMenu'];
  },
) {
  const menuTarget = useTabMenuTarget(actions.menu, { tabKey: key, isDisabled, onContextMenu });
  const { rename, removal } = actions;
  if (key === undefined) return { menuTarget, extra: null, onRemove: undefined };
  const onRemove =
    removal && !isPinned && isRemovable !== false ? () => removal.remove(key) : undefined;
  const keyShortcuts = joinIds(onRemove && 'Delete', actions.keyShortcuts);
  const extra = mergeProps(
    drag ? { ...drag.dragProps, ref: drag.ref } : {},
    menuTarget ?? {},
    rename && !isDisabled ? { onDoubleClick: () => rename.start(key) } : {},
    keyShortcuts ? { 'aria-keyshortcuts': keyShortcuts } : {},
  );
  return { menuTarget, onRemove, extra: Object.keys(extra).length > 0 ? extra : null };
}

function TabItem({
  actions,
  drag,
  children,
  textValue,
  icon,
  count,
  isPinned,
  isRemovable,
  countMax = 99,
  countLabel,
  countVariant,
  render,
  className,
  onContextMenu,
  ...rest
}: TabItemProps): ReactElement {
  const countId = useId();
  const key = rest.id;
  const isDisabled = useIsTabDisabled(key, rest.isDisabled);
  const { rename } = actions;
  const { menuTarget, extra, onRemove } = useTabActionProps(actions, {
    key,
    isDisabled,
    isPinned,
    isRemovable,
    drag,
    onContextMenu,
  });
  const shown = normalizeCount(count) || null;
  const describedBy =
    shown === null ? rest['aria-describedby'] : joinIds(rest['aria-describedby'], countId);
  const name = readTabText(textValue, children);
  // React Aria reads `textValue` from a collection item's props for its overflow menu entry.
  const text = { textValue: name };

  return (
    <AriaTab
      {...rest}
      {...text}
      {...dataAttributes({
        dragging: drag?.isDragging,
        dropPosition: drag?.dropPosition,
        renaming: rename !== null && key !== undefined && rename.editingKey === key,
      })}
      onContextMenu={menuTarget ? undefined : onContextMenu}
      {...hooks.slot('tab', { pinned: isPinned, removable: Boolean(onRemove) }, className)}
      aria-describedby={describedBy}
      render={toTabRender(extra ? renderWithProps(render, extra) : render)}
    >
      <SelectionIndicator className={hooks.slotClass('indicator')} />
      {icon ? <Icon {...toIconProps(icon)} className={hooks.slotClass('icon')} /> : null}
      <span
        {...hooks.slot('label', { label: typeof children === 'string' ? children : undefined })}
      >
        {children}
      </span>
      {shown === null ? null : (
        <TabCount
          id={countId}
          count={shown}
          countMax={countMax}
          countLabel={countLabel}
          countVariant={countVariant}
        />
      )}
      {onRemove ? <TabRemoveMark onRemove={onRemove} /> : null}
    </AriaTab>
  );
}

/** A tab of a reorderable list: it drags, and takes drops of the list's other tabs. */
function MovableTab({ reorder, ...props }: TabItemProps & { reorder: TabReorder; id: Key }) {
  const ref = useRef<HTMLElement | null>(null);
  const isRenaming = props.actions.rename?.editingKey === props.id;
  const isDisabled = useIsTabDisabled(props.id, props.isDisabled) || isRenaming;
  const textValue =
    readTabText(props.textValue, props.children) ?? String(fromCollectionKey(props.id));
  const drag = useTabDrag({ tabKey: props.id, textValue, isDisabled, ref, reorder });
  return <TabItem {...props} drag={{ ...drag, ref }} />;
}

/** A label of text pieces, such as JSX's `Tab {name}`, which is a new array on every render. */
function isSameText(before: ReactNode, now: ReactNode): boolean {
  if (Object.is(before, now)) return true;
  if (!Array.isArray(before) || !Array.isArray(now) || before.length !== now.length) return false;
  return now.every(
    (piece, index) =>
      (typeof piece === 'string' || typeof piece === 'number') && Object.is(piece, before[index]),
  );
}

/** Equal props, with a label of the same text pieces counting as the same label. */
function areTabPropsEqual(before: TabsTriggerProps, now: TabsTriggerProps): boolean {
  const { children, ...rest } = now;
  const { children: previous, ...earlier } = before;
  return isSameText(previous, children) && isShallowEqual(earlier, rest);
}

/**
 * One tab. With `href` it renders a link that navigates through the provider's router
 * (`UiProvider` `navigate`) when selected. In a list that takes them it draws a close mark, renames
 * in place, drags and opens a menu of its actions. A tab drawn again with equal props renders
 * nothing, also for a label of text pieces made again: React Aria rebuilds its collection, and
 * commits once more, for every collection item that renders with a new props object.
 */
export const TabsTrigger = /* @__PURE__ */ memo(function TabsTrigger({
  id,
  ...props
}: TabsTriggerProps): ReactElement {
  const actions = useContext(TabActionsContext);
  const { reorder } = actions;
  // The list's actions, its panels and its selection all work on the collection key.
  const key = toCollectionItemKey(id);
  return reorder && key !== undefined ? (
    <MovableTab {...props} id={key} actions={actions} reorder={reorder} />
  ) : (
    <TabItem {...props} id={key} actions={actions} />
  );
}, areTabPropsEqual);

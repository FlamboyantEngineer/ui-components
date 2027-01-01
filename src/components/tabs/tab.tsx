'use client';

import {
  type JSX,
  memo,
  type MouseEvent,
  type ReactElement,
  type ReactNode,
  type RefObject,
  useContext,
  useId,
} from 'react';
import type { AriaLabellingProps } from '../../core/events.js';
import { dataAttributes } from '../../core/hooks.js';
import type {
  BaseProps,
  Key,
  NativeProps,
  RefProps,
  SelectableState,
  Tone,
} from '../../core/props.js';
import { SelectionIndicator, Tab as AriaTab } from '../../primitives/index.js';
import { normalizeCount } from '../../utils/count.js';
import { isShallowEqual } from '../../utils/is-shallow-equal.js';
import { joinIds } from '../../utils/join-ids.js';
import { mergeProps } from '../../utils/merge-props.js';
import type { ElementRender } from '../../utils/render-element.js';
import { toCollectionItemKey } from '../../utils/to-collection-key.js';
import type { BadgeCountVariant } from '../badge/badge.js';
import { Icon, type IconSource, toIconProps } from '../icon/icon.js';
import { StatusDot } from '../status-dot/status-dot.js';
import { type TabActions, TabActionsContext, useIsTabDisabled } from './tab-actions.js';
import { tabsHooks as hooks } from './tab-hooks.js';
import { TabCount, TabRemoveMark } from './tab-parts.js';
import type { TabDropPosition } from './tab-reorder.js';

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
  /**
   * A dot in a tone before the label, such as for unsaved changes. Its description is read as part
   * of the tab's description.
   */
  status?: TabStatus | null | undefined;
}

/** The state a tab's dot marks: its tone and the words the tab's description reads. */
export interface TabStatus {
  /** Defaults to `info`. */
  tone?: Tone | undefined;
  description: string;
}

/** The drag and drop of a movable tab: its element's props, ref and states. */
interface TabDrag {
  dragProps: object;
  ref: RefObject<HTMLElement | null>;
  isDragging: boolean;
  dropPosition: TabDropPosition | null;
}

export interface TabItemProps extends TabsTriggerProps {
  actions: TabActions;
  drag?: TabDrag | undefined;
  /** The props that open the list's menu from the tab. */
  menuTarget?: object | undefined;
}

type TabRender = NonNullable<TabsTriggerProps['render']>;
type TabElementProps = JSX.IntrinsicElements['div'] | JSX.IntrinsicElements['a'];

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
export function readTabText(
  textValue: string | undefined,
  children: ReactNode,
): string | undefined {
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

/** A middle click on a removable tab, or on its close mark, closes it (UIC-TABS-2.8). */
function middleClickCloses(onRemove: () => void) {
  return {
    onMouseDown: (event: MouseEvent) => {
      // Keeps the browser from starting its scroll mode on the press.
      if (event.button === 1) event.preventDefault();
    },
    onAuxClick: (event: MouseEvent) => {
      if (event.button !== 1) return;
      // A linked tab is an anchor, whose middle click would open its link elsewhere.
      event.preventDefault();
      onRemove();
    },
  };
}

/** The props a list's actions add to the element of a tab. */
function readTabActionProps({
  id: key,
  actions: { rename, removal, keyShortcuts },
  isDisabled,
  isPinned,
  isRemovable,
  drag,
  menuTarget = {},
}: TabItemProps) {
  if (key === undefined) return { extra: null, onRemove: undefined };
  const onRemove =
    removal && !isPinned && isRemovable !== false ? () => removal.remove(key) : undefined;
  const chords = joinIds(onRemove && 'Delete', keyShortcuts);
  const extra = mergeProps(
    drag ? { ...drag.dragProps, ref: drag.ref } : {},
    onRemove ? middleClickCloses(onRemove) : {},
    menuTarget,
    rename && !isDisabled ? { onDoubleClick: () => rename.start(key) } : {},
    chords ? { 'aria-keyshortcuts': chords } : {},
  );
  return { onRemove, extra: Object.keys(extra).length > 0 ? extra : null };
}

/** A tab as its list draws it: its label, icon and count, and the marks and props of its actions. */
export function TabItem(props: TabItemProps): ReactElement {
  const {
    actions,
    drag,
    menuTarget: _menuTarget,
    children,
    textValue,
    icon,
    count,
    isPinned,
    isRemovable: _isRemovable,
    countMax = 99,
    countLabel,
    countVariant,
    status,
    render,
    className,
    ...rest
  } = props;
  const countId = useId();
  const statusId = useId();
  const key = rest.id;
  const isDisabled = useIsTabDisabled(key, rest.isDisabled);
  const { rename } = actions;
  const { extra, onRemove } = readTabActionProps({ ...props, isDisabled });
  const shown = normalizeCount(count) || null;
  const describedBy = joinIds(
    rest['aria-describedby'],
    status ? statusId : undefined,
    shown === null ? undefined : countId,
  );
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
      {...hooks.slot('tab', { pinned: isPinned, removable: Boolean(onRemove) }, className)}
      aria-describedby={describedBy}
      render={toTabRender(extra ? renderWithProps(render, extra) : render)}
    >
      <SelectionIndicator className={hooks.slotClass('indicator')} />
      {status ? (
        <>
          <StatusDot
            className={hooks.slotClass('status')}
            tone={status.tone}
            description={status.description}
            isDescribedElsewhere
          />
          <span id={statusId} hidden>
            {status.description}
          </span>
        </>
      ) : null}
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
  // The list's actions, its panels and its selection all work on the collection key.
  const key = toCollectionItemKey(id);
  if (key === undefined || !actions.Tab) return <TabItem {...props} id={key} actions={actions} />;
  return <actions.Tab {...props} id={key} actions={actions} />;
}, areTabPropsEqual);

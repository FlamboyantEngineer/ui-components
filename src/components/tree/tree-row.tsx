'use client';

// The anatomy of one tree row, inside React Aria's row content.
import { memo, type ReactNode } from 'react';
import { type GlyphComponent, MinusGlyph, PlusGlyph } from '../../core/glyphs.js';
import type { Key } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings, contentStrings } from '../../core/strings/index.js';
import { Button as AriaButton } from '../../primitives/index.js';
import { isEmptyNode } from '../../utils/is-empty-node.js';
import { isShallowEqual } from '../../utils/is-shallow-equal.js';
import { keepControlFocusReturn } from '../../utils/keep-control-focus-return.js';
import { useFocusHandover } from '../../utils/use-focus-handover.js';
import { Checkbox } from '../checkbox/checkbox.js';
import { DragHandle } from '../drag-handle/drag-handle.js';
import { useExpandGlyph } from '../expand-toggle/expand-toggle.js';
import { Icon, toIconProps } from '../icon/icon.js';
import { InlineError } from '../inline-error/inline-error.js';
import { StatusDot } from '../status-dot/status-dot.js';
import { TextMatch } from '../text-match/text-match.js';
import { treeHooks as hooks } from './tree-hooks.js';
import type { TreeRowOptions } from './tree-item.js';
import type { TreeExpandGlyph, TreeItemData, TreeItemState } from './tree-props.js';
import {
  isCurrentRow,
  isRowMovable,
  type TreeRowStore,
  useTreeRowState,
} from './tree-row-states.js';

/** What every row's content reads: the tree's options and the store of its row states. */
export type RowContentOptions<T extends TreeItemData> = Pick<
  TreeRowOptions<T>,
  | 'getTextValue'
  | 'getIcon'
  | 'renderLabel'
  | 'renderMeta'
  | 'renderActions'
  | 'renderLeadingActions'
  | 'getStatus'
  | 'expandGlyph'
  | 'checkboxSelection'
  | 'hasStateMark'
> & { hasReorder: boolean; store: TreeRowStore<T> };

/** A row's state from React Aria and the owner's new mark; the row reads whether it is current. */
export type TreeRowValues = Omit<TreeItemState, 'isCurrent'>;

/** The expand glyph: the shared chevron, pointing to the inline end while collapsed, or plus-minus. */
function useTreeExpandGlyph(glyph: TreeExpandGlyph, isExpanded: boolean): GlyphComponent {
  const chevron = useExpandGlyph(isExpanded);
  if (glyph === 'chevron') return chevron;
  return isExpanded ? MinusGlyph : PlusGlyph;
}

/** The expand button of a row with children, or a spacer holding its place. */
function TreeExpandButton({ state, glyph }: { state: TreeItemState; glyph: TreeExpandGlyph }) {
  const strings = useText(commonStrings, contentStrings);
  const icon = useTreeExpandGlyph(glyph, state.isExpanded);
  if (!state.hasChildItems) return <span {...hooks.slot('expand-spacer')} aria-hidden="true" />;
  return (
    <AriaButton
      slot="chevron"
      className={hooks.slotClass('expand')}
      aria-label={state.isExpanded ? strings.collapse : strings.expand}
    >
      <Icon icon={icon} size="sm" />
    </AriaButton>
  );
}

/** The label slot: the caller's label, the marked text value, or the name field while renaming. */
function TreeRowLabel<T extends TreeItemData>(props: {
  item: T;
  state: TreeItemState;
  options: RowContentOptions<T>;
}) {
  const { item, state, options } = props;
  const { renderLabel, getTextValue } = options;
  // Only the row being renamed reads the rename, which changes with every draft.
  const rename = useTreeRowState(options.store, (states) =>
    states.rename?.editingKey === item.id ? states.rename : null,
  );
  let label: ReactNode;
  if (rename) label = rename.renderEditor(item);
  else if (renderLabel) label = renderLabel(item, state);
  else label = <TextMatch>{getTextValue(item)}</TextMatch>;
  return <div {...hooks.slot('label')}>{label}</div>;
}

/** Why loading a branch's children failed, with a retry, in the row. */
function TreeLoadError<T>({ store, itemKey }: { store: TreeRowStore<T>; itemKey: Key }) {
  const error = useTreeRowState(store, (states) => states.loads?.errorOf(itemKey) ?? null);
  const ref = useFocusHandover<HTMLDivElement>((parent) =>
    parent?.closest<HTMLElement>('[role="row"]'),
  );
  if (!error) return null;
  return (
    <InlineError
      ref={ref}
      className={hooks.slotClass('load-error')}
      onRetry={() => store.get().loads?.load(itemKey, 'retry')}
    >
      {error}
    </InlineError>
  );
}

interface TreeRowContentProps<T extends TreeItemData> {
  item: T;
  values: TreeRowValues;
  hasCheckbox: boolean;
  options: RowContentOptions<T>;
}

/** Whether a row's content draws the same: React Aria hands every row new values on any change. */
function isSameRowContent<T extends TreeItemData>(
  previous: TreeRowContentProps<T>,
  next: TreeRowContentProps<T>,
): boolean {
  return (
    previous.item === next.item &&
    previous.hasCheckbox === next.hasCheckbox &&
    previous.options === next.options &&
    isShallowEqual(previous.values, next.values)
  );
}

/**
 * One row's anatomy: drag handle, expand button or spacer, leading actions, selection checkbox,
 * state mark, icon, label, new mark, meta, load error, status dot and actions.
 */
function TreeRowContentElement<T extends TreeItemData>(props: TreeRowContentProps<T>) {
  const { item, values, options } = props;
  const { store } = options;
  const isCurrent = useTreeRowState(store, (states) => isCurrentRow(states.currentKey, item.id));
  const isIndeterminate = useTreeRowState(store, (states) => states.isIndeterminate(item.id));
  const isMovable = useTreeRowState(store, (states) => isRowMovable(states, item.id));
  const state: TreeItemState = { ...values, isCurrent };
  const icon = options.getIcon?.(item, state);
  const meta = options.renderMeta?.(item, state);
  const actions = options.renderActions?.(item, state);
  const leading = options.renderLeadingActions?.(item, state);
  const status = options.getStatus?.(item);
  return (
    <>
      {options.hasReorder ? (
        <DragHandle className={hooks.slotClass('drag-handle')} isDisabled={!isMovable} />
      ) : null}
      <TreeExpandButton state={state} glyph={options.expandGlyph} />
      {isEmptyNode(leading) ? null : (
        <span ref={keepControlFocusReturn} {...hooks.slot('leading-actions')}>
          {leading}
        </span>
      )}
      {props.hasCheckbox ? (
        <Checkbox
          size="sm"
          slot="selection"
          className={hooks.slotClass('checkbox')}
          isIndeterminate={isIndeterminate}
        />
      ) : null}
      {options.hasStateMark ? <span {...hooks.slot('state-mark')} aria-hidden="true" /> : null}
      {!icon ? null : <Icon {...toIconProps(icon)} className={hooks.slotClass('icon')} />}
      <TreeRowLabel item={item} state={state} options={options} />
      {state.isNew ? <span {...hooks.slot('new-mark')} aria-hidden="true" /> : null}
      {isEmptyNode(meta) ? null : <span {...hooks.slot('meta')}>{meta}</span>}
      <TreeLoadError store={store} itemKey={item.id} />
      {status ? (
        <StatusDot
          className={hooks.slotClass('status')}
          tone={status.tone}
          description={status.description}
          isDescribedElsewhere
        />
      ) : null}
      {isEmptyNode(actions) ? null : (
        <span ref={keepControlFocusReturn} {...hooks.slot('actions')}>
          {actions}
        </span>
      )}
    </>
  );
}

/**
 * A row's content, drawn again only when its item, its values or the tree's options change, or
 * one of its own row states does.
 */
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- memo drops the generic parameter; the props are the same
export const TreeRowContent = /* @__PURE__ */ memo(
  TreeRowContentElement,
  isSameRowContent,
) as typeof TreeRowContentElement;

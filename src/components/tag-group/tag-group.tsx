'use client';

import {
  createContext,
  memo,
  type ReactElement,
  type ReactNode,
  useCallback,
  useContext,
  useId,
} from 'react';
import { useDataSlotHooks } from '../../core/data-slot-names.js';
import type { AriaLabellingProps, SelectionProps } from '../../core/events.js';
import { CloseGlyph } from '../../core/glyphs.js';
import type { BaseProps, Key, RefProps, Size, Tone } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { fieldStrings } from '../../core/strings/index.js';
import {
  Button as AriaButton,
  type ListState,
  TagGroup as AriaTagGroup,
  TagList,
} from '../../primitives/index.js';
import {
  fromCollectionSelection,
  toCollectionSelectionProps,
} from '../../utils/collection-selection.js';
import { FreeControls } from '../../utils/free-controls.js';
import { keyCollectionChildren } from '../../utils/key-collection-children.js';
import { toCollectionItemKey } from '../../utils/to-collection-key.js';
import { useHeldSelection } from '../../utils/use-held-selection.js';
import { useLatest } from '../../utils/use-latest.js';
import { useScopedDisabled, useScopedReadOnly } from '../field/field.js';
import { Icon } from '../icon/icon.js';
import { tagGroupHooks } from './tag-group-hooks.js';
import { TagRemoveContext, TagRow } from './tag-row.js';

export type TagGroupSize = Extract<Size, 'sm' | 'md' | 'lg'>;

export interface TagGroupProps<T extends object>
  extends BaseProps, RefProps<HTMLDivElement>, AriaLabellingProps, SelectionProps {
  /** The data to render a tag for each of, with `children` as a function. */
  items?: Iterable<T> | undefined;
  /** The tags: `Tag` elements, or a function that renders the `Tag` of each of `items`. */
  children: ReactNode | ((item: T) => ReactElement);
  /** Values that, when they change, redraw the tags drawn from `items`. */
  dependencies?: readonly unknown[] | undefined;
  /** Lets the tags be removed; called with the keys to remove. */
  onRemove?: ((keys: Set<Key>) => void) | undefined;
  /** Scale. Defaults to `md`. */
  size?: TagGroupSize | undefined;
  /** The tone of every tag that sets none. Defaults to `neutral`. */
  tone?: Tone | undefined;
  /** Shown in the list while it holds no tag. */
  emptyState?: ReactNode;
  /**
   * Shows the tags without letting the reader remove or pick them. Defaults to the read-only property panel around it;
   * `false` keeps it usable there.
   */
  isReadOnly?: boolean | undefined;
}

// A tag's `id` is its collection key, which may also be a number.
export interface TagProps extends Omit<BaseProps, 'id'>, RefProps<HTMLDivElement> {
  /** Identity content uses its leading avatar as the pill's outer edge. Plain labels need none. */
  variant?: 'default' | 'identity' | undefined;
  /** The tag's key in the group. */
  id?: Key | undefined;
  /** The tag's content. Give `textValue` when it is not plain text. */
  children: ReactNode;
  /** The tag's name, when its content is not plain text. */
  textValue?: string | undefined;
  /** Leaves the tag out of the keyboard path and of removal. */
  isDisabled?: boolean | undefined;
  /** The tag's tone. Defaults to the group's. */
  tone?: Tone | undefined;
}

/** A read-only group's answer to a pick: the selection stays as it is. */
function keepSelection() {}

/**
 * Whether the list holds tags and none can take focus. React Aria makes a list a tab stop that hands
 * focus to a tag, so this one would keep it, on a list that does nothing.
 */
function hasOnlyDisabledTags({ collection, selectionManager }: ListState<unknown>): boolean {
  for (const key of collection.getKeys()) if (!selectionManager.isDisabled(key)) return false;
  return collection.size > 0;
}

const ToneContext = createContext<Tone>('neutral');

/**
 * A focusable collection of tags (React Aria `TagGroup`): the arrow keys move between tags, and with
 * `onRemove` each tag offers a remove button and Delete and Backspace remove the focused tag.
 * Without `onRemove` the tags stay focusable and offer no removal. Memoized: a parent render with the
 * same props renders no tag.
 */
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- memo drops the generic signature; the wrapped component keeps it
export const TagGroup = /* @__PURE__ */ memo(function TagGroup<T extends object>({
  children,
  items,
  dependencies,
  size = 'md',
  tone = 'neutral',
  emptyState,
  className,
  selectedKeys,
  defaultSelectedKeys,
  disabledKeys,
  onSelectionChange,
  onRemove: ownRemove,
  isReadOnly: ownReadOnly,
  ...rest
}: TagGroupProps<T>) {
  const hooks = useDataSlotHooks(tagGroupHooks);
  const isReadOnly = useScopedReadOnly(ownReadOnly);
  const onRemove = isReadOnly ? undefined : ownRemove;
  const remove = useStableRemove(onRemove);
  const selection = useHeldSelection({
    selectionMode: rest.selectionMode,
    selectedKeys,
    defaultSelectedKeys,
    onSelectionChange,
  });
  return (
    <AriaTagGroup
      {...rest}
      {...hooks.root({ className, props: rest, data: { size, readonly: isReadOnly } })}
      {...toCollectionSelectionProps({
        ...selection,
        disabledKeys,
        onSelectionChange: isReadOnly ? keepSelection : selection.onSelectionChange,
      })}
      onRemove={onRemove && ((keys) => onRemove(fromCollectionSelection(keys)))}
    >
      <TagRemoveContext value={remove}>
        <ToneContext value={tone}>
          <TagList
            className={hooks.slotClass('list')}
            items={items}
            dependencies={dependencies}
            render={(domProps, { state }) => (
              <div {...domProps} tabIndex={hasOnlyDisabledTags(state) ? -1 : domProps.tabIndex} />
            )}
            renderEmptyState={
              emptyState !== undefined
                ? () => <span {...hooks.slot('empty')}>{emptyState}</span>
                : undefined
            }
          >
            {keyCollectionChildren(children)}
          </TagList>
        </ToneContext>
      </TagRemoveContext>
    </AriaTagGroup>
  );
}) as <T extends object>(props: TagGroupProps<T>) => ReactElement;

/**
 * The group's removal for its tags: one function for the group's life while it removes tags, so a
 * new `onRemove` on every render reaches no tag.
 */
function useStableRemove(onRemove: TagGroupProps<object>['onRemove']) {
  const latest = useLatest(onRemove);
  const remove = useCallback(
    (keys: Set<Key>) => latest.current?.(fromCollectionSelection(keys)),
    [latest],
  );
  return onRemove ? remove : null;
}

interface TagContentProps {
  /** The tag's content. */
  label: ReactNode;
  itemKey: Key;
  isRemovable: boolean;
  rowId: string;
}

/**
 * A tag's label and remove button. Memoized, so a tag rendered again with the same content, such as
 * every tag when its list renders again, ends here.
 */
const TagContent = /* @__PURE__ */ memo(function TagContent({
  label,
  itemKey,
  isRemovable,
  rowId,
}: TagContentProps) {
  const hooks = useDataSlotHooks(tagGroupHooks);
  const strings = useText(fieldStrings);
  const onRemove = useContext(TagRemoveContext);
  const buttonId = useId();
  return (
    <>
      <span {...hooks.slot('label')}>
        <FreeControls>{label}</FreeControls>
      </span>
      {isRemovable ? (
        // The library's `Button` without its tooltip and action state, which a remove button never
        // uses: the same element, hooks and name, at a fraction of the cost per tag.
        <AriaButton
          id={buttonId}
          aria-label={strings.remove}
          aria-labelledby={`${buttonId} ${rowId}`}
          onPress={() => onRemove?.(new Set([itemKey]))}
          className={`ui-button ${hooks.slotClass('remove')}`}
          data-slot={hooks.dataSlot('remove') ?? 'button'}
          data-size="xs"
          data-align="center"
          data-variant="bare"
          data-content="icon"
        >
          <Icon icon={CloseGlyph} className="ui-button__icon" />
        </AriaButton>
      ) : null}
    </>
  );
});

/**
 * One tag of a `TagGroup`. In a group with `onRemove` an enabled tag ends with a remove button,
 * named by the provider's `remove` string read with the tag's name.
 */
export function Tag({
  id,
  children,
  tone,
  textValue,
  variant = 'default',
  className,
  isDisabled: ownDisabled,
  ...rest
}: TagProps) {
  const hooks = useDataSlotHooks(tagGroupHooks);
  const isDisabled = useScopedDisabled(ownDisabled);
  const groupTone = useContext(ToneContext);
  return (
    <TagRow
      {...rest}
      isDisabled={isDisabled || undefined}
      id={toCollectionItemKey(id)}
      {...hooks.slot('tag', { tone: tone ?? groupTone, variant }, className)}
      textValue={textValue ?? (typeof children === 'string' ? children : undefined)}
    >
      {({ isRemovable, rowId, itemKey }) => (
        <TagContent label={children} itemKey={itemKey} isRemovable={isRemovable} rowId={rowId} />
      )}
    </TagRow>
  );
}

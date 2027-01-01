import type { KeyboardEvent, MouseEvent, ReactNode, Ref } from 'react';
import type {
  AriaLabellingProps,
  CollectionHandle,
  CollectionSelectionProps,
  ExpansionProps,
} from '../../core/events.js';
import type { BaseProps, Key, LoadingState, RefProps, Size, Tone } from '../../core/props.js';
import type { TreeMoveItem } from '../../utils/tree-reorder.js';
import type { IconSource } from '../icon/icon.js';
import type { MenuEntry } from '../menu/menu.js';
import type { TreeReorderOptions } from './use-tree-reorder.js';

/** Reveals rows and refreshes branches by the owner's item ids. */
export interface TreeHandle extends CollectionHandle {
  /** Requests fresh children without expanding the branch. */
  reloadChildren: (key: Key) => void;
  /** Requests fresh children for every expanded branch. */
  reloadExpanded: () => void;
}

/** One request to the owner of a tree's children. */
export interface TreeLoadContext {
  /** Aborted when the request is no longer current. Check before publishing children. */
  signal: AbortSignal;
  /** First visible load, re-expansion, handle request, or a press on Retry. */
  reason: 'initial' | 'expand' | 'reload' | 'retry';
}

/** The minimal shape of a tree item: a key unique in the tree, and optional children. */
export type TreeItemData = TreeMoveItem<unknown>;

/**
 * A category section of top-level items: a heading row drawn above them. The heading is a label,
 * not a row the reader selects, activates or expands.
 */
export interface TreeSectionData {
  /** Unique among the tree's sections; items never share it. */
  id: Key;
  /** The heading row's content, which also names the section's group of rows. */
  label: ReactNode;
}

/** A row's state, passed to the render callbacks. */
export interface TreeItemState {
  /** Whether the row's children are shown. */
  isExpanded: boolean;
  /** Whether the row has children, loaded or not. */
  hasChildItems: boolean;
  /** The row's depth, from 1. */
  level: number;
  isSelected: boolean;
  isDisabled: boolean;
  /** Whether the row has keyboard focus. */
  isFocusVisible: boolean;
  /** Whether the row is the current page or item. */
  isCurrent: boolean;
  /** Whether the owner marks the row as new (`isItemNew`). */
  isNew: boolean;
}

/** How the stylesheet marks the current row: a tint, bold or underlined text, or a small dot or caret. */
export type TreeCurrentMark = 'tint' | 'bold' | 'underline' | 'dot' | 'caret';
/** How the stylesheet marks selected rows: a tint, or a small dot or caret. */
export type TreeSelectedMark = 'tint' | 'dot' | 'caret';
/** The small glyph that marks a new row after its label. */
export type TreeNewMark = 'dot' | 'caret';

/** The marks of the current, selected and new rows, published on the tree for the stylesheet. */
export interface TreeMarks {
  /** Defaults to `tint`. */
  current?: TreeCurrentMark | undefined;
  /** Defaults to `tint`. */
  selected?: TreeSelectedMark | undefined;
  /** Defaults to `dot`. */
  new?: TreeNewMark | undefined;
}

/** `chevron` draws chevron-right and chevron-down; `plus-minus` draws plus and minus. */
export type TreeExpandGlyph = 'chevron' | 'plus-minus';
export type TreeSize = Extract<Size, 'sm' | 'md' | 'lg'>;
/** The state a row's dot marks: its tone and the words the row's description reads. */
export interface TreeStatus {
  /** Defaults to `info`. */
  tone?: Tone | undefined;
  description: string;
}

/**
 * A row for an item that is not there yet, first under its parent, with a field for its name. The
 * owner holds it until the reader creates the item or gives up (UIC-TREE-10).
 */
export interface TreeDraft {
  /** The row the item goes under, which opens for it with every row above it; the top without one. */
  parentId?: Key | null | undefined;
  /** The name field's accessible name, such as "File name". */
  label: string;
  /** What the empty field shows, such as "notes.txt". */
  placeholder?: string | undefined;
  /** The name to start from, selected so that typing replaces it. Defaults to empty. */
  defaultText?: string | undefined;
  /** The icon before the field, where rows have theirs. */
  icon?: IconSource;
  /** Why the owner refused the name, shown under the field until the reader types. */
  error?: string | null | undefined;
  /** Adds a create and a cancel button after the field, with these accessible names. */
  buttons?: { create: string; cancel: string } | undefined;
}

/** What the reader did with a draft: create the item under a trimmed, never blank name, or drop it. */
export type TreeDraftAction = { type: 'create'; name: string } | { type: 'cancel' };

/** `picker` is a tree the reader chooses one row from; the stylesheet greys out rows that cannot be chosen. */
export type TreeVariant = 'default' | 'picker';

export interface TreeProps<T extends TreeItemData>
  extends
    BaseProps,
    AriaLabellingProps,
    CollectionSelectionProps,
    ExpansionProps,
    RefProps<HTMLDivElement> {
  /** Top-level items. Each item's `id` must be unique in the whole tree. */
  items: readonly T[];
  /** Called with the key of the row the reader activates. */
  onAction?: ((key: Key) => void) | undefined;
  /** The activated item and row. Use replace selection for click to select and double-click to activate. */
  onItemActivate?: ((item: T, row: HTMLDivElement) => void) | undefined;
  /** Sees a row's double-click before activation. Prevent its default to claim it. */
  onItemDoubleClick?: ((item: T, event: MouseEvent<HTMLDivElement>) => void) | undefined;
  /** Context menu entries for every row or per item. An empty list leaves the browser's menu. */
  itemMenu?: readonly MenuEntry[] | ((item: T) => readonly MenuEntry[]) | undefined;
  /** The chosen entry, its item and the row to anchor a further action to. */
  onItemMenuAction?: ((key: Key, item: T, row: HTMLDivElement) => void) | undefined;
  /**
   * Ends every row's context menu with Expand all and Collapse all while the tree has a branch.
   * Defaults to true; `false` leaves only `itemMenu`.
   */
  expansionMenu?: boolean | undefined;
  /** Plain text for an item: its accessible name and the text typeahead matches. */
  getTextValue: (item: T) => string;
  /**
   * Groups the top-level items into category sections, each under its own heading row, in the order
   * their first item comes. An item without a section shows before the first section. Sectioned
   * trees do not reorder: `reorder` is ignored while this is set.
   */
  getSection?: ((item: T) => TreeSectionData | undefined) | undefined;
  /** Children of an item. Defaults to its `children` property. */
  getChildren?: ((item: T) => readonly T[] | undefined) | undefined;
  /** Whether an item without loaded children has some, so it can be expanded to load them. */
  hasChildItems?: ((item: T) => boolean) | undefined;
  /** Whether an expanded item's children are loading: a loading row shows below it. */
  isItemPending?: ((item: T) => boolean) | undefined;
  /** Also refresh loaded branches when they expand. Keep hasChildItems true for empty branches. */
  refreshOnExpand?: boolean | undefined;
  /** Loads or refreshes a branch. Publish the children through items unless the signal aborted. */
  // oxlint-disable-next-line quality/no-unknown-returns -- the tree awaits a returned promise for its loading state and reads nothing from it; any function the host has fits
  onLoadChildren?: ((item: T, context: TreeLoadContext) => unknown) | undefined;
  /** Makes the row itself a link. Navigation goes through the provider's `navigate` when set. */
  getHref?: ((item: T) => string | undefined) | undefined;
  /** The row that is the current page or item: `aria-current` and `data-current`. */
  currentKey?: Key | null | undefined;
  /** Whether the owner marks an item as new: the row draws a new mark and is described as new. */
  isItemNew?: ((item: T) => boolean) | undefined;
  /** How the current, selected and new rows are marked. */
  marks?: TreeMarks | undefined;
  /** An imported icon component or rendered element before the label. */
  getIcon?: ((item: T, state: TreeItemState) => IconSource) | undefined;
  /** The label. Defaults to the text value. */
  renderLabel?: ((item: T, state: TreeItemState) => ReactNode) | undefined;
  /** Secondary text after the label. */
  renderMeta?: ((item: T, state: TreeItemState) => ReactNode) | undefined;
  /** Trailing controls, such as icon buttons, in the row's actions slot. */
  renderActions?: ((item: T, state: TreeItemState) => ReactNode) | undefined;
  /**
   * Controls at the row's start, after the expand button, such as a visibility or lock toggle, in
   * the row's leading actions slot.
   */
  renderLeadingActions?: ((item: T, state: TreeItemState) => ReactNode) | undefined;
  /** A dot in a tone at the row's end, such as for unsaved changes, read in its description. */
  getStatus?: ((item: T) => TreeStatus | null | undefined) | undefined;
  /** Persists the uncontrolled expansion through the provider's storage under this key. */
  persistKey?: string | undefined;
  /**
   * What is loading: either value publishes `aria-busy`, and an empty tree shows a loading notice.
   */
  loadingState?: LoadingState | undefined;
  /** The notice an empty tree shows when it is not loading. Without it the tree shows nothing. */
  emptyState?: ReactNode;
  /** The expand button's glyphs. Defaults to `chevron`. */
  expandGlyph?: TreeExpandGlyph | undefined;
  /** Row size. Defaults to `sm`. */
  size?: TreeSize | undefined;
  /** Navigation tree or picker. Defaults to `default`. */
  variant?: TreeVariant | undefined;
  /** Let labels wrap instead of keeping them on one line. */
  wrap?: boolean | undefined;
  /** Opt-in reordering by drag and drop and Alt+Arrow keys. Turning it on or off keeps the rows mounted. */
  reorder?: TreeReorderOptions<T> | undefined;
  /**
   * Renders only the rows in view. Unset, a tree with more than 100 items does so unless it
   * renames in place, or its labels wrap at a set `rowHeight`; `false` always draws every row.
   */
  virtualized?: boolean | undefined;
  /**
   * How many rows a tree that virtualizes draws on the server and while hydrating, drawn in flow,
   * before it virtualizes on the client. Defaults to 20.
   */
  serverRowCount?: number | undefined;
  /** Row height in pixels for a virtualized tree. Defaults to 28, 32 or 40 by size. */
  rowHeight?: number | undefined;
  /** Receives the handle that reveals and focuses rows and refreshes branches by id. */
  handleRef?: Ref<TreeHandle> | undefined;
  /** Draws a selection checkbox in each row while the tree selects. */
  checkboxSelection?: boolean | undefined;
  /**
   * With multiple selection, a row's selection reaches its loaded descendants and a branch is
   * selected exactly when all its children are; a branch with only some selected is indeterminate.
   */
  selectionPropagation?: boolean | undefined;
  /** Shows the rows whose text value matches, with their ancestors and descendants. */
  filterText?: string | undefined;
  /** Whether a text value matches `filterText`. Defaults to holding each of its terms. */
  filter?: ((textValue: string, filterText: string) => boolean) | undefined;
  /** Renames a row from its F2 field; a promise keeps the draft pending and a rejection shows its error. */
  // oxlint-disable-next-line quality/no-unknown-returns -- the tree awaits a returned promise for its pending state and reads nothing from it; any function the host has fits
  onRename?: ((item: T, name: string) => unknown) | undefined;
  /** Whether F2 may rename a row. Defaults to every row. */
  canRename?: ((item: T) => boolean) | undefined;
  /** A row for a new item, first under its parent, while the owner holds one (UIC-TREE-10). */
  draft?: TreeDraft | null | undefined;
  /** What the reader did with the draft; the owner drops it, or keeps it with an `error`. */
  onDraftAction?: ((action: TreeDraftAction) => void) | undefined;
  /** Sees each keydown in a row before the tree does; return `true` to claim the key. */
  onItemKeyDown?: ((item: T, event: KeyboardEvent<HTMLElement>) => boolean) | undefined;
}

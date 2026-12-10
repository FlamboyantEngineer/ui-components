// Props and option vocabularies shared by every component (docs/CODING-GUIDELINES.md).

import type { ComponentPropsWithRef, JSX, Ref } from 'react';

/**
 * A value a caller `data-*` attribute can carry. Strings, numbers and booleans render as text, as
 * React renders them (`false` as `"false"`); `null` and `undefined` omit the attribute. A
 * component's own hook values (`DataValue`) differ only for `false`, which omits theirs.
 */
export type DataAttributeValue = string | number | boolean | null | undefined;

/**
 * Props every component that renders an element accepts. Component props interfaces extend it
 * (with the shared prop groups in `events.ts`) instead of redeclaring these props.
 */
export interface BaseProps {
  /** Class names appended after the component's hook classes. */
  className?: string | undefined;
  /** The root element's id. */
  id?: string | undefined;
  /** Caller `data-*` attributes, forwarded to the root element as React renders them. */
  [data: `data-${string}`]: DataAttributeValue;
}

/**
 * The `ref` a component that renders a root element accepts. Props interfaces extend it, with the
 * root's element type, instead of declaring `ref` themselves.
 */
export interface RefProps<E extends Element> {
  /** The root element. */
  ref?: Ref<E> | undefined;
}

/**
 * The native props and ref of element `E` that a component forwards to it, without those
 * `BaseProps` declares and without `style`, which components never take from callers.
 */
export type NativeProps<E extends keyof JSX.IntrinsicElements> = Omit<
  ComponentPropsWithRef<E>,
  keyof BaseProps | 'style'
>;

/**
 * The native props a container forwards to its element as they are (attributes, ARIA attributes,
 * handlers), for components whose spec says so (UIC-COMPOSITION-2.4). `dangerouslySetInnerHTML` is
 * left out: it would replace the content the component renders.
 */
export type ContainerProps<E extends keyof JSX.IntrinsicElements> = Omit<
  NativeProps<E>,
  'dangerouslySetInnerHTML'
>;

/** Block and box sizes. A component that offers fewer derives its own with `Extract<Size, …>`. */
export type Size = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

/**
 * How tightly a component packs its content, from `tight` to `comfortable`. `default` is the
 * baseline everywhere; a component takes the subset it draws.
 */
export type Density = 'tight' | 'compact' | 'default' | 'comfortable';

/** The sizes of single-line controls: every control of one size shares one height. */
export type ControlSize = Extract<Size, 'xs' | 'sm' | 'md' | 'lg'>;

/** A person's presence: what StatusLight, Avatar and UserIdentity publish and name. */
export type PresenceStatus = 'active' | 'away' | 'busy' | 'idle';

/** Semantic tones for status, feedback and emphasis. */
export type Tone = 'neutral' | 'info' | 'success' | 'warning' | 'danger';

export type Orientation = 'horizontal' | 'vertical';

/** Identifies an item in a collection (a menu item, a row, a tab, a tag). */
export type Key = string | number;

/**
 * What a collection is loading: `loading` while its content is fetched, `loadingMore` while a further
 * page loads after the items it shows. Omit it while nothing loads.
 */
export type LoadingState = 'loading' | 'loadingMore';

/** Selected keys, or `'all'` when every item is selected. */
export type Selection = 'all' | Set<Key>;

export type SelectionMode = 'none' | 'single' | 'multiple';

/** A range of numbers, as a filter keeps it; either bound may be open (`null` or left out). */
export interface NumberBounds {
  min?: number | null | undefined;
  max?: number | null | undefined;
}

/** What starts an item's pointer drag in a reorderable collection: anywhere on it, or its handle. */
export type DragTrigger = 'item' | 'handle';

/**
 * One move in a reorderable collection: the items `keys` land together, in this order, before or
 * after the item `targetKey`. A move of one item carries one key.
 */
export interface CollectionMove {
  /** The moved items, in the order they land. */
  keys: Key[];
  /** The item they land beside. */
  targetKey: Key;
  /** Which side of the target they land on. */
  position: 'before' | 'after';
}

/**
 * A collection's reordering, its `reorder` prop: the collection only reports moves, and the owner
 * applies each one and renders the result. Collections add their own rules beside these.
 */
export interface ReorderOptions<Move> {
  /** Reports one move. Apply it to the items and render them again. */
  onMove: (move: Move) => void;
  /**
   * What starts a pointer drag: anywhere on the item (`item`, the default), or only its drag handle
   * (`handle`), which leaves presses elsewhere in the item, such as in a field, to the item.
   */
  dragTrigger?: DragTrigger | undefined;
}

/** The selection modes supported by value pickers. */
export type ValueSelectionMode = Exclude<SelectionMode, 'none'>;

/** A scalar or none for one choice, an array of keys for multiple choices. */
export type SelectionValue<K extends Key, M extends ValueSelectionMode> = M extends 'multiple'
  ? K[]
  : K | null;

/** Single selection is the default. Multiple selection must be explicit to match its array value. */
export type ValueSelectionModeProps<M extends ValueSelectionMode> = M extends 'multiple'
  ? { selectionMode: 'multiple' }
  : { selectionMode?: 'single' | undefined };

/** Where an overlay opens relative to its anchor: a side, then an alignment along it. */
export type Placement =
  | 'bottom'
  | 'bottom left'
  | 'bottom right'
  | 'bottom start'
  | 'bottom end'
  | 'top'
  | 'top left'
  | 'top right'
  | 'top start'
  | 'top end'
  | 'left'
  | 'left top'
  | 'left bottom'
  | 'start'
  | 'start top'
  | 'start bottom'
  | 'right'
  | 'right top'
  | 'right bottom'
  | 'end'
  | 'end top'
  | 'end bottom';

/** The interaction states an element hands to `render` or to custom content. */
export interface InteractionState {
  /** The pointer is over the element. */
  isHovered: boolean;
  /** The element is being pressed. */
  isPressed: boolean;
  /** The element has focus, from the keyboard or the pointer. */
  isFocused: boolean;
  /** The element has keyboard focus. */
  isFocusVisible: boolean;
  /** The element cannot be used. */
  isDisabled: boolean;
}

/** The interaction states of an element that can be selected: a tab, an option, a menu item. */
export interface SelectableState extends InteractionState {
  isSelected: boolean;
}

export type SortDirection = 'ascending' | 'descending';

/** The column a collection is sorted by and the direction. */
export interface SortDescriptor {
  column: Key;
  direction: SortDirection;
}

/**
 * What a host callback may return: nothing, or a promise the component awaits for its pending and
 * error states. The component never reads the resolved value, so a host passes any async function.
 */
// oxlint-disable-next-line quality/no-unknown-returns -- the resolved value is awaited, never read; narrowing it would make hosts wrap their async functions
export type CallbackResult = void | Promise<unknown>;

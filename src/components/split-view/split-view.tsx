'use client';

import type { ReactNode, Ref } from 'react';
import type { BaseProps, ContainerProps, ControlSize, Orientation } from '../../core/props.js';
import type { ElementSize } from '../../utils/use-element-size.js';
import type { LayoutContainmentProps, LayoutSpace } from '../layout/layout.js';
import { ResizableSplitView } from './resizable-split-view.js';
import type { SplitViewPane } from './split-layout.js';
import { resolveSplitFrame, splitViewHooks as hooks } from './styling-hooks.js';
import { useSplitOrientation } from './use-split-orientation.js';

// Other components reach the standalone handle through this main module.

export type { SplitViewPane, SplitViewPaneUnit } from './split-layout.js';

/**
 * Fixed track sizes: `equal` halves, `main-sidebar` a flexible main track and a bounded sidebar,
 * `main-rail` a flexible main track and a fixed-width rail, `content-main` and `main-content` a track
 * sized to its content before or after a flexible one.
 */
export type SplitViewRatio =
  'equal' | 'main-sidebar' | 'main-rail' | 'content-main' | 'main-content';

/** Collapses, opens and resizes the panes of a resizable split. */
export interface SplitViewHandle {
  /** Collapses the pane with this ID if it is collapsible. */
  collapse: (id: string) => void;
  /** Opens the collapsed pane with this ID at the size it had before collapsing. */
  expand: (id: string) => void;
  /** Sets every pane's size in its unit, fitted to the bounds. */
  resize: (sizes: readonly number[]) => void;
}

interface SplitViewBaseProps
  extends Omit<ContainerProps<'div'>, 'children'>, BaseProps, LayoutContainmentProps {
  /** `horizontal` (the default) puts the panes side by side; `vertical` stacks them. */
  orientation?: Orientation | undefined;
  /** Choose the axis from the parent's content box. Until measured, use `orientation`. */
  getOrientation?: ((size: ElementSize) => Orientation) | undefined;
  /**
   * Whether the split draws its own frame. Defaults to `true`; `false` leaves it to the panel the
   * split sits in, so the panes reach its edges.
   */
  isBordered?: boolean | undefined;
}

export interface FixedSplitViewProps extends SplitViewBaseProps {
  /** Track sizes. Defaults to `equal`. */
  ratio?: SplitViewRatio | undefined;
  /** Give one track a size in pixels and the other the remaining space, overriding `ratio`. */
  fixedPane?: { pane: 'first' | 'second'; size: number } | undefined;
  /** Gap between the panes. Defaults to `none`. */
  space?: LayoutSpace | undefined;
  /** A fixed split takes no panes. */
  panes?: undefined;
  /** The panes' content, laid out on the fixed tracks. */
  children?: ReactNode;
}

export interface ResizableSplitViewProps extends SplitViewBaseProps {
  /** Two or more panes and their size bounds. Passing panes makes the split resizable. */
  panes: readonly SplitViewPane[];
  /** Every pane's size in its unit (controlled). */
  sizes?: readonly number[] | undefined;
  /** Every pane's initial size. Defaults to equal shares for percent panes. */
  defaultSizes?: readonly number[] | undefined;
  /** Every pane's new sizes, during a drag and on each key step. */
  onSizesChange?: ((sizes: number[]) => void) | undefined;
  /** Every pane's sizes after a drag, a key step, a collapse or a resize. */
  onSizesChangeEnd?: ((sizes: number[]) => void) | undefined;
  /**
   * A drag was abandoned without an end (a cancelled pointer, a lost capture, a disabled handle).
   * An uncontrolled split returns to its sizes before the drag; a controlled one restores its own.
   */
  onSizesChangeCancel?: (() => void) | undefined;
  /** Saves sizes under this key. With `getOrientation`, appends :horizontal or :vertical. */
  persistKey?: string | undefined;
  /** How thick the separators are drawn (`xs` to `lg`). Defaults to `md`. */
  size?: ControlSize | undefined;
  /** The separators' accessible name, or one per separator by index. Defaults to `resize`. */
  separatorLabel?: string | ((index: number) => string) | undefined;
  /** Called with a pane's ID when it collapses. */
  onCollapse?: ((id: string) => void) | undefined;
  /** Called with a pane's ID when it opens after being collapsed. */
  onExpand?: ((id: string) => void) | undefined;
  /** Receives `collapse`, `expand` and `resize`. */
  handleRef?: Ref<SplitViewHandle> | undefined;
  /** Each pane's content, in pane order. */
  children: readonly ReactNode[];
}

export type SplitViewProps = FixedSplitViewProps | ResizableSplitViewProps;

function isResizable(props: SplitViewProps): props is ResizableSplitViewProps {
  return props.panes !== undefined;
}

function resolveFixedTracks(
  { pane, size }: NonNullable<FixedSplitViewProps['fixedPane']>,
  orientation: Orientation,
) {
  // A fixed track can shrink below its requested size when the split itself is smaller.
  const fixed = `minmax(0, ${Number.isFinite(size) ? Math.max(size, 0) : 0}px)`;
  const flexible = 'minmax(0, 1fr)';
  const tracks = pane === 'first' ? `${fixed} ${flexible}` : `${flexible} ${fixed}`;
  return orientation === 'horizontal'
    ? { gridTemplateColumns: tracks }
    : { gridTemplateRows: tracks };
}

function FixedSplitView({
  children,
  className,
  ref,
  orientation: fallback,
  getOrientation,
  fixedPane,
  ratio = 'equal',
  space = 'none',
  grow,
  fill,
  clip,
  isBordered = true,
  panes: _panes,
  ...rest
}: FixedSplitViewProps) {
  const { setRoot, orientation } = useSplitOrientation({
    ref,
    orientation: fallback,
    getOrientation,
  });
  const data = {
    orientation,
    ratio: fixedPane ? `fixed-${fixedPane.pane}` : ratio,
    space,
    ...resolveSplitFrame({ grow, fill, clip, isBordered }),
  };
  return (
    <div
      {...rest}
      ref={setRoot}
      {...hooks.root({ className, data })}
      style={fixedPane ? resolveFixedTracks(fixedPane, orientation) : undefined}
    >
      {children}
    </div>
  );
}

/**
 * Panes side by side or stacked. With `ratio` the stylesheet sizes two fixed tracks; with `panes`
 * a window splitter between each pair resizes them by pointer and keyboard, and collapsible panes
 * collapse and open again.
 */
export function SplitView(props: SplitViewProps) {
  return isResizable(props) ? <ResizableSplitView {...props} /> : <FixedSplitView {...props} />;
}

export { ResizeHandle } from './resize-handle.js';

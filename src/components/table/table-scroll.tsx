'use client';

import type { FocusEventHandler, ReactNode, Ref } from 'react';
import type { Key } from '../../core/props.js';
import { ResizableTableContainer } from '../../primitives/index.js';
import { useCarriedFocus } from '../../utils/use-carried-focus.js';
import { useCarriedScroll } from '../../utils/use-carried-scroll.js';
import type { RevealLayout } from '../../utils/use-collection-handle.js';
import { useFocusKeptInView } from '../../utils/use-focus-kept-in-view.js';
import { useMergedRefs } from '../../utils/use-merged-refs.js';
import { tableHooks as hooks } from './table-hooks.js';
import { TableVirtualizer } from './table-virtualizer.js';
import { useCoveredEdges } from './use-covered-edges.js';

interface TableScrollProps {
  /**
   * A virtualized table takes React Aria's measured layout; a static one sizes its columns as a
   * CSS grid, which no container measures (UIC-TABLE-4.6).
   */
  isVirtualized: boolean;
  /** Whether the grid has drag hooks; turning them on mounts React Aria's table afresh. */
  hasDragHooks: boolean;
  /** Receives a virtualized table's layout, which the table's handle reads. */
  layoutRef: Ref<RevealLayout>;
  rowHeight: number;
  /** Measures each row's height from `rowHeight` as its estimate (UIC-TABLE-7.5). */
  measuresRows: boolean;
  hasGroupRow: boolean;
  /** Takes the widths React Aria reports while a column is resized, and when it ends. */
  widths: {
    onResize: (widths: Map<Key, unknown>) => void;
    onResizeEnd: (widths: Map<Key, unknown>) => void;
  };
  /** Hears where focus is in the grid and in the overlays opened from it. */
  onFocusCapture: FocusEventHandler;
  children: ReactNode;
}

/**
 * The table's scroll area: a plain one around a static table, else React Aria's resizable container,
 * which measures its width for the column widths, around the virtualizer. A measured table keeps
 * the focused cell in view while its rows are measured, and the area publishes what its sticky
 * header, summary and pinned rows cover. Focus and the scroll offset survive the area or the grid
 * mounting afresh.
 */
export function TableScroll(props: TableScrollProps) {
  const { isVirtualized, layoutRef, rowHeight, measuresRows, hasGroupRow, widths, children } =
    props;
  // Crossing the virtualization threshold or turning reordering on mounts the scroll area or the
  // grid afresh; the focused row and the scroll offset carry over (UIC-TABLE-7.3).
  const mode = `${isVirtualized} ${props.hasDragHooks}`;
  const scrollRef = useCarriedScroll<HTMLDivElement>(mode);
  const carriedRef = useCarriedFocus<HTMLDivElement>(mode);
  const ref = useMergedRefs(scrollRef, carriedRef);
  useFocusKeptInView(scrollRef, isVirtualized && measuresRows, mode);
  useCoveredEdges(scrollRef, mode);
  if (!isVirtualized)
    return (
      <div ref={ref} className={hooks.slotClass('scroll')} onFocusCapture={props.onFocusCapture}>
        {children}
      </div>
    );
  return (
    <ResizableTableContainer
      ref={ref}
      className={hooks.slotClass('scroll')}
      // React Aria forwards no focus handler of the capture phase to the container's element.
      render={(domProps) => <div {...domProps} onFocusCapture={props.onFocusCapture} />}
      onResize={widths.onResize}
      onResizeEnd={widths.onResizeEnd}
    >
      <TableVirtualizer
        layoutRef={layoutRef}
        rowHeight={rowHeight}
        measuresRows={measuresRows}
        hasGroupRow={hasGroupRow}
      >
        {children}
      </TableVirtualizer>
    </ResizableTableContainer>
  );
}

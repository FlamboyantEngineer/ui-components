'use client';

import type { FocusEventHandler, ReactNode, RefObject } from 'react';
import type { Key } from '../../core/props.js';
import { ResizableTableContainer } from '../../primitives/index.js';
import { containedWidth } from '../../utils/contained-width.js';
import { mergeProps, mergeRefs } from '../../utils/merge-props.js';
import type { RevealLayout } from '../../utils/use-collection-handle.js';
import { useRemountedCollection } from '../../utils/use-remounted-collection.js';
import { tableHooks as hooks } from './table-hooks.js';
import type { TableMenu } from './table-menu.js';
import { TableVirtualizer } from './table-virtualizer.js';
import { useCoveredEdges } from './use-covered-edges.js';
import { useStickToBottom } from './use-stick-to-bottom.js';

interface TableScrollProps {
  /**
   * A virtualized table takes React Aria's measured layout; a static one sizes its columns as a
   * CSS grid, which no container measures (UIC-TABLE-4.6).
   */
  isVirtualized: boolean;
  /** Whether the grid has drag hooks; turning them on mounts React Aria's table afresh. */
  hasDragHooks: boolean;
  /** Receives a virtualized table's layout, which the table's handle reads. */
  layoutRef: RefObject<RevealLayout | null>;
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
  /** The table's context menu and the props that open it (UIC-TABLE-20.1), while it has one. */
  menu: TableMenu;
  /** Follows rows added at the end while the reader is there (UIC-TABLE-7.7). */
  sticksToBottom: boolean;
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
  // grid afresh; the focused row and the reader's place carry over (UIC-TABLE-7.3).
  const mode = `${isVirtualized} ${props.hasDragHooks}`;
  const { attachRef: ref, scrollerRef } = useRemountedCollection<HTMLDivElement>({
    mode,
    measuresRows: isVirtualized && measuresRows,
    layoutRef,
  });
  useCoveredEdges(scrollerRef, mode);
  useStickToBottom(scrollerRef, props.sticksToBottom, mode);
  const { ref: menuRef, ...menuTarget } = props.menu.targetProps ?? {};
  if (!isVirtualized)
    return (
      <>
        <div
          {...mergeProps(
            { className: hooks.slotClass('scroll'), onFocusCapture: props.onFocusCapture },
            menuTarget,
          )}
          ref={mergeRefs<HTMLElement>(ref, menuRef)}
        >
          {children}
        </div>
        {props.menu.menu}
      </>
    );
  return (
    <>
      <ResizableTableContainer
        ref={ref}
        className={hooks.slotClass('scroll')}
        // React Aria forwards no focus handler of the capture phase to the container's element.
        render={(domProps) => (
          <div
            {...mergeProps(domProps, { onFocusCapture: props.onFocusCapture }, menuTarget)}
            ref={mergeRefs<HTMLElement>(domProps.ref, menuRef)}
          />
        )}
        style={containedWidth}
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
      {props.menu.menu}
    </>
  );
}

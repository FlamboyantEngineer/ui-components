'use client';

import type { Key } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import type { TextOfModules } from '../../core/strings.js';
import { commonStrings } from '../../core/strings/index.js';
import { toKeyIdentity } from '../../utils/to-key-identity.js';
import type { ChunkWindow } from '../../utils/use-chunk-window.js';
import type { TimelineChartActions } from './timeline-chart.js';
import { renderTimelineChunks } from './timeline-chunks.js';
import type { TimelineAxis, TimelineRange, TimelineScale } from './timeline-geometry.js';
import { timelineHooks as hooks } from './timeline-hooks.js';
import { TimelineItemButton } from './timeline-item.js';
import type { TimelineLayout } from './timeline-layout.js';
import type { VisibleRow } from './timeline-rows.js';
import type { RegisterTimelineItem } from './use-item-focus.js';

interface TimelineRowBodiesProps {
  rows: readonly VisibleRow[];
  layout: TimelineLayout;
  axis: TimelineAxis;
  scale: TimelineScale;
  rowHeight: number;
  actions: TimelineChartActions;
  bounds: TimelineRange | undefined;
  labelId: (index: number) => string;
  onRowFocus: (id: string, row: HTMLDivElement) => void;
  window: ChunkWindow;
  register: RegisterTimelineItem;
}

/** The labels of a row's items, which the row stands in as while its chunk is not drawn. */
function readItemLabels(
  rowItems: TimelineLayout['rowItems'],
  id: Key,
  strings: TextOfModules<[typeof commonStrings]>,
) {
  return strings.itemList(
    (rowItems.get(id) ?? []).map((placed) => placed.item.label),
    'unit',
  );
}

/** The body's rows of items, each a group named by its row label, a chunk at a time. */
export function TimelineRowBodies({
  rows,
  layout,
  axis,
  scale,
  rowHeight,
  actions,
  bounds,
  labelId,
  onRowFocus,
  window,
  register,
}: TimelineRowBodiesProps) {
  const strings = useText(commonStrings);
  return renderTimelineChunks({
    window,
    rows,
    rowHeight,
    part: 'body',
    readText: ({ row }) => readItemLabels(layout.rowItems, row.id, strings),
    renderRow: ({ row }, index) => {
      const identity = toKeyIdentity(row.id);
      return (
        <div
          key={identity}
          ref={window.watchRow(index, 'body')}
          onFocus={(event) => onRowFocus(identity, event.currentTarget)}
          {...hooks.slot('row')}
          role="group"
          aria-labelledby={labelId(index)}
          style={{ position: 'relative', height: rowHeight }}
        >
          {layout.rowItems.get(row.id)?.map((placed) => (
            <TimelineItemButton
              key={toKeyIdentity(placed.item.id)}
              placed={placed}
              predecessors={layout.predecessors.get(placed.item.id)}
              scale={scale}
              dayWidth={axis.dayWidth}
              canMove={actions.canChange(placed.item, 'move')}
              canResize={placed.read.kind === 'bar' && actions.canChange(placed.item, 'resize')}
              isSelectable={actions.isSelectable}
              isSelected={actions.selectedKeys.has(placed.item.id)}
              onToggle={actions.onToggleSelection}
              menu={actions.itemMenu}
              onDraft={actions.onDraft}
              onCommit={actions.onCommit}
              bounds={bounds}
              register={register}
            />
          ))}
        </div>
      );
    },
  });
}

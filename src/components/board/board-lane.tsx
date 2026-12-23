'use client';

import type { Key } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings, contentStrings, planningStrings } from '../../core/strings/index.js';
import { useLocale } from '../../primitives/index.js';
import { formatCount } from '../../utils/count.js';
import { joinIds } from '../../utils/join-ids.js';
import { toKeyIdentity } from '../../utils/to-key-identity.js';
import { ExpandToggle } from '../expand-toggle/expand-toggle.js';
import { hasIcon, Icon, toIconProps } from '../icon/icon.js';
import { VisuallyHidden } from '../visually-hidden/visually-hidden.js';
import type { BoardLane } from './board.js';
import { BoardCell, type BoardCellOptions } from './board-cell.js';
import { boardHooks as hooks } from './board-hooks.js';
import type { BoardModel } from './use-board-model.js';

interface BoardCellsProps<T> {
  model: BoardModel<T>;
  /** The lane the cells belong to; `null` on a board without lanes. */
  lane: Key | null;
  /** The id of the lane's title, which names its cells with their column's title. */
  laneTitleId?: string | undefined;
  options: BoardCellOptions<T>;
}

interface BoardLaneGroupProps<T> {
  model: BoardModel<T>;
  lane: BoardLane;
  index: number;
  options: BoardCellOptions<T>;
}

/** One cell per column of a lane, or of a board without lanes. */
function BoardCells<T extends { id: Key }>({
  model,
  lane,
  laneTitleId,
  options,
}: BoardCellsProps<T>) {
  return (
    <div {...hooks.slot('cells')}>
      {model.columns.map((column, index) => (
        <BoardCell
          key={toKeyIdentity(column.id)}
          column={column.id}
          lane={lane}
          items={model.getCellItems(column.id, lane)}
          isCollapsed={model.collapsedColumns.keys.has(column.id)}
          isOverLimit={model.isOverLimit(column)}
          labelledBy={joinIds(model.columnTitleId(index), laneTitleId)}
          options={options}
        />
      ))}
    </div>
  );
}

/**
 * A lane: a group named by its header (collapse toggle, title, card count) holding one cell per
 * column, which a collapsed lane hides.
 */
function BoardLaneGroup<T extends { id: Key }>({
  model,
  lane,
  index,
  options,
}: BoardLaneGroupProps<T>) {
  const strings = useText(commonStrings, contentStrings, planningStrings);
  const { locale } = useLocale();
  const titleId = model.laneTitleId(index);
  const isCollapsed = model.collapsedLanes.keys.has(lane.id);
  const count = model.countLane(lane.id);
  return (
    <div role="group" aria-labelledby={titleId} {...hooks.slot('lane', { collapsed: isCollapsed })}>
      <div {...hooks.slot('lane-header')}>
        <ExpandToggle
          isExpanded={!isCollapsed}
          onExpandedChange={(isExpanded) => model.collapsedLanes.setCollapsed(lane.id, !isExpanded)}
          label={isCollapsed ? strings.expandPanel(lane.title) : strings.collapsePanel(lane.title)}
          className={hooks.slotClass('lane-toggle')}
        />
        {hasIcon(lane.icon) ? (
          <Icon {...toIconProps(lane.icon)} className={hooks.slotClass('lane-icon')} />
        ) : null}
        <span id={titleId} {...hooks.slot('lane-title')}>
          {lane.title}
        </span>
        <span {...hooks.slot('lane-count')}>
          <span aria-hidden="true">{formatCount(count, locale)}</span>
          <VisuallyHidden as="span">{strings.cardCount(count)}</VisuallyHidden>
        </span>
      </div>
      {isCollapsed ? null : (
        <BoardCells model={model} lane={lane.id} laneTitleId={titleId} options={options} />
      )}
    </div>
  );
}

/** The board's lanes, or its one row of cells on a board without lanes. */
export function BoardLanes<T extends { id: Key }>({
  model,
  lanes,
  options,
}: {
  model: BoardModel<T>;
  lanes: readonly BoardLane[] | undefined;
  options: BoardCellOptions<T>;
}) {
  if (!lanes) return <BoardCells model={model} lane={null} options={options} />;
  return lanes.map((lane, index) => (
    <BoardLaneGroup
      key={toKeyIdentity(lane.id)}
      model={model}
      lane={lane}
      index={index}
      options={options}
    />
  ));
}

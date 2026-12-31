import { gitGraphHooks as hooks } from './git-graph-hooks.js';
import type { GitGraphLine, GitGraphRowLayout } from './git-graph-model.js';

/** One lane's width and a row's height on the cell's view box. */
const LANE = 16;
const ROW = 24;
const MIDDLE = ROW / 2;

interface GitGraphCellProps {
  layout: GitGraphRowLayout;
  colorCount: number;
  isMerge: boolean;
  isHead: boolean;
}

const centerOf = (lane: number) => lane * LANE + LANE / 2;

/** The path of a line: straight within a lane, an S curve between two. */
function drawLine({ kind, from, to }: GitGraphLine): string {
  const [x1, x2] = [centerOf(from), centerOf(to)];
  const [top, bottom] = kind === 'pass' ? [0, ROW] : kind === 'in' ? [0, MIDDLE] : [MIDDLE, ROW];
  if (x1 === x2) return `M${x1} ${top}V${bottom}`;
  const bend = (top + bottom) / 2;
  return `M${x1} ${top}C${x1} ${bend} ${x2} ${bend} ${x2} ${bottom}`;
}

/**
 * The graph cell of one row: an SVG in lane units, `LANE` wide per lane and `ROW` high, so the
 * sheet sizes it by its height and the width follows. Each line and the node publish their lane's
 * color slot.
 */
export function GitGraphCell({ layout, colorCount, isMerge, isHead }: GitGraphCellProps) {
  const slot = (color: number) => color % colorCount;
  return (
    <svg
      {...hooks.slot('graph', { width: layout.width })}
      viewBox={`0 0 ${layout.width * LANE} ${ROW}`}
      aria-hidden="true"
      focusable="false"
    >
      {layout.lines.map((line) => (
        <path
          // A row has one line of a kind per start lane (`pass`, `in`) or end lane (`out`).
          key={`${line.kind}:${line.from}:${line.to}`}
          {...hooks.slot('line', { kind: line.kind, color: slot(line.color) })}
          d={drawLine(line)}
          fill="none"
        />
      ))}
      <circle
        {...hooks.slot('node', { color: slot(layout.color), merge: isMerge, head: isHead })}
        cx={centerOf(layout.column)}
        cy={MIDDLE}
        r={isHead || isMerge ? 5 : 4}
      />
    </svg>
  );
}

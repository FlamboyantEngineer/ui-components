import { gitGraphHooks as hooks } from './git-graph-hooks.js';
import type { GitGraphLine, GitGraphRowLayout } from './git-graph-model.js';

/** One lane's width, a row's height and the corner of a lane that shifts, as VS Code draws them. */
const LANE = 11;
const ROW = 22;
const MIDDLE = ROW / 2;
const CORNER = 5;

interface GitGraphCellProps {
  layout: GitGraphRowLayout;
  colorCount: number;
  isMerge: boolean;
  isHead: boolean;
}

const centerOf = (lane: number) => lane * LANE + LANE / 2;

/** The arc's sweep flag for a turn from down to across (`toSide`) or from across to down. */
const sweep = (step: number, toSide: boolean) => (step < 0 === toSide ? 1 : 0);

/**
 * The path of a line: straight within a lane. Between two lanes it runs across the middle of the
 * row with rounded corners: a lane that shifts turns twice by a small corner, a line into the node
 * leaves the top by a lane-wide quarter circle, and a line out of it reaches the bottom by one.
 */
function drawLine({ kind, from, to }: GitGraphLine): string {
  const [x1, x2] = [centerOf(from), centerOf(to)];
  const step = Math.sign(to - from);
  if (kind === 'pass') {
    if (step === 0) return `M${x1} 0V${ROW}`;
    return (
      `M${x1} 0V${MIDDLE - CORNER}` +
      `A${CORNER} ${CORNER} 0 0 ${sweep(step, true)} ${x1 + step * CORNER} ${MIDDLE}` +
      `H${x2 - step * CORNER}` +
      `A${CORNER} ${CORNER} 0 0 ${sweep(step, false)} ${x2} ${MIDDLE + CORNER}V${ROW}`
    );
  }
  if (kind === 'in') {
    if (step === 0) return `M${x1} 0V${MIDDLE}`;
    return `M${x1} 0A${LANE} ${LANE} 0 0 ${sweep(step, true)} ${x1 + step * LANE} ${MIDDLE}H${x2}`;
  }
  if (step === 0) return `M${x1} ${MIDDLE}V${ROW}`;
  return `M${x1} ${MIDDLE}H${x2 - step * LANE}A${LANE} ${LANE} 0 0 ${sweep(step, false)} ${x2} ${ROW}`;
}

/** The node's radius: a dot, a ring for a merge and a wider ring for the checked-out commit. */
const radiusOf = (isMerge: boolean, isHead: boolean) => (isHead ? 6.5 : isMerge ? 5 : 4);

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
        r={radiusOf(isMerge, isHead)}
      />
    </svg>
  );
}

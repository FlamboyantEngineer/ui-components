// Downsampling a dense line to the values its pixels can show (specs/CHART.md).

/**
 * Keeps, of each pixel column a run of points crosses, its first, lowest, highest and last point,
 * in x order, so the drawn line keeps every column's extremes, the run's ends and each break. Points
 * are kept, never averaged or moved, and the input is left as it is; points sharing an x share a
 * column. The same run always keeps the same points. One pass over the run, with no list per column.
 */
export function sampleRun<P extends { x: number; y: number }>(run: readonly P[]): P[] {
  const kept: P[] = [];
  let last = -1;
  const keep = (index: number) => {
    const point = run[index];
    if (index > last && point) kept.push(point);
    last = Math.max(last, index);
  };
  let start = 0;
  while (start < run.length) {
    const column = Math.floor(run[start]?.x ?? Number.NaN);
    let low = start;
    let high = start;
    let end = start + 1;
    for (let point = run[end]; point && Math.floor(point.x) === column; point = run[++end]) {
      if (point.y < (run[low]?.y ?? Number.NaN)) low = end;
      if (point.y > (run[high]?.y ?? Number.NaN)) high = end;
    }
    keep(start);
    keep(Math.min(low, high));
    keep(Math.max(low, high));
    keep(end - 1);
    start = end;
  }
  return kept;
}

/** Whether a run is dense enough to sample on its own: more points than twice the plot's width. */
export function isDenseRun(run: readonly unknown[], plotWidth: number) {
  return run.length > 2 * Math.max(0, plotWidth);
}

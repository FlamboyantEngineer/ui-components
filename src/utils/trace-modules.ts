/**
 * One SVG path for the dark modules of a symbol: a rectangle per horizontal run of each row, a unit
 * tall, moved by `offset`.
 */
export function traceModules(
  rows: ReadonlyArray<readonly boolean[]>,
  offset: { x: number; y: number },
): string {
  const parts: string[] = [];
  rows.forEach((row, y) => {
    let start = -1;
    row.forEach((dark, x) => {
      if (dark && start < 0) start = x;
      const isRunEnd = start >= 0 && (!dark || x === row.length - 1);
      if (!isRunEnd) return;
      const end = dark ? x + 1 : x;
      parts.push(`M${start + offset.x} ${y + offset.y}h${end - start}v1h${start - end}z`);
      start = -1;
    });
  });
  return parts.join('');
}

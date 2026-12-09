import { linkedChartHooks as hooks } from './chart-hooks.js';
import type { ChartBox } from './chart-layout.js';

/**
 * A dashed line across the plot at the height a dragged y axis's zero snapped to. A stacked plot
 * draws it only for its own `axis`; an overlay, whose axes share the plot, for any.
 */
export function ZeroGuide({
  guide,
  plot,
  axis,
}: {
  guide: { axis: string; y: number } | undefined;
  plot: ChartBox;
  axis?: string | undefined;
}) {
  if (!guide || (axis !== undefined && guide.axis !== axis)) return null;
  return (
    <line
      {...hooks.slot('zero-guide')}
      aria-hidden="true"
      x1={plot.left}
      x2={plot.right}
      y1={guide.y}
      y2={guide.y}
    />
  );
}

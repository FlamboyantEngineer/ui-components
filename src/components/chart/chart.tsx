'use client';

import { type ReactNode, useId } from 'react';
import { useControllableState } from '../../core/controllable-state.js';
import type { AriaLabellingProps } from '../../core/events.js';
import { TableGlyph } from '../../core/glyphs.js';
import type { BaseProps, Key, RefProps, Tone } from '../../core/props.js';
import { Glyph, useText } from '../../core/provider.js';
import { contentStrings, dashboardStrings } from '../../core/strings/index.js';
import { ToggleButton } from '../../primitives/index.js';
import { containedWidth } from '../../utils/contained-width.js';
import { isEmptyNode } from '../../utils/is-empty-node.js';
import { ProseTable } from '../prose-table/prose-table.js';
import { VisuallyHidden } from '../visually-hidden/visually-hidden.js';
import { chartHooks as hooks } from './chart-hooks.js';
import { type ChartLegendPlacement, PlotWithLegend } from './plot-with-legend.js';

/** `chart` shows the drawing; `table` shows the values as a table instead. */
export type ChartView = 'chart' | 'table';

/** One named set of values, drawn in the color slot of its position among the chart's series. */
export interface ChartSeries {
  /** Identifies the series among its siblings. */
  id: Key;
  /** Names the series in the legend, the tooltip, the table and each value's name. */
  label: string;
  /** What the series stands for, such as `success` for passed checks. Unset, its position decides. */
  tone?: Tone | undefined;
}

/** A chart's values as a table: column headings, then rows whose first cell names the row. */
export interface ChartTable {
  columns: readonly string[];
  rows: ReadonlyArray<readonly string[]>;
}

/** The view state of a chart, controlled or not. */
export interface ChartViewProps {
  /** The view shown, controlled. */
  view?: ChartView | undefined;
  /** The view shown at first, uncontrolled. Defaults to `chart`. */
  defaultView?: ChartView | undefined;
  /** Called with the view the reader switches to. */
  onViewChange?: ((view: ChartView) => void) | undefined;
}

export interface ChartProps
  extends BaseProps, AriaLabellingProps, ChartViewProps, RefProps<HTMLDivElement> {
  /** Visible title that names the chart. Without one, name it with `aria-label` or `aria-labelledby`. */
  label?: ReactNode;
  /** Text that describes what the chart shows, such as its range of values. */
  summary: string;
  /** Show the summary under the title. Defaults to `false`: only assistive technology reads it. */
  showSummary?: boolean | undefined;
  /**
   * The values the table view lists, or a function that builds them, called only while the table
   * view shows, so a chart that is drawn never pays for its table.
   */
  table: ChartTable | (() => ChartTable);
  /** A legend for the drawing, such as a `ChartLegend`. */
  legend?: ReactNode;
  /** Defaults to above the drawing. A corner places the legend inside the plot. */
  legendPlacement?: ChartLegendPlacement | undefined;
  /** The chart draws no value; publishes `data-empty`. Defaults to `false`. */
  isEmpty?: boolean | undefined;
  /** The drawing. */
  children?: ReactNode;
}

/** The table view: the first column names each row. */
function ChartValueTable({
  table,
  name,
}: {
  table: ChartTable;
  name: Pick<AriaLabellingProps, 'aria-label' | 'aria-labelledby'>;
}) {
  return (
    <ProseTable
      className={hooks.slotClass('table')}
      {...name}
      header={table.columns.map((content, index) => ({
        id: String(index),
        content,
        isRowHeader: index === 0,
      }))}
      rows={table.rows.map((cells, row) => ({
        id: String(row),
        cells: cells.map((content, index) => ({ id: String(index), content })),
      }))}
    />
  );
}

function ChartDrawing({
  legend,
  legendPlacement = 'above',
  isEmpty,
  followsWidth,
  children,
}: Pick<ChartFrameProps, 'legend' | 'legendPlacement' | 'isEmpty' | 'followsWidth' | 'children'>) {
  const style = followsWidth ? containedWidth : undefined;
  if (isEmpty || legendPlacement === 'above') {
    return (
      <>
        {legend}
        <div {...hooks.slot('body')} style={style}>
          {children}
        </div>
      </>
    );
  }
  return (
    <div {...hooks.slot('body')} style={style}>
      <PlotWithLegend legend={legend} placement={legendPlacement}>
        {children}
      </PlotWithLegend>
    </div>
  );
}

interface ChartFrameProps extends ChartProps {
  /** The drawing takes the frame's measured width, so it must never hold the frame at that width. */
  followsWidth?: boolean | undefined;
}

/** `Chart`, for a drawing that may follow the frame's measured width. */
export function ChartFrame({
  label,
  summary,
  showSummary = false,
  table,
  legend,
  legendPlacement,
  view,
  defaultView = 'chart',
  onViewChange,
  isEmpty = false,
  followsWidth = false,
  children,
  className,
  'aria-describedby': describedBy,
  ...rest
}: ChartFrameProps) {
  const strings = useText(contentStrings, dashboardStrings);
  const titleId = useId();
  const summaryId = useId();
  const [shown, setShown] = useControllableState(view, defaultView, onViewChange);
  const hasTitle =
    !isEmptyNode(label) && rest['aria-labelledby'] === undefined && !rest['aria-label'];
  const labelId = hasTitle ? titleId : rest['aria-labelledby'];
  const summaryText = (
    <p {...hooks.slot('summary')} id={summaryId}>
      {summary}
    </p>
  );
  return (
    <div
      {...rest}
      {...hooks.root({ className, data: { view: shown, empty: isEmpty } })}
      role="figure"
      aria-labelledby={labelId}
      aria-describedby={describedBy ? `${summaryId} ${describedBy}` : summaryId}
    >
      <div {...hooks.slot('header')}>
        {!isEmptyNode(label) ? (
          <span {...hooks.slot('title')} id={titleId}>
            {label}
          </span>
        ) : null}
        <ToggleButton
          className={hooks.slotClass('view-toggle')}
          isSelected={shown === 'table'}
          onChange={(isSelected) => setShown(isSelected ? 'table' : 'chart')}
        >
          <Glyph icon={TableGlyph} />
          {strings.showAsTable}
        </ToggleButton>
      </div>
      {showSummary ? summaryText : <VisuallyHidden>{summaryText}</VisuallyHidden>}
      {shown === 'table' ? (
        <ChartValueTable
          table={typeof table === 'function' ? table() : table}
          name={labelId ? { 'aria-labelledby': labelId } : { 'aria-label': rest['aria-label'] }}
        />
      ) : (
        <ChartDrawing
          legend={legend}
          legendPlacement={legendPlacement}
          isEmpty={isEmpty}
          followsWidth={followsWidth}
        >
          {children}
        </ChartDrawing>
      )}
    </div>
  );
}

/**
 * The accessible frame of a chart: a named figure described by a text summary, with a legend, the
 * drawing, and a toggle that shows the values as a table instead. The library's charts render it
 * around their drawings; a host wraps its own drawing in it the same way.
 */
export function Chart(props: ChartProps) {
  return <ChartFrame {...props} />;
}
